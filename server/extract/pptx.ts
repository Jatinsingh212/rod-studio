import JSZip from 'jszip';
import { XMLParser } from 'fast-xml-parser';

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  preserveOrder: false,
  parseTagValue: false,
  trimValues: false,
  processEntities: true,
});

type XmlNode = Record<string, any>;

function asArray<T>(v: T | T[] | undefined | null): T[] {
  if (v === undefined || v === null) return [];
  return Array.isArray(v) ? v : [v];
}

/** Text of a DrawingML paragraph (a:p) — concatenates all a:t runs, honours a:br as newline. */
function drawingParagraphText(p: any): string {
  let out = '';
  const walk = (node: any) => {
    if (!node) return;
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    if (typeof node !== 'object') return;
    for (const [k, v] of Object.entries(node)) {
      if (k === 'a:t') {
        out += typeof v === 'string' || typeof v === 'number' ? String(v) : '';
      } else if (k === 'a:br') {
        out += '\n';
      } else if (k === 'a:r' || k === 'a:fld' || k === 'a:endParaRPr' || k === 'a:rPr' || k === 'a:pPr') {
        walk(v);
      } else {
        walk(v);
      }
    }
  };
  walk(p);
  return out;
}

function tableRows(tbl: any): string[] {
  const rows = asArray(tbl?.['a:tr']);
  const lines: string[] = [];
  for (const tr of rows) {
    const cells = asArray(tr?.['a:tc']).map((tc: any) => {
      const paras = asArray(tc?.['a:txBody']?.['a:p'] ?? tc?.['a:p']);
      return paras
        .map((p: any) => drawingParagraphText(p).replace(/\s+/g, ' ').trim())
        .filter(Boolean)
        .join(' / ');
    });
    if (cells.some(Boolean)) lines.push(cells.join(' | '));
  }
  return lines;
}

/** Collect text paragraphs and table rows from a DrawingML tree in document order. */
function collectDrawing(node: any, out: string[]): void {
  if (!node) return;
  if (Array.isArray(node)) {
    node.forEach((n) => collectDrawing(n, out));
    return;
  }
  if (typeof node !== 'object') return;
  for (const [k, v] of Object.entries(node)) {
    if (k === 'a:tbl') {
      asArray(v).forEach((tbl) => {
        out.push(...tableRows(tbl));
      });
      continue;
    }
    if (k === 'a:p') {
      asArray(v).forEach((p) => {
        const t = drawingParagraphText(p);
        t.split('\n').forEach((line) => {
          if (line.trim()) out.push(line.trim());
        });
      });
      continue;
    }
    if (k === 'a:t') continue;
    if (k.startsWith('@_')) continue;
    collectDrawing(v, out);
  }
}

function slideText(xml: string): string[] {
  const parsed = parser.parse(xml) as XmlNode;
  const out: string[] = [];
  const spTree = parsed?.['p:sld']?.['p:cSld']?.['p:spTree'];
  if (spTree) collectDrawing(spTree, out);
  return out;
}

function notesText(xml: string): string[] {
  const parsed = parser.parse(xml) as XmlNode;
  const out: string[] = [];
  const spTree = parsed?.['p:notes']?.['p:cSld']?.['p:spTree'];
  if (spTree) collectDrawing(spTree, out);
  // Drop pure slide-number placeholders like "1" or "12"
  return out.filter((l) => !/^\d{1,3}$/.test(l.trim()));
}

export interface PptxResult {
  text: string;
  slides: number;
  chars: number;
}

/** Extract slide text (shapes, tables) and speaker notes from a PPTX file. */
export async function extractPptx(buf: ArrayBuffer): Promise<PptxResult> {
  const zip = await JSZip.loadAsync(buf);
  const slideFiles = Object.keys(zip.files)
    .map((name) => {
      const m = /^ppt\/slides\/slide(\d+)\.xml$/.exec(name);
      return m ? { name, num: parseInt(m[1], 10) } : null;
    })
    .filter(Boolean) as { name: string; num: number }[];
  slideFiles.sort((a, b) => a.num - b.num);

  let title = '';
  try {
    const core = await zip.file('docProps/core.xml')?.async('string');
    if (core) {
      const cp = parser.parse(core) as XmlNode;
      title = String(cp?.['cp:coreProperties']?.['dc:title'] ?? '').trim();
    }
  } catch {
    /* ignore */
  }

  const parts: string[] = [];
  if (title) parts.push(`Presentation title: ${title}`);

  for (let i = 0; i < slideFiles.length; i++) {
    const sf = slideFiles[i];
    const xml = await zip.file(sf.name)?.async('string');
    const lines = xml ? slideText(xml) : [];
    // speaker notes via relationships
    let notes: string[] = [];
    try {
      const relsName = `ppt/slides/_rels/slide${sf.num}.xml.rels`;
      const relsXml = await zip.file(relsName)?.async('string');
      if (relsXml) {
        const rels = parser.parse(relsXml) as XmlNode;
        const relList = asArray(rels?.['Relationships']?.['Relationship']);
        const notesRel = relList.find((r: any) => String(r?.['@_Type'] || '').endsWith('/notesSlide'));
        if (notesRel) {
          const target = String(notesRel['@_Target'] || '').replace(/^\.\.\//, 'ppt/').replace(/^\//, '');
          const nXml = await zip.file(target)?.async('string');
          if (nXml) notes = notesText(nXml);
        }
      }
    } catch {
      /* ignore notes errors */
    }
    parts.push(`===== SLIDE ${i + 1} =====`);
    parts.push(lines.length ? lines.join('\n') : '(no text on this slide)');
    if (notes.length) parts.push(`[Speaker notes] ${notes.join('\n')}`);
    parts.push('');
  }
  const text = parts.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return { text, slides: slideFiles.length, chars: text.length };
}
