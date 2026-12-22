import type { AIStatus, AISettings, SourceItem, SourceKind } from '../../shared/types';
import { uid } from '../../shared/format';
import { buildTranscriptionPrompt } from '../../shared/styleGuide';
import { api } from './api';
import { callModel, isAbort, visionReady } from './providers';
import { putFile } from './files';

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
    img.onerror = () => reject(new Error('This browser cannot open the image. Save it as JPG or PNG and add it again.'));
    img.src = src;
  });
}

/** Downscale a data-URL image to keep AI vision payloads small (JPEG). */
export async function downscaleDataUrl(dataUrl: string, maxDim = VISION_PX, quality = 0.86): Promise<string> {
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

/** Scanned pages transcribed per PDF. */
export const MAX_SCAN_PAGES = 40;
/** Longest side, in pixels, of any page or photo sent to a vision model. */
const VISION_PX = 1600;

/** Render pages of a PDF to JPEG data URLs in the browser (for scanned PDFs / transcripts). */
export async function renderPdfPages(
  file: Blob,
  { signal, onPage }: { signal?: AbortSignal; onPage?: (page: number, of: number) => void } = {},
): Promise<{ images: string[]; total: number }> {
  const pdfjs: any = await import('pdfjs-dist').catch(() => {
    // The usual cause is a new deployment replacing the files an open tab still points to.
    throw new Error('Part of the app could not be loaded. Reload the page and try again.');
  });
  const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const data = new Uint8Array(await file.arrayBuffer());
  const pdf = await pdfjs.getDocument({ data, isEvalSupported: false }).promise;
  const out: string[] = [];
  const n = Math.min(pdf.numPages, MAX_SCAN_PAGES);
  try {
    for (let i = 1; i <= n; i++) {
      signal?.throwIfAborted();
      onPage?.(i, n);
      const page = await pdf.getPage(i);
      // Sized by its longest side: small pages gain detail, and poster-sized ones cannot exhaust memory.
      const natural = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: VISION_PX / Math.max(natural.width, natural.height) });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas is not available in this browser.');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      // The default intent waits for animation frames, which browsers stop sending to background tabs,
      // so work would freeze as soon as the user looked at something else. "print" does not wait.
      const task = page.render({ canvasContext: ctx, viewport, canvas, intent: 'print' } as any);
      const stop = () => task.cancel();
      signal?.addEventListener('abort', stop, { once: true });
      try {
        await task.promise;
      } catch (e) {
        signal?.throwIfAborted();
        throw e;
      } finally {
        signal?.removeEventListener('abort', stop);
      }
      out.push(canvas.toDataURL('image/jpeg', 0.86));
      page.cleanup();
    }
  } finally {
    await pdf.destroy().catch(() => undefined);
  }
  return { images: out, total: pdf.numPages };
}

const MAX_FILE_MB = 25;

/** Run `work` over `items`, at most `size` at a time. */
export async function pool<T>(items: T[], size: number, work: (item: T, index: number) => Promise<void>): Promise<void> {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        await work(items[i], i);
      }
    }),
  );
}

/** Placeholder sources for newly added files, shown immediately while their text is read. */
export function sourcesFromFiles(files: File[]): SourceItem[] {
  return files.map((f) => {
    const base = { id: uid('s'), name: f.name || 'Pasted image', text: '', file: f };
    if (f.size > MAX_FILE_MB * 1024 * 1024) return { ...base, kind: 'unknown', status: 'error', error: `Larger than ${MAX_FILE_MB} MB.` };
    return isImageFile(f)
      ? { ...base, kind: 'image', status: 'needs-ocr', previewUrl: URL.createObjectURL(f) }
      : { ...base, kind: 'unknown', status: 'reading' };
  });
}

/**
 * Read newly added files: images stay in the browser (transcribed with AI vision), everything else
 * goes to /api/extract, one file per request. `onRead` receives each result as it arrives.
 */
export async function readSources(added: SourceItem[], onRead: (id: string, patch: Partial<SourceItem>) => void): Promise<void> {
  await Promise.all(added.filter((s) => s.kind === 'image' && s.file).map((s) => putFile(s.id, s.file!)));
  await pool(
    added.filter((s) => s.status === 'reading'),
    3,
    async (s) => {
      try {
        const r = await api.extract(s.file as File);
        const status: SourceItem['status'] = r.error ? 'error' : r.needsOcr ? 'needs-ocr' : r.text.trim() ? 'ready' : 'empty';
        if (r.needsOcr) await putFile(s.id, s.file!);
        onRead(s.id, {
          kind: (r.kind || 'unknown') as SourceKind,
          text: r.text || '',
          chars: r.chars,
          pages: r.pages,
          slides: r.slides,
          needsOcr: r.needsOcr,
          status,
          error: r.error,
        });
      } catch (e: any) {
        onRead(s.id, { status: 'error', error: e?.message || 'Text extraction failed.' });
      }
    },
  );
}

export interface Transcript {
  text: string;
  /** Set when some pages are missing from the text. */
  warning?: string;
}

/** Transcribe an image or scanned PDF using the configured vision-capable AI model. */
export async function transcribeSource(
  source: SourceItem,
  settings: AISettings,
  aiStatus: AIStatus | null,
  onProgress?: (message: string) => void,
  signal?: AbortSignal,
): Promise<Transcript> {
  const ready = visionReady(settings, aiStatus);
  if (!ready.ok) throw new Error(ready.reason || 'No vision-capable AI provider is configured.');
  if (!source.file) throw new Error('The original file is no longer in this browser. Add it again, or type the notes below.');
  const system =
    'You are a meticulous transcriber of meeting notes, handwritten pages and scanned documents. Transcribe faithfully and return only the transcription text.';
  const user = buildTranscriptionPrompt(source.name);
  let images: string[] = [];
  let total = 1;

  if (source.kind === 'image') {
    onProgress?.('Preparing image…');
    images = [await downscaleDataUrl(await fileToDataUrl(source.file))];
  } else {
    onProgress?.('Opening the scan…');
    ({ images, total } = await renderPdfPages(source.file, {
      signal,
      onPage: (page, of) => onProgress?.(`Preparing page ${page} of ${of}…`),
    }));
    if (!images.length) throw new Error('No pages could be rendered from this PDF.');
  }

  const parts: string[] = [];
  const failed: number[] = [];
  let firstError: Error | null = null;
  for (let i = 0; i < images.length; i++) {
    signal?.throwIfAborted();
    onProgress?.(images.length > 1 ? `Transcribing page ${i + 1} of ${images.length}…` : 'Transcribing with AI vision…');
    try {
      const res = await callModel(settings, aiStatus, { system, user, images: [images[i]], temperature: 0.1, maxTokens: 4096, signal });
      parts.push(images.length > 1 ? `--- Page ${i + 1} ---\n${res.text.trim()}` : res.text.trim());
    } catch (e: any) {
      if (isAbort(e)) throw e;
      firstError ??= e;
      failed.push(i + 1);
      // Two failures before anything worked means the provider is the problem, not the page.
      if (!parts.length && failed.length >= 2) break;
      if (images.length > 1) parts.push(`--- Page ${i + 1} ---\n[page ${i + 1} not transcribed]`);
    }
  }
  if (firstError && parts.length === failed.length) throw firstError;
  const warnings = [
    failed.length ? `Page ${failed.join(', ')} could not be transcribed (${firstError?.message}).` : '',
    total > images.length ? `Only the first ${images.length} of ${total} pages were transcribed. Split the PDF to add the rest.` : '',
  ].filter(Boolean);
  return { text: parts.join('\n\n').trim(), warning: warnings.join(' ') || undefined };
}
