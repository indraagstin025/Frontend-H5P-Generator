/**
 * Route /studio — wizard 4 tahap: Upload → Susun → Coba → Unduh.
 * Layar Susun memakai layout referensi gambar: 3 kolom
 * (daftar slide kiri | canvas tengah | panel elemen kanan).
 */
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { GearIcon } from '@radix-ui/react-icons';
import { Toast } from '../../../components/UI/Toast';
import { useStudio } from '../../../context/studioState';
import '../../../studio-canva.css';
import { ExportStep } from '../../exporter/components/ExportStep';
import { peekPendingFile, takePendingFile } from '../../ingest/api/pendingUpload';
import { absUrl, isServerProjectId } from '../../ingest/api/serverIngest';
import { apiFetch } from '../../../services/api';
import { H5PRealPlayer } from '../../preview/components/H5PRealPlayer';
import { CanvasPanel } from '../components/CanvasPanel';
import { ElementPanel } from '../components/ElementPanel';
import { IngestStep } from '../components/IngestStep';
import { PropertyPanel } from '../components/PropertyPanel';
import { StudioLeftPanel } from '../components/StudioLeftPanel';
import { StorySettings } from '../components/StorySettings';
import { AutoAdvancePanel } from '../components/AutoAdvancePanel';
import { Topbar } from '../components/Topbar';
import { DEFAULT_CP_MINOR } from '../constants/h5pLibraries';
import { WIZARD_STEPS } from '../constants/wizardSteps';
import { exportH5pPackage } from '../../exporter/api/exportService';
import { detectAvailableCpMinor } from '../../exporter/api/h5pPackager';
import { formatNetworkError, isBrowserOffline } from '../../../services/network';
import { getAuthToken } from '../../../services/authService';
import type { SlideElement } from '../constants/h5pModel';

const NOTICE_TIMEOUT_MS = 2600;

