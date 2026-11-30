import { useCallback, useEffect, useRef, useState } from 'react';
import { apiDownload, apiFetch } from '../../services/api';
import { apiUpload } from '../../services/apiUpload';
import { formatNetworkError } from '../../services/network';
import { parseH5p } from '../exporter/api/h5pPackager';
import { persistImportedH5pProject } from '../ingest/api/serverIngest';
import { convertTemplatePptx } from './convertTemplatePptx';
import type { Project } from '../studio/constants/h5pModel';
import { ProjectSlideThumbnail } from '../projects/components/ProjectSlideThumbnail';
import './templates.css';

export type Template = { id: string; title: string; fileName: string; author: string; createdAt: string; coverType: string | null; approved: boolean };

export function TemplateCover({ item }: { item: Template }) {
  const [url, setUrl] = useState('');
  const [project, setProject] = useState<Project | null>(null);
  useEffect(() => {
    let objectUrl = '';
    let parsedProject: Project | null = null;
    let cancelled = false;
    const h5p = item.fileName.toLowerCase().endsWith('.h5p');
    void apiDownload(`/templates/${item.id}/${h5p ? 'file' : 'cover'}`, { method: 'GET', timeout: 180000 }).then(async ({ blob }) => {
      if (h5p) {
        parsedProject = await parseH5p(new File([blob], item.fileName));
        parsedProject.id = `temp-template-${item.id}`;
        if (!cancelled) setProject(parsedProject);
        else releaseProject(parsedProject);
      } else if (!cancelled) { objectUrl = URL.createObjectURL(blob); setUrl(objectUrl); }
    }).catch(() => {});
    return () => { cancelled = true; if (objectUrl) URL.revokeObjectURL(objectUrl); if (parsedProject) releaseProject(parsedProject); };
  }, [item.id, item.fileName]);
  return project ? <ProjectSlideThumbnail project={project} /> : <div className="template-cover">{url ? <img src={url} alt={`Slide pertama ${item.title}`} /> : <span>Pratinjau belum tersedia</span>}</div>;
}

function releaseProject(project: Project) {
  for (const slide of project.slides) {
    if (slide.backgroundUrl?.startsWith('blob:')) URL.revokeObjectURL(slide.backgroundUrl);
    for (const element of slide.elements) if ('objectUrl' in element && element.objectUrl?.startsWith('blob:')) URL.revokeObjectURL(element.objectUrl);
  }
}

export function TemplatesHome({ onOpen, onNotice, mine = false }: { onOpen: (project: Project, from: string, options?: { step?: number; saved?: boolean }) => void; onNotice: (message: string) => void; mine?: boolean }) {
  const [loadedTemplates, setLoadedTemplates] = useState<{ mine: boolean; items: Template[] }>({ mine, items: [] });
  const items = loadedTemplates.mine === mine ? loadedTemplates.items : [];
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const load = useCallback((signal?: AbortSignal) => apiFetch<{ data: Template[] }>(mine ? '/templates/mine' : '/templates', { signal }).then((result) => {
    if (!signal?.aborted) setLoadedTemplates({ mine, items: result.data });
  }), [mine]);
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal).catch((err) => { if (!controller.signal.aborted) setError(formatNetworkError(err, 'Gagal memuat template.')); });
    return () => controller.abort();
  }, [load]);
  const upload = async (file?: File) => {
    if (!file) return;
    setBusy(true); setError('');
    try {
      const templateFile = file.name.toLowerCase().endsWith('.pptx') ? await convertTemplatePptx(file) : file;
      const form = new FormData(); form.append('file', templateFile);
      await apiUpload('/templates', form);
      await load(); onNotice('Template berhasil diunggah dan menunggu persetujuan admin.');
    } catch (err) { setError(formatNetworkError(err, 'Gagal mengunggah template.')); }
    finally { setBusy(false); }
  };
  const remove = async (item: Template) => {
    if (!window.confirm(`Hapus template "${item.title}"?`)) return;
    setBusy(true); setError('');
    try { await apiFetch(`/templates/mine/${item.id}`, { method: 'DELETE' }); await load(); onNotice('Template berhasil dihapus.'); }
    catch (err) { setError(formatNetworkError(err, 'Gagal menghapus template.')); }
    finally { setBusy(false); }
  };
  const openTemplate = async (item: Template) => {
    setBusy(true); setError('');
    try {
      const { blob } = await apiDownload(`/templates/${item.id}/file`, { method: 'GET' });
      const original = new File([blob], item.fileName);
      const file = item.fileName.toLowerCase().endsWith('.pptx') ? await convertTemplatePptx(original) : original;
      const existing = await apiFetch<{ data: Array<{ title: string }> }>('/projects');
      const names = new Set(existing.data.map((project) => project.title.trim().toLocaleLowerCase('id-ID')));
      let title = item.title; let number = 1;
      while (names.has(title.toLocaleLowerCase('id-ID'))) { title = `${item.title} (${number})`; number += 1; }
      const parsed = await parseH5p(file);
      parsed.title = title; parsed.settings.projectTitle = title;
      const project = await persistImportedH5pProject(parsed);
      onOpen(project, mine ? '/template-saya' : '/template', { saved: true });
    } catch (err) { setError(formatNetworkError(err, 'Gagal membuka template.')); }
    finally { setBusy(false); }
  };
  return <section className="templates-home">
    <div className="db-section-head"><div><h2 className="db-section-title">{mine ? 'Template Saya' : 'Jelajahi template'}</h2><p className="db-section-subtitle">{mine ? 'Lihat template yang Anda unggah dan status persetujuannya.' : 'Gunakan template dari komunitas atau bagikan karya Anda.'}</p></div>
      <button className="secondary-button" disabled={busy} type="button" onClick={() => input.current?.click()}>Unggah template</button>
      <input ref={input} hidden type="file" accept=".h5p,.pptx" onChange={(event) => { void upload(event.currentTarget.files?.[0]); event.currentTarget.value = ''; }} />
    </div>
    {error && <p role="alert">{error}</p>}
    {busy && <p role="status">Memproses template...</p>}
    {!items.length && !error && <p>{mine ? 'Anda belum mengunggah template.' : 'Belum ada template yang disetujui.'}</p>}
    <div className="materials-recent-grid">{items.map((item) => <article className="materials-recent-card" key={item.id}>
      <TemplateCover item={item} />
      <div className="materials-recent-body"><h3 className="materials-recent-title">{item.title}</h3><p>Oleh {item.author}</p><p>{item.fileName.toLowerCase().endsWith('.h5p') ? 'H5P' : 'PPTX'}</p>
        {mine && <p>{item.approved ? 'Disetujui' : 'Menunggu persetujuan'}</p>}
        <div><span>{new Date(item.createdAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}</span><button className="secondary-button" disabled={busy} type="button" onClick={() => void openTemplate(item)}>Gunakan template</button>{mine && <button className="secondary-button" disabled={busy} type="button" onClick={() => void remove(item)}>Hapus</button>}</div>
      </div>
    </article>)}</div>
  </section>;
}
