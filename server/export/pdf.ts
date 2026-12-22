import {
  PDFDocument,
  PDFFont,
  PDFName,
  PDFPage,
  PDFRef,
  PDFHexString,
  StandardFonts,
  beginText,
  endText,
  moveText,
  rgb,
  setFontAndSize,
  setWordSpacing,
  showText,
} from 'pdf-lib';
import type { RodDoc } from '../../shared/types';
import { romanLower, splitBold } from '../../shared/format';
import { arialWidth as winAnsiWidth } from './arial';

/*
 * PDF layout engine for the Department's Record of Discussion.
 *
 * Every measurement below was taken from the exemplar RoD PDF (Letter, 612 × 792 pt):
 *   - Arial 12 pt throughout; six-line bold header block at 15.85 pt leading;
 *   - body at 14.9 pt exact leading, justified, bold paragraph numbers with a 17.1 pt
 *     hanging indent, one blank body line between paragraphs;
 *   - roman sub-items (i., ii., …) right-aligned at 97.6 pt with text at 100.8 pt;
 *   - centred "*********" divider and bold "List of Participants" heading;
 *   - a three-column grid table (49.3 / 162.0 / 245.6 pt) with 22.44 pt single-line rows
 *     and 38.16 pt two-line rows.
 *
 * The PDF embeds the standard Helvetica / Helvetica Bold fonts (metrically compatible
 * with Arial), while line-breaking uses Arial's own advance widths so that line breaks
 * and justification follow Arial metrics as closely as possible.
 */

/** The rupee sign is as wide as a digit in Arial; the standard PDF fonts do not contain it. */
const RUPEE = '₹';
const RUPEE_UNITS = 556;

function arialWidth(text: string, bold = false, size = 12): number {
  const parts = text.split(RUPEE);
  return parts.reduce((w, p) => w + winAnsiWidth(p, bold, size), 0) + ((parts.length - 1) * RUPEE_UNITS * size) / 1000;
}

const PAGE_W = 612;
const PAGE_H = 792;
const TOP = 51.9; // layout top of the first header line (text bbox top ≈ 50.0)
const BOTTOM_EDGE = 732; // 792 − 60 pt bottom margin
const HEADER_LINE = 15.85;
const BODY_LINE = 14.9;
const FONT_SIZE = 12;
const BASELINE = 10.9; // baseline below the top of a 14.9 pt body line
const NUM_X = 64.8;
const TEXT_X = 81.9;
const RIGHT_EDGE = 550.6;
const TEXT_W = RIGHT_EDGE - TEXT_X; // 468.7
const SUB_TEXT_X = 100.8;
const SUB_TEXT_W = RIGHT_EDGE - SUB_TEXT_X; // 449.8
const SUB_NUM_RIGHT = 97.0;
/** Arial set by Word fits slightly more than the plain measure on full lines. */
const FIT_SLACK = 4.3;
const SPACE = arialWidth(' ', false, FONT_SIZE); // 3.336 pt
const BLACK = rgb(0, 0, 0);

/* Participants table geometry (measured from the exemplar). */
const COL_X = [77.54, 126.86, 288.89, 534.46];
const COL_W = [COL_X[1] - COL_X[0], COL_X[2] - COL_X[1], COL_X[3] - COL_X[2]];
const CELL_PAD = 5.4;
const CELL_LINE = 15.9;
const ROW_EXTRA = 6.54;
const MIN_ROW = 22.44;
const CELL_BASE = 10.23; // baseline below the top of a cell line
const BORDER = 0.48;

/* ------------------------------------------------------------------ text sanitising */

/** Characters that WinAnsi (cp1252) can encode beyond Latin-1. */
const WIN_EXTRA = new Set(['€', '‚', 'ƒ', '„', '…', '†', '‡', 'ˆ', '‰', 'Š', '‹', 'Œ', 'Ž', '‘', '’', '“', '”', '•', '–', '—', '˜', '™', 'š', '›', 'œ', 'ž', 'Ÿ']);

