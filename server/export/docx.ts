import {
  AlignmentType,
  BorderStyle,
  Document,
  HeightRule,
  LineRuleType,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  Tab,
  TabStopType,
  TextRun,
  VerticalAlign,
  WidthType,
} from 'docx';
import type { RodDoc } from '../../shared/types';
import { romanLower, splitBold, stripBold } from '../../shared/format';

/* Geometry measured from the exemplar RoD (Letter, 612 × 792 pt; 1 pt = 20 twips). */
const PAGE_W = 12240;
const PAGE_H = 15840;
const MARGIN = { top: 1000, right: 1228, bottom: 1200, left: 1296 }; // 50 / 61.4 / 60 / 64.8 pt
const HEADER_LINE = 317; // 15.85 pt exact leading (header block)
const BODY_LINE = 298; // 14.9 pt exact leading (body, table cells use 318)
const PARA_AFTER = 298; // one blank body line between paragraphs
const HANGING = 342; // 17.1 pt hanging indent for numbered paragraphs
const SUB_LEFT = 720; // 36 pt left indent for roman sub-items
const SUB_HANGING = 300; // 15 pt hanging indent for numerals

const COL_W = [988, 3240, 4912]; // 0.69 / 2.25 / 3.41 in
const TABLE_W = COL_W.reduce((a, b) => a + b, 0); // 9140 twips = 6.35 in
const TABLE_INDENT = 254; // 12.7 pt from left margin

function runs(text: string, opts: { bold?: boolean } = {}): TextRun[] {
  const segs = splitBold(text);
  return segs.map((s) => new TextRun({ text: s.text, bold: opts.bold || s.bold, font: 'Arial', size: 24 }));
}

function headerLine(text: string): Paragraph {
  return new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { line: HEADER_LINE, lineRule: LineRuleType.EXACT, before: 0, after: 0 },
    children: [new TextRun({ text, bold: true, font: 'Arial', size: 24 })],
  });
}

/** "Date: 8th December 2026" with the ordinal suffix as an 8 pt superscript, as in the exemplar. */
function dateHeaderLine(date: string): Paragraph {
  const m = /^(\d+)(st|nd|rd|th)(.*)$/i.exec((date || '').trim());
  const children = m
    ? [
        new TextRun({ text: `Date: ${m[1]}`, bold: true, font: 'Arial', size: 24 }),
        new TextRun({ text: m[2], font: 'Arial', size: 16, superScript: true }),
        new TextRun({ text: m[3], bold: true, font: 'Arial', size: 24 }),
      ]
    : [new TextRun({ text: `Date: ${date}`, bold: true, font: 'Arial', size: 24 })];
  return new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { line: HEADER_LINE, lineRule: LineRuleType.EXACT, before: 0, after: 0 },
    children,
  });
}

function bodyParagraph(num: number, text: string, after: number): Paragraph {
  return new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    spacing: { line: BODY_LINE, lineRule: LineRuleType.EXACT, before: 0, after },
    indent: { left: HANGING, hanging: HANGING },
    tabStops: [{ type: TabStopType.LEFT, position: HANGING }],
    children: [
      new TextRun({ text: String(num), bold: true, font: 'Arial', size: 24 }),
      new TextRun({ children: [new Tab()], font: 'Arial', size: 24 }),
      ...runs(text),
    ],
  });
}

function subItemParagraph(num: number, text: string, after: number): Paragraph {
  return new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    spacing: { line: BODY_LINE, lineRule: LineRuleType.EXACT, before: 0, after },
    indent: { left: SUB_LEFT, hanging: SUB_HANGING },
    tabStops: [{ type: TabStopType.LEFT, position: SUB_LEFT }],
    children: [
      new TextRun({ text: `${romanLower(num)}.`, font: 'Arial', size: 24 }),
      new TextRun({ children: [new Tab()], font: 'Arial', size: 24 }),
      ...runs(text),
    ],
  });
}

function cellParagraph(text: string, align: (typeof AlignmentType)[keyof typeof AlignmentType], bold = false): Paragraph {
  return new Paragraph({
    alignment: align,
    spacing: { line: 318, lineRule: LineRuleType.EXACT, before: 0, after: 0 },
    children: [new TextRun({ text, bold, font: 'Arial', size: 24 })],
  });
}

function cell(
  text: string,
  colIndex: number,
  opts: { bold?: boolean; align: (typeof AlignmentType)[keyof typeof AlignmentType] },
): TableCell {
  return new TableCell({
    width: { size: COL_W[colIndex], type: WidthType.DXA },
    verticalAlign: VerticalAlign.CENTER,
    margins: { top: 20, bottom: 40, left: 108, right: 108 },
    children: [cellParagraph(text, opts.align, opts.bold)],
  });
}

