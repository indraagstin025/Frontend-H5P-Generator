import { useCallback, useEffect, useState } from 'react';
import { apiDownload, apiFetch } from '../../services/api';
import { formatNetworkError } from '../../services/network';
import { TemplateCover, type Template } from '../../features/templates/TemplatesHome';
import '../../dashboard-canva.css';

export function AdminTemplatesPage() {
  const [items, setItems] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const load = useCallback((signal?: AbortSignal) => apiFetch<{ data: Template[] }>('/templates/admin', { signal }).then((result) => {
    if (!signal?.aborted) setItems(result.data);
  }), []);
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal).catch((err) => { if (!controller.signal.aborted) setError(formatNetworkError(err, 'Gagal memuat template.')); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [load]);
  const action = async (item: Template, remove: boolean) => {
    if (remove && !window.confirm(`Hapus template "${item.title}"?`)) return;
    setBusy(true); setError('');
    try { await apiFetch(`/templates/admin/${item.id}${remove ? '' : '/approve'}`, { method: remove ? 'DELETE' : 'PATCH' }); await load(); }
    catch (err) { setError(formatNetworkError(err, 'Tindakan gagal.')); }
    finally { setBusy(false); }
  };
  const download = async (item: Template) => {
    setBusy(true); setError('');
    try {
      const { blob } = await apiDownload(`/templates/${item.id}/file`, { method: 'GET' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a'); link.href = url; link.download = item.fileName; link.click();
      URL.revokeObjectURL(url);
    } catch (err) { setError(formatNetworkError(err, 'Gagal mengunduh template.')); }
    finally { setBusy(false); }
  };
  const visible = items.filter((item) => {
    const search = query.trim().toLocaleLowerCase('id-ID');
    const date = new Date(item.createdAt);
    const localDate = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    return (!search || [item.title, item.fileName, item.author].some((value) => value.toLocaleLowerCase('id-ID').includes(search)))
      && (!dateFrom || localDate >= dateFrom) && (!dateTo || localDate <= dateTo);
  });
  return <div className="db-scope db-scope--reference templates-home projects-home">
    <div className="db-section-head"><div><h1 className="db-section-title">Kelola Template</h1><p className="db-section-subtitle">Tinjau dan setujui template sebelum dibagikan kepada pengguna.</p></div></div>
    <div className="materials-toolbar">
      <label className="materials-filter-field">Cari template<input className="materials-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Cari judul, nama file, atau pengunggah..." /></label>
      <label className="materials-filter-field">Tanggal mulai<input type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} /></label>
      <label className="materials-filter-field">Tanggal akhir<input type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} /></label>
    </div>
    {loading && <p role="status">Memuat template...</p>}
    {error && <p role="alert">{error}</p>}
    {!loading && [false, true].map((approved) => {
      const sectionItems = visible.filter((item) => item.approved === approved);
      return <section className="materials-recent" key={String(approved)}>
        <div className="db-section-head"><div><h2 className="db-section-title">{approved ? 'Sudah disetujui' : 'Menunggu persetujuan'}</h2><p className="db-section-subtitle">{sectionItems.length} template</p></div></div>
        {sectionItems.length === 0 && <p>{query || dateFrom || dateTo ? 'Tidak ada template yang cocok dengan pencarian atau filter.' : approved ? 'Belum ada template yang disetujui.' : 'Tidak ada template yang menunggu persetujuan.'}</p>}
        <div className="materials-recent-grid">{sectionItems.map((item) => <article className="materials-recent-card" key={item.id}>
      <TemplateCover item={item} /><div className="materials-recent-body"><h2 className="materials-recent-title">{item.title}</h2><p>Oleh {item.author}</p><p>{item.approved ? 'Disetujui' : 'Menunggu persetujuan'}</p><p>{new Date(item.createdAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
        <div><button type="button" className="secondary-button" disabled={busy} onClick={() => void download(item)}>Unduh</button>{!item.approved && <button type="button" className="secondary-button" disabled={busy} onClick={() => void action(item, false)}>Setujui</button>}<button type="button" className="secondary-button" disabled={busy} onClick={() => void action(item, true)}>Hapus</button></div>
      </div></article>)}</div>
      </section>;
    })}
  </div>;
}