/**
 * Convert text to drawable text: WinAnsi plus ₹ (drawn with its own glyph). Unsupported scripts are
 * dropped (the DOCX export retains them; the app warns first) and exotic dashes/spaces are normalised.
 */
function winAnsiRaw(input: string): string {
  let out = '';
  for (const ch of (input || '').normalize('NFC')) {
    const cp = ch.codePointAt(0)!;
    if (ch === RUPEE) {
      out += ch;
      continue;
    }
    if (cp === 0x00a0 || cp === 0x2007 || cp === 0x202f) {
      out += ' ';
      continue;
    }
    if ((cp >= 0x20 && cp <= 0x7e) || (cp >= 0xa1 && cp <= 0xff) || WIN_EXTRA.has(ch)) {
      out += ch;
      continue;
    }
    if (cp === 0x2010 || cp === 0x2011 || cp === 0x2212) {
      out += '-';
      continue;
    }
    if (cp === 0x200b || cp === 0x200c || cp === 0x200d || cp === 0xfe0f || cp === 0x00ad) continue;
    if (cp === 0x2018 || cp === 0x201b) {
      out += '‘';
      continue;
    }
    if (cp === 0x201c || cp === 0x201d || cp === 0x201e) {
      out += cp === 0x201c ? '“' : '”';
      continue;
    }
    if (cp === 0x2013 || cp === 0x2014) {
      out += cp === 0x2013 ? '–' : '—';
      continue;
    }
    if (cp === 0x2026) {
      out += '…';
      continue;
    }
    // Devanagari and other scripts cannot be encoded in a standard PDF font.
  }
  return out;
}

function winAnsi(input: string): string {
  return winAnsiRaw(input).replace(/[ \t]{2,}/g, ' ').trim();
}

/* ------------------------------------------------------------------ line building */

interface Fragment {
  text: string;
  bold: boolean;
  width: number;
  /** True when this fragment starts a new word (a space precedes it unless it starts the line). */
  spaceBefore: boolean;
}

interface Line {
  frags: Fragment[];
  /** Sum of fragment widths plus natural spaces between words. */
  width: number;
}

function fragWidth(text: string, bold: boolean): number {
  return arialWidth(text, bold, FONT_SIZE);
}

/** Break WinAnsi text into word fragments; hyphens are valid break opportunities. */
function tokenize(text: string): Fragment[] {
  const out: Fragment[] = [];
  let pendingSpace = false;
  for (const seg of splitBold(text || '')) {
    const clean = winAnsiRaw(seg.text);
    if (!clean) continue;
    // Walk whitespace / non-whitespace runs so spaces are tracked across bold boundaries
    // ("proposed **curtain raiser event**, which" must not gain a space before the comma).
    const re = /\s+|[^\s]+/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(clean))) {
      if (/^\s/.test(m[0])) {
        pendingSpace = true;
        continue;
      }
      // Split after hyphens so "under-utilisation" may break as "under-" / "utilisation".
      const parts = m[0].split(/(?<=-)/).filter(Boolean);
      parts.forEach((part, i) => {
        out.push({
          text: part,
          bold: seg.bold,
          width: fragWidth(part, seg.bold),
          spaceBefore: i === 0 && out.length > 0 && pendingSpace,
        });
      });
      pendingSpace = false;
    }
  }
  return out;
}

