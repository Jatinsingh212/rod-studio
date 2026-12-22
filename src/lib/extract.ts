import type { AIStatus, AISettings, SourceItem, SourceKind } from '../../shared/types';
import { uid } from '../../shared/format';
import { buildTranscriptionPrompt } from '../../shared/styleGuide';
import { api } from './api';
import { callModel, visionReady } from './providers';

const IMAGE_EXT = /\.(png|jpe?g|webp|gif|bmp|heic|heif)$/i;

export function isImageFile(f: File): boolean {
  return f.type.startsWith('image/') || IMAGE_EXT.test(f.name);
}

export function fileToDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the file.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load the image.'));
    img.src = src;
  });
}

/** Downscale a data-URL image to keep AI vision payloads small (JPEG). */
export async function downscaleDataUrl(dataUrl: string, maxDim = 1600, quality = 0.86): Promise<string> {
  if (typeof document === 'undefined') return dataUrl;
  const img = await loadImage(dataUrl);
  const w0 = img.naturalWidth || img.width;
  const h0 = img.naturalHeight || img.height;
  if (!w0 || !h0) return dataUrl;
  const scale = Math.min(1, maxDim / Math.max(w0, h0));
  if (scale >= 1 && dataUrl.length < 900_000) return dataUrl;
  const w = Math.max(1, Math.round(w0 * scale));
  const h = Math.max(1, Math.round(h0 * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return dataUrl;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL('image/jpeg', quality);
}

/** Render pages of a PDF to JPEG data URLs in the browser (for scanned PDFs / transcripts). */
export async function renderPdfPages(file: File, maxPages = 15, scale = 1.6): Promise<string[]> {
  const pdfjs: any = await import('pdfjs-dist');
  const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const data = new Uint8Array(await file.arrayBuffer());
  const pdf = await pdfjs.getDocument({ data, isEvalSupported: false }).promise;
  const out: string[] = [];
  const n = Math.min(pdf.numPages, maxPages);
  try {
    for (let i = 1; i <= n; i++) {
      const page = await pdf.getPage(i);
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas is not available in this browser.');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport, canvas } as any).promise;
      out.push(await downscaleDataUrl(canvas.toDataURL('image/jpeg', 0.86), 1700, 0.86));
      page.cleanup();
    }
  } finally {
    await pdf.destroy().catch(() => undefined);
  }
  return out;
}

/**
 * Add dropped/selected files as sources: images stay client-side (transcribed with AI vision),
 * everything else is sent to /api/extract for text extraction.
 */
export async function addFiles(files: File[]): Promise<SourceItem[]> {
  const images = files.filter(isImageFile);
  const others = files.filter((f) => !isImageFile(f));
  const out: SourceItem[] = [];

  for (const f of images) {
    try {
      const previewUrl = await fileToDataUrl(f);
      out.push({
        id: uid('s'),
        name: f.name,
        kind: 'image',
        text: '',
        previewUrl,
        file: f,
        status: 'needs-ocr',
      });
    } catch (e: any) {
      out.push({
        id: uid('s'),
        name: f.name,
        kind: 'image',
        text: '',
        file: f,
        status: 'error',
        error: e?.message || 'Could not read this image.',
      });
    }
  }

  for (let i = 0; i < others.length; i += 8) {
    const batch = others.slice(i, i + 8);
    try {
      const results = await api.extract(batch);
      results.forEach((r, idx) => {
        const f = batch[idx];
        const status: SourceItem['status'] = r.error
          ? 'error'
          : r.needsOcr
            ? 'needs-ocr'
            : r.text.trim()
              ? 'ready'
              : 'empty';
        out.push({
          id: uid('s'),
          name: r.name || f?.name || 'file',
          kind: (r.kind || 'unknown') as SourceKind,
          text: r.text || '',
          chars: r.chars,
          pages: r.pages,
          slides: r.slides,
          needsOcr: r.needsOcr,
          status,
          error: r.error,
          file: f,
        });
      });
      for (let k = results.length; k < batch.length; k++) {
        out.push({
          id: uid('s'),
          name: batch[k].name,
          kind: 'unknown',
          text: '',
          status: 'error',
          error: 'The server returned no extraction result for this file.',
          file: batch[k],
        });
      }
    } catch (e: any) {
      for (const f of batch) {
        out.push({
          id: uid('s'),
          name: f.name,
          kind: 'unknown',
          text: '',
          status: 'error',
          error: e?.message || 'Text extraction failed.',
          file: f,
        });
      }
    }
  }
  return out;
}

/** Transcribe an image or scanned PDF using the configured vision-capable AI model. */
export async function transcribeSource(
  source: SourceItem,
  settings: AISettings,
  aiStatus: AIStatus | null,
  onProgress?: (message: string) => void,
): Promise<string> {
  const ready = visionReady(settings, aiStatus);
  if (!ready.ok) throw new Error(ready.reason || 'No vision-capable AI provider is configured.');
  const system =
    'You are a meticulous transcriber of meeting notes, handwritten pages and scanned documents. Transcribe faithfully and return only the transcription text.';
  const user = buildTranscriptionPrompt(source.name);
  const images: string[] = [];

  if (source.kind === 'image') {
    if (!source.previewUrl) {
      throw new Error('The image is no longer available after reloading the page. Please re-add the file, or type the notes manually.');
    }
    onProgress?.('Preparing image…');
    images.push(await downscaleDataUrl(source.previewUrl, 1600, 0.86));
  } else if (source.kind === 'pdf' && source.file) {
    onProgress?.('Rendering scanned pages…');
    images.push(...(await renderPdfPages(source.file, 15, 1.6)));
    if (!images.length) throw new Error('No pages could be rendered from this PDF.');
  } else {
    throw new Error('This source cannot be transcribed. Re-upload the scanned PDF or image, or type the text manually.');
  }

  const parts: string[] = [];
  for (let i = 0; i < images.length; i++) {
    onProgress?.(
      images.length > 1 ? `Transcribing page ${i + 1} of ${images.length}…` : 'Transcribing with AI vision…',
    );
    const res = await callModel(settings, aiStatus, {
      system,
      user,
      images: [images[i]],
      temperature: 0.1,
      maxTokens: 4096,
    });
    const text = res.text.trim();
    if (images.length > 1) parts.push(`--- Page ${i + 1} ---\n${text}`);
    else parts.push(text);
  }
  return parts.join('\n\n').trim();
}
