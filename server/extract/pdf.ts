import { extractText, getDocumentProxy } from 'unpdf';

export interface PdfResult {
  text: string;
  pages: number;
  chars: number;
  needsOcr: boolean;
}

/** Extract the text layer of a PDF page by page. Scanned PDFs yield needsOcr = true. */
export async function extractPdf(buf: ArrayBuffer): Promise<PdfResult> {
  const bytes = new Uint8Array(buf);
  const pdf = await getDocumentProxy(bytes);
  const { totalPages, text } = await extractText(pdf, { mergePages: false });
  const pages: string[] = Array.isArray(text) ? text : [String(text)];
  const parts: string[] = [];
  let meaningful = 0;
  pages.forEach((t, i) => {
    const clean = (t || '').replace(/\r/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    meaningful += clean.replace(/\s/g, '').length;
    parts.push(`===== PAGE ${i + 1} =====\n${clean}`);
  });
  const joined = parts.join('\n\n').trim();
  // Fewer than ~40 non-space characters per page on average → treat as image-only / scanned.
  const needsOcr = pages.length > 0 && meaningful / pages.length < 40;
  return { text: needsOcr ? '' : joined, pages: totalPages || pages.length, chars: joined.length, needsOcr };
}