/** Greedy word wrap with Arial widths and Word-like fit slack. Overlong words are hard-split. */
function wrapFragments(tokens: Fragment[], maxWidth: number): Line[] {
  const limit = maxWidth + FIT_SLACK;
  const lines: Line[] = [];
  let cur: Fragment[] = [];
  let curW = 0;

  const flush = () => {
    if (cur.length) {
      lines.push({ frags: cur, width: curW });
      cur = [];
      curW = 0;
    }
  };

  for (const tok of tokens) {
    // Hard-split a fragment that cannot fit on a line on its own.
    if (tok.width > limit) {
      let chunk = '';
      for (const ch of tok.text) {
        const test = chunk + ch;
        if (fragWidth(test, tok.bold) > limit && chunk) {
          const f: Fragment = { text: chunk, bold: tok.bold, width: fragWidth(chunk, tok.bold), spaceBefore: tok.spaceBefore };
          if (cur.length) flush();
          lines.push({ frags: [f], width: f.width });
          chunk = ch;
        } else {
          chunk = test;
        }
      }
      if (chunk) {
        cur = [{ text: chunk, bold: tok.bold, width: fragWidth(chunk, tok.bold), spaceBefore: tok.spaceBefore }];
        curW = cur[0].width;
      }
      continue;
    }
    if (!cur.length) {
      cur.push({ ...tok, spaceBefore: false });
      curW = tok.width;
    } else {
      const add = (tok.spaceBefore ? SPACE : 0) + tok.width;
      if (curW + add <= limit + 0.01) {
        cur.push(tok);
        curW += add;
      } else {
        flush();
        cur.push({ ...tok, spaceBefore: false });
        curW = tok.width;
      }
    }
  }
  flush();
  return lines;
}