export function StudioView() {
  const { state, actions, currentId, savedLabel, adoptProject, saveDraft } = useStudio();
  const navigate = useNavigate();
  const location = useLocation();
  const [step, setStep] = useState(() => {
    const requested = (location.state as { step?: number } | null)?.step;
    return requested === 1 || requested === 3 || requested === 4 ? requested : 2;
  });
  const [notice, setNotice] = useState('');
  const copiedElement = useRef<{ projectId: string; element: SlideElement } | null>(null);
  // Panel kanan aktif: 'elements' atau 'properties'
  const [rightPanel, setRightPanel] = useState<'elements' | 'properties' | 'autoAdvance'>('elements');
  const [panelElement, setPanelElement] = useState(state.selectedElement);
  if (panelElement !== state.selectedElement) {
    setPanelElement(state.selectedElement);
    if (state.selectedElement) setRightPanel('properties');
  }
  const [activeSidebar, setActiveSidebar] = useState<'elements' | 'text' | 'image' | 'video' | 'settings' | null>(null);
  // Di layar kecil panel kanan jadi drawer
  const [panelOpen, setPanelOpen] = useState(false);
  const mediaTargetRef = useRef({ projectId: state.project.id, slideId: state.activeSlide?.id, addElement: actions.addElement });
  useEffect(() => {
    mediaTargetRef.current = { projectId: state.project.id, slideId: state.activeSlide?.id, addElement: actions.addElement };
  }, [state.project.id, state.activeSlide?.id, actions.addElement]);

  // Pilihan versi Course Presentation & status ekspor
  const [cpMinor, setCpMinor] = useState<number>(DEFAULT_CP_MINOR);
  const [exporting, setExporting] = useState(false);
  const [savingPreview, setSavingPreview] = useState(false);
  const previewSavePending = useRef(false);
  // Jangan timpa pilihan user saat probe library selesai.
  const cpPickedByUser = useRef(false);

  // Selaraskan versi dengan library yang benar-benar ada di public/h5p-libraries.
  useEffect(() => {
    let cancelled = false;
    void detectAvailableCpMinor().then((detected) => {
      if (!cancelled && detected !== null && !cpPickedByUser.current) setCpMinor(detected);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleCpMinorChange = (minor: number) => {
    cpPickedByUser.current = true;
    setCpMinor(minor);
  };

  // File titipan modal (dibaca sekali saat mount)
  const [initialFile] = useState<File | null>(() => peekPendingFile());
  useEffect(() => {
    takePendingFile();
  }, []);

  useEffect(() => {
    if (!state.selectedElementId) return;
    const deselectElement = (event: PointerEvent) => {
      if (event.target instanceof Element && event.target.closest('.canvas-element, .hs-properties-wrapper')) return;
      actions.setSelectedElementId(null);
    };
    document.addEventListener('pointerdown', deselectElement);
    return () => document.removeEventListener('pointerdown', deselectElement);
  }, [state.selectedElementId, actions]);

  const showNotice = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(''), NOTICE_TIMEOUT_MS);
  };

  useEffect(() => {
    const handleStudioKey = (event: KeyboardEvent) => {
      if (step === 2 && currentId && event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey && !event.isComposing && !event.defaultPrevented && !document.querySelector('dialog[open], [role="dialog"]')) {
        const target = event.target;
        const editingText = target instanceof HTMLElement && (target.isContentEditable || target.closest('input, textarea, select, [contenteditable], [role="textbox"]'));
        if (!editingText && event.key.toLowerCase() === 'c' && state.selectedElement) {
          event.preventDefault();
          copiedElement.current = { projectId: currentId, element: structuredClone(state.selectedElement) };
          return;
        }
        if (!editingText && event.key.toLowerCase() === 'v' && copiedElement.current?.projectId === currentId && state.activeSlide) {
          event.preventDefault();
          const { id: _id, ...element } = structuredClone(copiedElement.current.element);
          actions.addElement(element.kind, element);
          return;
        }
      }
      if (currentId && event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey && !event.isComposing && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (state.canUndo) actions.undo();
        return;
      }
      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft' && event.key !== 'Backspace' && event.key !== 'Delete') return;
      if (event.defaultPrevented || event.isComposing || event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      if (step !== 2 || !currentId || document.querySelector('dialog[open], [role="dialog"]')) return;
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable || target.closest('input, textarea, select, [contenteditable], [role="textbox"]'))) return;
      if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        if (state.selectedElementId || !state.activeSlide) return;
        event.preventDefault();
        actions.setActiveSlideId(prevNextId(state.slides.map((slide) => slide.id), state.activeSlide.id, event.key === 'ArrowRight' ? 1 : -1));
        return;
      }
      if (!state.selectedElement) return;
      event.preventDefault();
      actions.deleteElement(state.selectedElement.id);
    };
    window.addEventListener('keydown', handleStudioKey);
    return () => window.removeEventListener('keydown', handleStudioKey);
  }, [step, currentId, state.canUndo, state.selectedElement, state.selectedElementId, state.activeSlide, state.slides, actions]);

  if (!currentId) {
    return (
      <main className="app-shell">
        <div className="projects-home">
          <p className="section-kicker">Studio</p>
          <h1>Belum ada materi dibuka</h1>
          <p className="muted">Pilih materi dari daftar atau bikin baru buat mulai menyusun.</p>
          <div className="new-project-actions">
            <button className="primary-button" type="button" onClick={() => navigate('/materi')}>
              Ke daftar materi
            </button>
            <button className="secondary-button" type="button" onClick={() => navigate('/dashboard')}>
              Ke dashboard
            </button>
          </div>
        </div>
      </main>
    );
  }

  const project = state.project;
  const hasSlides = state.slides.length > 0;
  const stepLabel = WIZARD_STEPS.find((s) => s.id === step)?.label ?? '';
  const nextLabel = WIZARD_STEPS.find((s) => s.id === step + 1)?.label ?? '';
  const canNext = step < WIZARD_STEPS.length && (step > 1 || hasSlides);

  const handlePreview = async () => {
    if (previewSavePending.current) return;
    if (!hasSlides) {
      showNotice('Tambahkan slide terlebih dahulu sebelum membuka preview.');
      return;
    }
    previewSavePending.current = true;
    setSavingPreview(true);
    try {
      const saved = await saveDraft();
      if (!saved) {
        showNotice('Perubahan belum berhasil disimpan ke server. Preview belum dibuka; periksa koneksi lalu coba lagi.');
        return;
      }
      setStep(3);
      showNotice('Perubahan disimpan. Preview siap dibuka.');
    } catch (err) {
      showNotice(formatNetworkError(err, 'Perubahan belum berhasil disimpan. Silakan coba lagi sebelum membuka preview.'));
    } finally {
      previewSavePending.current = false;
      setSavingPreview(false);
    }
  };

  const handleExport = async () => {
    if (project.slides.length === 0) {
      showNotice('Belum ada slide untuk diekspor.');
      return;
    }
    if (isBrowserOffline()) {
      showNotice('Koneksi internet terputus. Hubungkan kembali jaringan Anda untuk mengekspor file H5P.');
      return;
    }
    setExporting(true);
    showNotice('Menyinkronkan & mengemas file .h5p…');
    try {
      const exported = await exportH5pPackage({
        project,
        cpMinor,
        onBeforeExport: saveDraft,
      });
      showNotice(exported.notice);
    } catch (err) {
      showNotice(formatNetworkError(err, 'Gagal mengekspor file H5P.'));
    } finally {
      setExporting(false);
    }
  };

  return (
    <main className="hs-studio-shell">
      <Topbar
        projectTitle={project.title}
        savedLabel={savedLabel}
        onExport={handleExport}
        isExporting={exporting}
        onHome={() => {
          if (hasSlides) void saveDraft();
          navigate('/dashboard');
        }}
        onSave={() => {
          return saveDraft().then((synced) => {
            showNotice(
              synced
                ? 'Sudah tersimpan ke server.'
                : 'Koneksi internet terputus — gagal menyimpan ke server. Perubahan masih ada di layar; hubungkan internet lalu klik Simpan lagi.',
            );
          }).catch((err) => {
            showNotice(formatNetworkError(err, 'Perubahan belum berhasil disimpan. Silakan coba lagi.'));
          });
        }}
        onPreview={() => {
          if (step === 3) setStep(2);
          else void handlePreview();
        }}
        isPreparingPreview={savingPreview}
        isPreviewActive={step === 3}
        onRenameTitle={(title) => {
          actions.setTitle(title);
          showNotice('Judul diganti — jangan lupa Simpan.');
        }}
      />

      {step === 1 && (
        <section className="hs-step-section">
          <IngestStep
            initialFile={initialFile}
            onComplete={(next) => {
              adoptProject(next, { saved: true });
              setStep(2);
            }}
            onNotice={showNotice}
          />
        </section>
      )}

      {step === 2 && (
        <div className="hs-studio-workspace">
          {/* Kolom kiri: Daftar Slide */}
          <div className={`hs-left-panels ${activeSidebar ? 'is-open' : ''}`}>
          <div className="hs-sidebar-ornaments" aria-hidden="true"><span /><span /><span /></div>
          <div className={`hs-elements-sidebar ${activeSidebar === 'elements' ? 'is-open' : ''}`}>
            <button type="button" className="hs-slide-sidebar-toggle" aria-label="Daftar elemen" aria-expanded={activeSidebar === 'elements'} onClick={() => setActiveSidebar((current) => current === 'elements' ? null : 'elements')}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="6" cy="6" r="4" /><path d="M14 2l7 4-7 4zM3 21v-3a4 4 0 0 1 4-4h1v7M15 14h3a3 3 0 0 1 0 6h-3a3 3 0 0 1 0-6z" /></svg><span>Elemen</span></button>
            <button type="button" className="hs-slide-sidebar-toggle hs-text-sidebar-toggle" aria-label="Panel teks" aria-expanded={activeSidebar === 'text'} onClick={() => setActiveSidebar((current) => current === 'text' ? null : 'text')}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M4 5h16M12 5v15M8 20h8M4 5v3M20 5v3" /></svg><span>Teks</span></button>
            <button type="button" className="hs-slide-sidebar-toggle hs-image-sidebar-toggle" aria-label="Panel gambar" aria-expanded={activeSidebar === 'image'} onClick={() => setActiveSidebar((current) => current === 'image' ? null : 'image')}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3" /><circle cx="8" cy="8" r="1.5" /><path d="m3 17 6-6 4 4 3-3 5 5" /></svg><span>Gambar</span></button>
            <button type="button" className="hs-slide-sidebar-toggle hs-video-sidebar-toggle" aria-label="Panel video" aria-expanded={activeSidebar === 'video'} onClick={() => setActiveSidebar((current) => current === 'video' ? null : 'video')}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="2" y="5" width="14" height="14" rx="2" /><path d="m16 9 6-3v12l-6-3z" /></svg><span>Video</span></button>
            <button type="button" className="hs-slide-sidebar-toggle hs-settings-sidebar-toggle" aria-label="Pengaturan cerita" aria-expanded={activeSidebar === 'settings'} onClick={() => setActiveSidebar((current) => current === 'settings' ? null : 'settings')}><GearIcon width={22} height={22} /><span>Pengaturan Slide</span></button>
            {activeSidebar && <div className="hs-elements-sidebar-content">{activeSidebar === 'settings' ? <aside className="hs-element-panel hs-story-settings-panel" aria-label="Pengaturan cerita"><div className="hs-ep-header"><h2 className="hs-ep-title">Pengaturan Slide</h2></div><StorySettings settings={project.settings} onChange={actions.updateSettings} onOpenAutoAdvance={() => { actions.setSelectedElementId(null); setRightPanel('autoAdvance'); setPanelOpen(true); }} /></aside> : <ElementPanel mode={activeSidebar} mediaRevision={state.slides.flatMap((slide) => slide.elements.map((element) => 'asset' in element ? element.asset ?? '' : '')).join('|')} onAddMedia={(media) => {
              const target = mediaTargetRef.current;
              if (!target.slideId) { showNotice('Pilih slide terlebih dahulu.'); return; }
              void (async () => {
                let assetUrl: string;
                let asset: string | undefined;
                let fileName = media.fileName;
                let file: File | null = null;
                if (isServerProjectId(target.projectId)) {
                  const copied = await apiFetch<{ data: { asset: string; assetUrl: string; fileName: string } }>(`/projects/${target.projectId}/media/${encodeURIComponent(media.fileName)}`, { method: 'POST' });
                  asset = copied.data.asset;
                  assetUrl = absUrl(copied.data.assetUrl) ?? copied.data.assetUrl;
                  fileName = copied.data.fileName;
                } else {
                  const token = getAuthToken();
                  const response = await fetch(media.assetUrl, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
                  if (!response.ok) throw new Error('Gagal mengambil media.');
                  const blob = await response.blob();
                  file = new File([blob], media.fileName, { type: blob.type });
                  assetUrl = URL.createObjectURL(file);
                }
                const current = mediaTargetRef.current;
                if (current.projectId !== target.projectId || current.slideId !== target.slideId) {
                  if (assetUrl.startsWith('blob:')) URL.revokeObjectURL(assetUrl);
                  showNotice('Slide berubah. Pilih kembali media untuk menambahkannya.');
                  return;
                }
                current.addElement(media.kind, { asset, fileName, objectUrl: assetUrl, file });
                setRightPanel('properties');
                setPanelOpen(true);
                showNotice('Media ditambahkan ke slide.');
              })().catch(() => showNotice('Media tidak dapat ditambahkan. Periksa koneksi dan coba lagi.'));
            }} onAddElement={(kind) => {
              actions.addElement(kind);
              showNotice('Elemen baru ditambah — atur propertinya.');
              setRightPanel('properties');
              setPanelOpen(true);
            }} />}</div>}
          </div>
          </div>

          {/* Kolom tengah: Canvas */}
          <div className="hs-canvas-area">
              <button
                type="button"
                className="hs-panel-toggle"
                aria-expanded={panelOpen}
                onClick={() => setPanelOpen((open) => !open)}
              >
                {panelOpen ? 'Tutup panel' : 'Panel elemen'}
              </button>

            {state.activeSlide ? (
              <CanvasPanel
                project={project}
                slide={state.activeSlide}
                total={state.slides.length}
                selectedElementId={state.selectedElementId}
                onSelectElement={(id) => {
                  actions.setSelectedElementId(id);
                  if (id) {
                    setRightPanel('properties');
                    setPanelOpen(true);
                  } else {
                    setRightPanel('elements');
                  }
                }}
                onMoveElement={(id, x, y) => {
                  const el = state.activeSlide?.elements.find((e) => e.id === id);
                  if (el) actions.updateElement(id, { position: { ...el.position, x, y } });
                }}
                onResizeElement={(id, position) => actions.updateElement(id, { position })}
                onRotateElement={(id, rotation) => actions.updateElement(id, { rotation })}
                onChangeText={(id, text) => actions.updateElement(id, { text })}
                onUndo={actions.undo}
                onRedo={actions.redo}
                canUndo={state.canUndo}
                canRedo={state.canRedo}
                onPrev={() => state.activeSlide && actions.setActiveSlideId(prevNextId(state.slides.map((s) => s.id), state.activeSlide.id, -1))}
                onNext={() => state.activeSlide && actions.setActiveSlideId(prevNextId(state.slides.map((s) => s.id), state.activeSlide.id, 1))}
              />
            ) : (
              <div className="hs-canvas-empty">
                <p>Belum ada slide. Upload file di langkah 1 atau tambah slide dari panel kiri.</p>
              </div>
            )}
          </div>

          <StudioLeftPanel
            slides={state.slides}
            activeSlideId={state.activeSlideId}
            onSelectSlide={actions.setActiveSlideId}
            onAddSlide={actions.addSlide}
            onDuplicateSlide={actions.duplicateSlide}
            onDeleteSlide={(id) => {
              actions.deleteSlide(id);
              showNotice('Slide dihapus.');
            }}
            onReorderSlide={actions.reorderSlide}
          />

          {/* Kolom kanan: Panel Elemen / Properti */}
          {rightPanel === 'autoAdvance' && project.settings.requireQuestionsBeforeNavigation !== false && <div className={`hs-right-panel-container ${panelOpen ? 'is-open' : ''}`}><div className="hs-properties-wrapper"><AutoAdvancePanel settings={project.settings} slides={state.slides} onChange={actions.updateSettings} /></div></div>}
          {panelOpen && rightPanel === 'properties' && state.selectedElement && (
            <button
              type="button"
              className="hs-panel-backdrop"
              aria-label="Tutup panel"
              onClick={() => setPanelOpen(false)}
            />
          )}
          {rightPanel === 'properties' && state.selectedElement && <div className={`hs-right-panel-container ${panelOpen ? 'is-open' : ''}`}>
              <div className="hs-properties-wrapper">
                <PropertyPanel
                  key={state.selectedElement?.id ?? state.activeSlide?.id ?? 'empty'}
                  project={project}
                  slide={state.activeSlide}
                  slides={state.slides}
                  element={state.selectedElement}
                  onUpdateElement={actions.updateElement}
                  onDeleteElement={(id) => {
                    actions.deleteElement(id);
                    showNotice('Elemen sudah dihapus.');
                    setRightPanel('elements');
                  }}
                  onUpdateSlide={actions.updateSlide}
                  onUpdateKeyword={actions.updateKeywordMain}
                  onNotice={showNotice}
                />
              </div>
          </div>}
        </div>
      )}

      {step === 3 && (
        <section className="hs-step-section">
          <div className="step-panel">
            <div className="step-heading">
              <div>
                <p className="section-kicker">Langkah 3 — Coba mainkan</p>
                <h2>Coba alur cerita & nilai kuis</h2>
                <p className="muted">
                  Klik tombol buat pindah slide, jawab kuisnya, lalu lihat nilainya
                  {project.settings.activeSurface ? '. Tombol next/back dimatikan.' : '.'}
                </p>
              </div>
            </div>
            {hasSlides ? (
              <H5PRealPlayer key={`reader-${project.id}-${project.updatedAt}`} project={project} cpMinor={cpMinor} />
            ) : (
              <p className="muted">Belum ada slide. Selesaikan Langkah 1 dulu.</p>
            )}
          </div>
        </section>
      )}

      {step === 4 && (
        <section className="hs-step-section">
          <ExportStep
            project={project}
            cpMinor={cpMinor}
            onCpMinorChange={handleCpMinorChange}
            onBeforeExport={saveDraft}
            onNotice={showNotice}
          />
        </section>
      )}

      {/* Upload and export retain the footer; preview returns through the topbar. */}
      {(step === 1 || step === 4) && (
        <nav className="hs-step-nav" aria-label="Navigasi langkah">
          <span className="muted">
            Langkah {step} dari {WIZARD_STEPS.length} · {stepLabel}
          </span>
          <div className="hs-step-nav-actions">
            {step > 1 && (
              <button className="secondary-button" type="button" onClick={() => setStep(step - 1)}>
                Kembali
              </button>
            )}
            {canNext && (
              <button
                className="primary-button"
                type="button"
                title={step === 1 && !hasSlides ? 'Upload file dulu sampai jadi slide' : undefined}
                onClick={() => setStep(step + 1)}
              >
                Lanjut ke {nextLabel}
              </button>
            )}
          </div>
        </nav>
      )}

      <Toast message={notice} />
    </main>
  );
}

function prevNextId(ids: string[], current: string, dir: -1 | 1): string {
  const idx = ids.indexOf(current);
  const next = Math.min(ids.length - 1, Math.max(0, idx + dir));
  return ids[next] ?? current;
}
