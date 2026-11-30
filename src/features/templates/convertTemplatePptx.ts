import { unzipSync } from 'fflate';
import { API_BASE_URL } from '../../config/env';
import { getAuthToken } from '../../services/authService';
import { buildH5p, detectAvailableCpMinor } from '../exporter/api/h5pPackager';
import { buildSlidesFromPptx } from '../ingest/api/pptxConverter';
import { MAX_SLIDES_PER_PROJECT } from '../ingest/constants/uploadLimits';
import { inspectPptx } from '../studio/api/pptxParser';
import { createProject } from '../studio/constants/h5pModel';

export async function convertTemplatePptx(file: File): Promise<File> {
  const info = await inspectPptx(file);
  if (info.slideCount < 1 || info.slideCount > MAX_SLIDES_PER_PROJECT) throw new Error(`PPTX harus memiliki 1 sampai ${MAX_SLIDES_PER_PROJECT} slide.`);
  const form = new FormData(); form.append('file', file);
  const token = getAuthToken();
  const response = await fetch(`${API_BASE_URL}/templates/convert-pptx`, { method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {}, body: form });
  if (!response.ok) {
    const data = await response.json().catch(() => ({})) as { error?: string };
    throw new Error(data.error || 'Gagal mengonversi PPTX.');
  }
  const images = unzipSync(new Uint8Array(await response.arrayBuffer()));
  const title = file.name.replace(/\.pptx$/i, '');
  const project = createProject(title, info.aspect, file.name);
  project.slides = buildSlidesFromPptx(info).slides;
  const urls: string[] = [];
  try {
    project.slides.forEach((slide, index) => {
      const bytes = images[`slide-${index + 1}.jpg`] ?? images[`slide-${index + 1}.png`];
      if (!bytes) throw new Error('Hasil konversi tidak lengkap.');
      const url = URL.createObjectURL(new Blob([Uint8Array.from(bytes)], { type: images[`slide-${index + 1}.jpg`] ? 'image/jpeg' : 'image/png' }));
      urls.push(url); slide.backgroundUrl = url;
    });
    const minor = await detectAvailableCpMinor();
    if (minor === null) throw new Error('Pustaka Course Presentation tidak tersedia.');
    const result = await buildH5p(project, minor);
    if (result.media.failed.length) throw new Error('Sebagian media gagal dimasukkan ke template.');
    return new File([result.blob], `${title}.h5p`, { type: 'application/zip' });
  } finally {
    urls.forEach((url) => URL.revokeObjectURL(url));
    project.slides.forEach((slide) => slide.elements.forEach((element) => { if ('objectUrl' in element && element.objectUrl?.startsWith('blob:')) URL.revokeObjectURL(element.objectUrl); }));
  }
}