/** Wrap plain (single-style) text, used for table cells. */
function wrapPlain(text: string, bold: boolean, maxWidth: number): string[] {
  const clean = winAnsi(text);
  if (!clean) return [''];
  const words = clean.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  let curW = 0;
  for (const w of words) {
    const ww = fragWidth(w, bold);
    if (!cur) {
      cur = w;
      curW = ww;
    } else if (curW + SPACE + ww <= maxWidth + FIT_SLACK + 0.01) {
      cur += ' ' + w;
      curW += SPACE + ww;
    } else {
      lines.push(cur);
      cur = w;
      curW = ww;
    }
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [''];
}

/* ------------------------------------------------------------------ drawing helpers */

interface Fonts {
  regular: PDFFont;
  bold: PDFFont;
  rupeeRegular: PDFRef;
  rupeeBold: PDFRef;
}

/**
 * A one-glyph Type 3 font holding ₹, so amounts read the same in the PDF as in the Word file.
 * The ToUnicode map keeps the sign searchable and copyable.
 */
function embedRupee(pdf: PDFDocument, bold: boolean): PDFRef {
  const ctx = pdf.context;
  const w = bold ? 98 : 66;
  const glyph = ctx.flateStream(
    `${RUPEE_UNITS} 0 0 -20 ${RUPEE_UNITS} 740 d1 ${w} w 0 J 1 j ` +
      '52 683 m 508 683 l S 52 503 m 508 503 l S ' +
      '52 683 m 190 683 l 318 683 378 607 378 503 c 378 395 306 322 182 322 c 74 322 l 366 6 l S',
  );
  const cmap = ctx.flateStream(
    '/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /Rupee def /CMapType 2 def ' +
      '1 begincodespacerange <00> <FF> endcodespacerange 1 beginbfchar <52> <20B9> endbfchar endcmap end end',
  );
  return ctx.register(
    ctx.obj({
      Type: 'Font',
      Subtype: 'Type3',
      FontBBox: [0, -20, RUPEE_UNITS, 740],
      FontMatrix: [0.001, 0, 0, 0.001, 0, 0],
      CharProcs: { rupee: ctx.register(glyph) },
      Encoding: { Type: 'Encoding', Differences: [0x52, 'rupee'] },
      FirstChar: 0x52,
      LastChar: 0x52,
      Widths: [RUPEE_UNITS],
      Resources: {},
      ToUnicode: ctx.register(cmap),
    }),
  );
}

/** Text-showing operators for one run, switching to the ₹ glyph where needed. */
function showRun(text: string, bold: boolean, size: number, fonts: Fonts) {
  return text
    .split(/(₹)/)
    .filter(Boolean)
    .flatMap((part) =>
      part === RUPEE
        ? [setFontAndSize(bold ? 'F4' : 'F3', size), showText(PDFHexString.of('52'))]
        : [setFontAndSize(bold ? 'F2' : 'F1', size), showText((bold ? fonts.bold : fonts.regular).encodeText(part))],
    );
}

/** Draw a single line of text at a baseline position. */
function drawPlain(page: PDFPage, text: string, x: number, y: number, bold: boolean, size: number, fonts: Fonts): void {
  page.pushOperators(beginText(), moveText(x, y), setWordSpacing(0), ...showRun(text, bold, size, fonts), endText());
}

/**
 * Draw a justified line as real text with real space characters: the extra (or reduced)
 * word spacing is applied through the PDF `Tw` operator, so the text layer extracts with
 * normal spaces and search/copy-paste works as expected.
 */
function drawJustifiedLine(
  page: PDFPage,
  line: Line,
  x: number,
  measure: number,
  justify: boolean,
  lineTop: number,
  fonts: Fonts,
): void {
  const frags = line.frags.filter((f) => f.text.length > 0);
  if (!frags.length) return;
  const gaps = frags.filter((f, i) => i > 0 && f.spaceBefore).length;
  const wordsW = frags.reduce((a, f) => a + f.width, 0);
  let gap = SPACE;
  if (justify && gaps > 0) {
    gap = (measure - wordsW) / gaps;
    // Never compress spaces below half their natural width; expand freely when needed.
    if (gap < SPACE * 0.5) gap = SPACE * 0.5;
  }

  // Group consecutive fragments of the same weight into runs, inserting single spaces.
  interface Chunk {
    bold: boolean;
    text: string;
  }
  const chunks: Chunk[] = [];
  frags.forEach((f, i) => {
    const needsSpace = i > 0 && f.spaceBefore;
    const last = chunks[chunks.length - 1];
    if (last && last.bold === f.bold) {
      last.text += (needsSpace ? ' ' : '') + f.text;
    } else {
      chunks.push({ bold: f.bold, text: (needsSpace ? ' ' : '') + f.text });
    }
  });

  const baselineY = PAGE_H - (lineTop + BASELINE);
  const ops = [
    beginText(),
    moveText(x, baselineY),
    setWordSpacing(gap - SPACE), // Tw adds this to every space glyph
  ];
  for (const c of chunks) {
    // F1–F4 are registered on every page's font resources in newPage().
    ops.push(...showRun(c.text, c.bold, FONT_SIZE, fonts));
  }
  ops.push(endText());
  page.pushOperators(...ops);
}

interface Run {
  text: string;
  bold?: boolean;
  size?: number;
  /** Raise the baseline (in points), used for the superscript ordinal in the date line. */
  rise?: number;
}

function runsWidth(runs: Run[]): number {
  return runs.reduce((a, r) => a + arialWidth(winAnsiRaw(r.text), !!r.bold, r.size ?? FONT_SIZE), 0);
}

function drawCenteredRuns(page: PDFPage, runs: Run[], lineTop: number, fonts: Fonts): void {
  const total = runsWidth(runs);
  let cx = (PAGE_W - total) / 2;
  for (const r of runs) {
    const text = winAnsiRaw(r.text); // keep the space that follows the superscript ordinal
    const size = r.size ?? FONT_SIZE;
    const w = arialWidth(text, !!r.bold, size);
    if (text) drawPlain(page, text, cx, PAGE_H - (lineTop + BASELINE - (r.rise ?? 0)), !!r.bold, size, fonts);
    cx += w;
  }
}

/** Split "Date: 8th December 2026" into runs so the ordinal suffix is an 8 pt superscript. */
function dateRuns(date: string): Run[] {
  const m = /^(\d+)(st|nd|rd|th)(.*)$/i.exec((date || '').trim());
  if (!m) return [{ text: `Date: ${date}`, bold: true }];
  return [
    { text: `Date: ${m[1]}`, bold: true },
    { text: m[2], bold: false, size: 8, rise: 3.96 },
    { text: m[3], bold: true },
  ];
}

/* ------------------------------------------------------------------ main renderer */

export async function renderRodPdf(doc: RodDoc): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Record of Discussion - ${winAnsi(doc.header.committee || doc.header.event)}`);
  pdf.setAuthor(winAnsi(doc.header.department || 'Department of Sports'));
  pdf.setSubject(winAnsi(`${doc.header.event} | ${doc.header.committee} | ${doc.header.date}`));
  pdf.setCreator('ROD Studio');
  pdf.setProducer('ROD Studio');
  const fonts: Fonts = {
    regular: await pdf.embedFont(StandardFonts.Helvetica),
    bold: await pdf.embedFont(StandardFonts.HelveticaBold),
    rupeeRegular: embedRupee(pdf, false),
    rupeeBold: embedRupee(pdf, true),
  };

  let page!: PDFPage;
  let y = TOP; // layout top of the next line, measured from the top of the page

  const newPage = () => {
    page = pdf.addPage([PAGE_W, PAGE_H]);
    // Register stable resource names for the low-level justified text operators.
    page.node.setFontDictionary(PDFName.of('F1'), fonts.regular.ref);
    page.node.setFontDictionary(PDFName.of('F2'), fonts.bold.ref);
    page.node.setFontDictionary(PDFName.of('F3'), fonts.rupeeRegular);
    page.node.setFontDictionary(PDFName.of('F4'), fonts.rupeeBold);
    y = TOP;
  };
  const ensure = (h: number) => {
    if (y + h > BOTTOM_EDGE + 0.01) newPage();
  };
  const centeredBold = (text: string, lineTop: number) => drawCenteredRuns(page, [{ text, bold: true }], lineTop, fonts);

  newPage();

  // ---------------- Header block: six centred bold lines + one blank line ----------------
  const h = doc.header;
  drawCenteredRuns(page, [{ text: h.department, bold: true }], y, fonts);
  y += HEADER_LINE;
  drawCenteredRuns(page, [{ text: h.ministry, bold: true }], y, fonts);
  y += HEADER_LINE;
  drawCenteredRuns(page, [{ text: h.event, bold: true }], y, fonts);
  y += HEADER_LINE;
  drawCenteredRuns(page, [{ text: h.committee, bold: true }], y, fonts);
  y += HEADER_LINE;
  drawCenteredRuns(page, dateRuns(h.date), y, fonts);
  y += HEADER_LINE;
  drawCenteredRuns(page, [{ text: `Mode: ${h.mode}`, bold: true }], y, fonts);
  y += HEADER_LINE * 2; // one blank header line before paragraph 1

  // ---------------- Numbered body paragraphs ----------------
  let paraNo = 0;
  doc.paragraphs.forEach((p) => {
    const lines = wrapFragments(tokenize(p.text || ''), TEXT_W);
    const hasText = lines.some((l) => l.frags.length > 0);
    if (hasText) {
      paraNo += 1;
      lines.forEach((line, li) => {
        ensure(BODY_LINE);
        if (li === 0) {
          page.drawText(String(paraNo), {
            x: NUM_X,
            y: PAGE_H - (y + BASELINE),
            size: FONT_SIZE,
            font: fonts.bold,
            color: BLACK,
          });
        }
        drawJustifiedLine(page, line, TEXT_X, TEXT_W, li < lines.length - 1, y, fonts);
        y += BODY_LINE;
      });
    }
    // Roman-numeral sub-items
    if (p.subItems && p.subItems.length) {
      p.subItems.forEach((s, si) => {
        const subLines = wrapFragments(tokenize(s || ''), SUB_TEXT_W);
        if (!subLines.some((l) => l.frags.length)) return;
        const numText = `${romanLower(si + 1)}.`;
        subLines.forEach((line, li) => {
          ensure(BODY_LINE);
          if (li === 0) {
            const nw = arialWidth(numText, false, FONT_SIZE);
            page.drawText(numText, {
              x: SUB_NUM_RIGHT - nw,
              y: PAGE_H - (y + BASELINE),
              size: FONT_SIZE,
              font: fonts.regular,
              color: BLACK,
            });
          }
          drawJustifiedLine(page, line, SUB_TEXT_X, SUB_TEXT_W, li < subLines.length - 1, y, fonts);
          y += BODY_LINE;
        });
      });
    }
    // One blank body line after each paragraph / sub-item block.
    y += BODY_LINE;
  });

  // ---------------- Divider, heading and participants table ----------------
  if (doc.paragraphs.length || doc.participants.length) {
    // The divider sits 8 pt below the normal line advance of the last paragraph (no blank line).
    // Keep the divider, heading and at least the table header together on one page.
    if (y - BODY_LINE + 8 + BODY_LINE + 6.9 + BODY_LINE + 3.93 + MIN_ROW > BOTTOM_EDGE + 0.01) {
      newPage();
    } else {
      y -= BODY_LINE;
    }
    y += 8.0;
    centeredBold('*********', y);
    y += BODY_LINE + 6.9;
    centeredBold('List of Participants', y);
    y += BODY_LINE + 3.93;

    if (doc.participants.length) {
      const border = (x0: number, y0: number, x1: number, y1: number) => {
        page.drawRectangle({
          x: x0,
          y: PAGE_H - y1,
          width: Math.max(0.1, x1 - x0),
          height: Math.max(0.1, y1 - y0),
          color: BLACK,
        });
      };

      const drawRow = (cellsText: string[], boldRow: boolean): void => {
        const wrapped = cellsText.map((t, ci) => wrapPlain(t, boldRow, COL_W[ci] - CELL_PAD * 2));
        const nLines = Math.max(1, ...wrapped.map((w) => w.length));
        const rowH = Math.max(MIN_ROW, nLines * CELL_LINE + ROW_EXTRA);
        const top = y;

        wrapped.forEach((linesArr, ci) => {
          // Each cell is centred vertically in its row, as in the exemplar.
          const firstLineTop = top + (rowH - linesArr.length * CELL_LINE) / 2;
          linesArr.forEach((line, li) => {
            if (!line) return;
            const lw = arialWidth(line, boldRow, FONT_SIZE);
            // The header row is centred in every column; body rows centre S. No. only.
            const x = ci === 0 || boldRow ? COL_X[ci] + (COL_W[ci] - lw) / 2 : COL_X[ci] + CELL_PAD;
            drawPlain(page, line, x, PAGE_H - (firstLineTop + li * CELL_LINE + CELL_BASE), boldRow, FONT_SIZE, fonts);
          });
        });

        // Grid borders: top and bottom rules, then all four verticals.
        border(COL_X[0] - BORDER / 2, top - BORDER / 2, COL_X[3] + BORDER / 2, top + BORDER / 2);
        border(COL_X[0] - BORDER / 2, top + rowH - BORDER / 2, COL_X[3] + BORDER / 2, top + rowH + BORDER / 2);
        for (let ci = 0; ci <= 3; ci++) {
          border(COL_X[ci] - BORDER / 2, top - BORDER / 2, COL_X[ci] + BORDER / 2, top + rowH + BORDER / 2);
        }
        y = top + rowH;
      };

      const headerCells = ['S. No.', 'Name', 'Designation /Organisation'];
      drawRow(headerCells, true);
      doc.participants.forEach((p, i) => {
        const cellsText = [String(p.sno ?? i + 1), p.name || '', p.designation || ''];
        // Measure the row height first so a row is never split across pages.
        const wrapped = cellsText.map((t, ci) => wrapPlain(t, false, COL_W[ci] - CELL_PAD * 2));
        const nLines = Math.max(1, ...wrapped.map((w) => w.length));
        const rowH = Math.max(MIN_ROW, nLines * CELL_LINE + ROW_EXTRA);
        if (y + rowH > BOTTOM_EDGE + 0.01) {
          newPage();
          drawRow(headerCells, true); // repeat the header on the continuation page
        }
        drawRow(cellsText, false);
      });
      // close the bottom border (drawRow already draws the bottom line of the last row)
    }
  }

  return await pdf.save();
}
