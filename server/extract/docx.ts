import JSZip from 'jszip';
import { XMLParser } from 'fast-xml-parser';

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  parseTagValue: false,
  trimValues: false,
  processEntities: true,
});

function asArray<T>(v: T | T[] | undefined | null): T[] {
  if (v === undefined || v === null) return [];
  return Array.isArray(v) ? v : [v];
}

/** Text of a WordprocessingML paragraph (w:p). */
function wordParagraphText(p: any): string {
  let out = '';
  const walk = (node: any) => {
    if (!node) return;
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    if (typeof node !== 'object') return;
    for (const [k, v] of Object.entries(node)) {
      if (k === 'w:t') {
        if (typeof v === 'string' || typeof v === 'number') out += String(v);
        else if (v && typeof v === 'object' && '#text' in v) out += String((v as Record<string, unknown>)['#text'] ?? '');
      }
      else if (k === 'w:tab') out += '\t';
      else if (k === 'w:br' || k === 'w:cr') out += '\n';
      else if (k.startsWith('@_')) continue;
      else walk(v);
    }
  };
  walk(p);
  return out;
}

function tableText(tbl: any): string[] {
  const rows = asArray(tbl?.['w:tr']);
  const lines: string[] = [];
  for (const tr of rows) {
    const cells = asArray(tr?.['w:tc']).map((tc: any) => {
      const paras = asArray(tc?.['w:p']).map((p: any) => wordParagraphText(p).replace(/\s+/g, ' ').trim());
      return paras.filter(Boolean).join(' / ');
    });
    if (cells.some(Boolean)) lines.push(cells.join(' | '));
  }
  return lines;
}

export interface DocxResult {
  text: string;
  chars: number;
}

/** Extract paragraphs, lists and tables from a .docx file. */
export async function extractDocx(buf: ArrayBuffer): Promise<DocxResult> {
  const zip = await JSZip.loadAsync(buf);
  const xml = await zip.file('word/document.xml')?.async('string');
  if (!xml) return { text: '', chars: 0 };
  const parsed = parser.parse(xml) as any;
  const body = parsed?.['w:document']?.['w:body'];
  const out: string[] = [];
  const walkBody = (node: any) => {
    if (!node) return;
    if (Array.isArray(node)) {
      node.forEach(walkBody);
      return;
    }
    if (typeof node !== 'object') return;
    for (const [k, v] of Object.entries(node)) {
      if (k === 'w:p') {
        asArray(v).forEach((p: any) => {
          const t = wordParagraphText(p);
          t.split('\n').forEach((line) => {
            if (line.trim()) out.push(line.replace(/[ \t]+$/g, ''));
          });
        });
      } else if (k === 'w:tbl') {
        asArray(v).forEach((tbl: any) => out.push(...tableText(tbl)));
      } else if (k.startsWith('@_')) {
        continue;
      } else if (k === 'w:sectPr') {
        continue;
      } else {
        walkBody(v);
      }
    }
  };
  walkBody(body);
  const text = out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return { text, chars: text.length };
}