function buildTable(doc: RodDoc): Table {
  const border = { style: BorderStyle.SINGLE, size: 4, color: '000000' };
  const borders = { top: border, bottom: border, left: border, right: border, insideHorizontal: border, insideVertical: border };
  const rows: TableRow[] = [];
  rows.push(
    new TableRow({
      tableHeader: true,
      cantSplit: true,
      height: { value: 448, rule: HeightRule.ATLEAST },
      children: [
        cell('S. No.', 0, { bold: true, align: AlignmentType.CENTER }),
        cell('Name', 1, { bold: true, align: AlignmentType.CENTER }),
        cell('Designation /Organisation', 2, { bold: true, align: AlignmentType.CENTER }),
      ],
    }),
  );
  doc.participants.forEach((p, i) => {
    rows.push(
      new TableRow({
        cantSplit: true,
        height: { value: 448, rule: HeightRule.ATLEAST },
        children: [
          cell(String(p.sno ?? i + 1), 0, { align: AlignmentType.CENTER }),
          cell(p.name || '', 1, { align: AlignmentType.LEFT }),
          cell(p.designation || '', 2, { align: AlignmentType.LEFT }),
        ],
      }),
    );
  });
  return new Table({
    width: { size: TABLE_W, type: WidthType.DXA },
    columnWidths: COL_W,
    indent: { size: TABLE_INDENT, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    borders,
    rows,
  });
}

export function buildRodDocx(doc: RodDoc): Document {
  const h = doc.header;
  const children: (Paragraph | Table)[] = [];

  // ---- Six-line header block + one blank line ----
  children.push(headerLine(h.department));
  children.push(headerLine(h.ministry));
  children.push(headerLine(h.event));
  children.push(headerLine(h.committee));
  children.push(dateHeaderLine(h.date));
  children.push(headerLine(`Mode: ${h.mode}`));
  children.push(
    new Paragraph({
      spacing: { line: HEADER_LINE, lineRule: LineRuleType.EXACT, before: 0, after: 0 },
      children: [new TextRun({ text: '', font: 'Arial', size: 24 })],
    }),
  );

  // ---- Numbered body paragraphs ----
  doc.paragraphs.forEach((p, i) => {
    const hasSubs = !!(p.subItems && p.subItems.length);
    children.push(bodyParagraph(i + 1, p.text, hasSubs ? 0 : PARA_AFTER));
    if (hasSubs) {
      p.subItems!.forEach((s, j) => {
        const isLast = j === p.subItems!.length - 1;
        children.push(subItemParagraph(j + 1, s, isLast ? PARA_AFTER : 0));
      });
    }
  });

  // ---- Divider, heading and participants table ----
  if (doc.participants.length || doc.paragraphs.length) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { line: BODY_LINE, lineRule: LineRuleType.EXACT, before: 100, after: 140 },
        children: [new TextRun({ text: '*********', bold: true, font: 'Arial', size: 24 })],
      }),
    );
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { line: BODY_LINE, lineRule: LineRuleType.EXACT, before: 0, after: 140 },
        children: [new TextRun({ text: 'List of Participants', bold: true, font: 'Arial', size: 24 })],
      }),
    );
    if (doc.participants.length) {
      children.push(buildTable(doc));
      children.push(
        new Paragraph({
          spacing: { line: BODY_LINE, lineRule: LineRuleType.EXACT, before: 0, after: 0 },
          children: [new TextRun({ text: '', font: 'Arial', size: 24 })],
        }),
      );
    }
  }

  return new Document({
    creator: 'ROD Studio',
    title: `Record of Discussion — ${h.committee || h.event}`,
    description: `${h.event} · ${h.committee} · ${h.date}`,
    styles: {
      default: {
        document: {
          run: { font: 'Arial', size: 24, color: '000000' },
          paragraph: {
            spacing: { line: BODY_LINE, lineRule: LineRuleType.EXACT, before: 0, after: 0 },
          },
        },
      },
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: PAGE_W, height: PAGE_H },
            margin: MARGIN,
          },
        },
        children,
      },
    ],
  });
}

export async function renderRodDocx(doc: RodDoc): Promise<Uint8Array> {
  const d = buildRodDocx(doc);
  const buf = await Packer.toBuffer(d);
  return new Uint8Array(buf);
}

/** Suggested download filename, e.g. "RoD - India Sports Expo 2027 - 8th December 2026.docx" */
export function rodFileName(doc: RodDoc, ext: string): string {
  const clean = (s: string) => s.replace(/[\\/:*?"<>|]+/g, '').replace(/\s+/g, ' ').trim();
  const parts = ['RoD', doc.header.event, doc.header.committee.replace(/\s*Meeting$/i, ''), doc.header.date].map(clean).filter(Boolean);
  return `${parts.join(' - ')}.${ext}`;
}
