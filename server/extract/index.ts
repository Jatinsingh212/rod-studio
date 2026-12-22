import type { SourceKind } from '../../shared/types';
import { extractPdf } from './pdf';
import { extractPptx } from './pptx';
import { extractDocx } from './docx';

export interface Extracted {
  name: string;
  kind: SourceKind;
  text: string;
  chars: number;
  pages?: number;
  slides?: number;
  needsOcr?: boolean;
  error?: string;
}

function kindFromName(name: string, mime: string): SourceKind {
  const ext = (name.split('.').pop() || '').toLowerCase();
  if (ext === 'pdf' || mime === 'application/pdf') return 'pdf';
  if (ext === 'pptx' || mime.includes('presentationml.presentation')) return 'pptx';
  if (ext === 'docx' || mime.includes('wordprocessingml.document')) return 'docx';
  if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'heic', 'heif'].includes(ext) || mime.startsWith('image/')) return 'image';
  if (['txt', 'md', 'markdown', 'csv', 'tsv', 'json', 'text', 'vtt', 'srt', 'log'].includes(ext) || mime.startsWith('text/')) return 'text';
  return 'unknown';
}

export async function extractFile(name: string, mime: string, buf: ArrayBuffer): Promise<Extracted> {
  const kind = kindFromName(name, mime || '');
  const base = { name, kind };
  try {
    if (kind === 'pdf') {
      const r = await extractPdf(buf);
      return { ...base, text: r.text, chars: r.chars, pages: r.pages, needsOcr: r.needsOcr };
    }
    if (kind === 'pptx') {
      const r = await extractPptx(buf);
      return { ...base, text: r.text, chars: r.chars, slides: r.slides };
    }
    if (kind === 'docx') {
      const r = await extractDocx(buf);
      return { ...base, text: r.text, chars: r.chars };
    }
    if (kind === 'image') {
      return { ...base, text: '', chars: 0, needsOcr: true };
    }
    if (kind === 'text') {
      const text = new TextDecoder('utf-8').decode(buf).replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').trim();
      return { ...base, text, chars: text.length };
    }
    // Unknown: try UTF-8 text if it looks like text
    const decoded = new TextDecoder('utf-8', { fatal: false }).decode(buf);
    const printable = decoded.replace(/[^\x09\x0A\x0D\x20-\x7E\u00A0-\uFFFF]/g, '');
    if (printable.length > decoded.length * 0.9 && printable.trim().length > 0) {
      return { ...base, kind: 'text', text: printable.trim(), chars: printable.trim().length };
    }
    return { ...base, text: '', chars: 0, error: 'Unsupported file type. Upload PDF, PPTX, DOCX, TXT/MD or images.' };
  } catch (e: any) {
    return { ...base, text: '', chars: 0, error: e?.message || 'Failed to extract text from this file.' };
  }
}
