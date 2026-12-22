import type {
  AIStatus,
  AISettings,
  MeetingDetails,
  Participant,
  RodDoc,
  RodHeader,
  RodParagraph,
  SourceItem,
} from '../../shared/types';
import { PROVIDER_META } from '../../shared/types';
import {
  formatBodyDate,
  formatHeaderDate,
  headerFromDetails,
  normalizeRod,
  uid,
} from '../../shared/format';
import { buildSystemPrompt } from '../../shared/styleGuide';
import { callModel, effectiveModel, providerReady } from './providers';

/* ------------------------------------------------------------------ JSON helpers */

/** Parse JSON out of a model response, tolerating code fences and surrounding prose. */
export function parseJsonLoose(text: string): any {
  let s = (text || '').trim();
  // Some reasoning models emit <think>…</think> or fenced blocks.
  s = s.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  s = s.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  try {
    return JSON.parse(s);
  } catch {
    /* fall through */
  }
  const first = s.indexOf('{');
  const last = s.lastIndexOf('}');
  if (first >= 0 && last > first) {
    const slice = s.slice(first, last + 1);
    try {
      return JSON.parse(slice);
    } catch {
      /* try repairs */
    }
    const repaired = slice
      .replace(/,\s*([}\]])/g, '$1')
      .replace(/[\u201C\u201D]/g, '"');
    try {
      return JSON.parse(repaired);
    } catch {
      /* fall through */
    }
  }
  throw new Error('The model response was not valid JSON. Try again, or switch to a stronger model in Settings.');
}

/* ------------------------------------------------------------------ prompts */

function describeSource(s: SourceItem): string {
  const bits: string[] = [s.kind.toUpperCase()];
  if (s.pages) bits.push(`${s.pages} pages`);
  if (s.slides) bits.push(`${s.slides} slides`);
  bits.push(`${s.text.trim().length.toLocaleString('en-IN')} chars`);
  return bits.join(' · ');
}

export interface SourceBudget {
  /** Total characters of source text sent to the model. */
  total: number;
  /** Maximum characters taken from any single source. */
  perSource: number;
}

const DEFAULT_BUDGET: SourceBudget = { total: 70000, perSource: 18000 };
/** Groq's free tier allows ~8K tokens per minute, so trim sources and skip the long exemplar there. */
const GROQ_BUDGET: SourceBudget = { total: 12000, perSource: 6000 };
const GROQ_MAX_TOKENS = 3200;

function clipSources(sources: SourceItem[], budget: SourceBudget = DEFAULT_BUDGET): { name: string; meta: string; text: string }[] {
  let remaining = budget.total;
  return sources.map((s) => {
    const max = Math.min(budget.perSource, Math.max(0, remaining));
    const full = s.text.trim();
    const out = full.length > max ? `${full.slice(0, max)}\n[... truncated ...]` : full;
    remaining -= Math.min(full.length, max);
    return { name: s.name, meta: describeSource(s), text: out };
  });
}

export function buildUserPrompt(
  details: MeetingDetails,
  sources: SourceItem[],
  instructions?: string,
  budget: SourceBudget = DEFAULT_BUDGET,
): string {
  const h = headerFromDetails(details);
  const lines: string[] = [];
  lines.push('MEETING DETAILS');
  lines.push(`- Department: ${h.department}`);
  lines.push(`- Ministry: ${h.ministry}`);
  lines.push(`- Event / Programme: ${h.event}`);
  lines.push(`- Committee / Meeting: ${h.committee}`);
  lines.push(`- Date: ${h.date} in the header; ${formatBodyDate(details.dateISO) || h.date} in the body`);
  lines.push(`- Mode: ${h.mode}`);
  if (details.venue?.trim()) lines.push(`- Venue: ${details.venue.trim()} (use in the opening paragraph if appropriate; never as a header line)`);
  if (details.chairName?.trim()) {
    lines.push(
      `- Chairperson: ${details.chairName.trim()}${details.chairDesignation?.trim() ? `, ${details.chairDesignation.trim()}` : ''}`,
    );
  } else {
    lines.push('- Chairperson: not supplied — derive from the sources if named; otherwise refer to "the Chairperson".');
  }
  const extra = [details.extraInstructions?.trim(), instructions?.trim()].filter(Boolean).join('\n');
  if (extra) {
    lines.push('', 'ADDITIONAL INSTRUCTIONS', extra);
  }
  lines.push('', `SOURCE MATERIAL (${sources.length} source${sources.length === 1 ? '' : 's'})`);
  clipSources(sources, budget).forEach((s, i) => {
    lines.push('', `--- SOURCE ${i + 1}: ${s.name} (${s.meta}) ---`, s.text);
  });
  lines.push(
    '',
    'Draft the complete Record of Discussion now. Echo the header fields above exactly. Use agenda order, one paragraph per theme, **bold** key-topic phrases only, roman sub-items only for concluding directions, and finish with the vote of thanks and the participants list. Respond with the JSON object only.',
  );
  return lines.join('\n');
}

function overlayHeader(current: RodHeader, preferred: RodHeader): RodHeader {
  return {
    department: preferred.department.trim() || current.department,
    ministry: preferred.ministry.trim() || current.ministry,
    event: preferred.event.trim() || current.event,
    committee: preferred.committee.trim() || current.committee,
    date: preferred.date.trim() || current.date,
    mode: preferred.mode.trim() || current.mode,
  };
}

function finalizeRod(
  raw: any,
  details: MeetingDetails,
  generatedBy: string,
  model: string | undefined,
  sources: SourceItem[],
): RodDoc {
  const preferred = headerFromDetails(details);
  const doc = normalizeRod(raw, preferred);
  const header = overlayHeader(doc.header, preferred);
  return {
    header,
    paragraphs: doc.paragraphs,
    participants: doc.participants,
    meta: {
      generatedBy,
      model,
      sources: sources.map((s) => s.name),
      createdAt: new Date().toISOString(),
    },
  };
}

/* ------------------------------------------------------------------ generation */

export interface GenerateOptions {
  details: MeetingDetails;
  sources: SourceItem[];
  instructions?: string;
  settings: AISettings;
  aiStatus: AIStatus | null;
  forceOffline?: boolean;
  onProgress?: (message: string) => void;
}

export interface GenerateResult {
  doc: RodDoc;
  generatedBy: 'ai' | 'offline';
  model?: string;
}

export async function generateRod(opts: GenerateOptions): Promise<GenerateResult> {
  const usable = opts.sources.filter((s) => s.text.trim().length > 0);
  if (!usable.length) {
    throw new Error(
      'No source text is available yet. Upload documents, transcribe handwritten notes or scanned pages, or paste notes in Step 2.',
    );
  }
  const ready = providerReady(opts.settings, opts.aiStatus);

  if (opts.forceOffline || !ready.ok) {
    opts.onProgress?.('Composing a draft from the sources without AI…');
    const doc = composeOfflineRod(opts.details, usable);
    return { doc, generatedBy: 'offline' };
  }

  const providerLabel = PROVIDER_META[opts.settings.provider].label;
  const model = effectiveModel(opts.settings, opts.aiStatus, false);
  const isGroq = opts.settings.provider === 'groq';
  opts.onProgress?.(`Sending ${usable.length} source${usable.length === 1 ? '' : 's'} to ${providerLabel} (${model})…`);
  const res = await callModel(opts.settings, opts.aiStatus, {
    system: buildSystemPrompt(!isGroq),
    user: buildUserPrompt(opts.details, usable, opts.instructions, isGroq ? GROQ_BUDGET : DEFAULT_BUDGET),
    json: true,
    temperature: 0.2,
    maxTokens: isGroq ? GROQ_MAX_TOKENS : 12288,
  });
  opts.onProgress?.('Structuring the draft into the RoD format…');
  const parsed = parseJsonLoose(res.text);
  const doc = finalizeRod(parsed, opts.details, 'ai', res.model || model, usable);
  if (!doc.paragraphs.length) {
    throw new Error('The model returned an empty RoD. Try again, or use “Compose offline”.');
  }
  return { doc, generatedBy: 'ai', model: res.model || model };
}

/* ------------------------------------------------------------------ refinement */

export interface RefineOptions {
  doc: RodDoc;
  instruction: string;
  settings: AISettings;
  aiStatus: AIStatus | null;
  onProgress?: (message: string) => void;
}

const REFINE_SYSTEM = `You are a senior secretariat officer in the Department of Sports, Ministry of Youth Affairs and Sports, Government of India. You are revising an existing Record of Discussion (RoD) so that it conforms exactly to the Department's house style: formal Indian administrative English, third person, past tense, British/Indian spelling (organised, emphasised, programme, utilisation, colour, Hon’ble, chairpersonship), one theme per paragraph, **double asterisks** around a short key-topic phrase (2–6 words) at first mention in substantive paragraphs only — never in the opening paragraph, the vote-of-thanks paragraph or the lead-in to the directions — and no other markdown.

Apply the REQUESTED REVISION to the ROD JSON supplied by the user. Preserve every fact, figure, name, date, venue and paragraph order unless the instruction explicitly asks to change them. Never invent facts or decisions. Keep the same JSON shape: { "header": {...}, "paragraphs": [ { "text": "...", "subItems": ["..."] (optional, only for concluding directions) } ], "participants": [ { "name": "...", "designation": "..." } ] }. Return ONLY the JSON object — no commentary, no code fences.`;

export async function refineRod(opts: RefineOptions): Promise<{ doc: RodDoc; model: string }> {
  const ready = providerReady(opts.settings, opts.aiStatus);
  if (!ready.ok) throw new Error(ready.reason || 'Configure an AI provider in Settings to refine with AI.');
  const instruction = opts.instruction.trim();
  if (!instruction) throw new Error('Describe the revision you want.');
  const model = effectiveModel(opts.settings, opts.aiStatus, false);
  const current = {
    header: opts.doc.header,
    paragraphs: opts.doc.paragraphs.map((p) => (p.subItems?.length ? { text: p.text, subItems: p.subItems } : { text: p.text })),
    participants: opts.doc.participants.map((p) => ({ name: p.name, designation: p.designation })),
  };
  opts.onProgress?.(`Asking ${PROVIDER_META[opts.settings.provider].label} to revise the RoD…`);
  const res = await callModel(opts.settings, opts.aiStatus, {
    system: REFINE_SYSTEM,
    user: `REQUESTED REVISION:\n${instruction}\n\nCURRENT ROD JSON:\n${JSON.stringify(current, null, 1)}\n\nReturn the complete revised RoD JSON object only.`,
    json: true,
    temperature: 0.2,
    maxTokens: opts.settings.provider === 'groq' ? GROQ_MAX_TOKENS : 12288,
  });
  const parsed = parseJsonLoose(res.text);
  const normalized = normalizeRod(parsed, opts.doc.header);
  const doc: RodDoc = {
    header: overlayHeader(normalized.header, opts.doc.header),
    paragraphs: normalized.paragraphs,
    participants: normalized.participants,
    meta: {
      ...opts.doc.meta,
      generatedBy: opts.doc.meta?.generatedBy === 'offline' ? 'offline+ai' : opts.doc.meta?.generatedBy || 'ai',
      model: res.model || model,
    },
  };
  if (!doc.paragraphs.length) throw new Error('The model returned an empty RoD. Try again.');
  return { doc, model: res.model || model };
}

/* ------------------------------------------------------------------ offline composer */

const BULLET_RE = /^\s*(?:[-–—•▪◦●→*]+|\(?\d{1,2}[.)]|[a-z][.)])\s+/i;
const ROMAN_LINE_RE = /^(x{0,3}(?:ix|iv|v?i{1,3}))[.)]\s+(.+)$/i;
const SKIP_LINE_RE =
  /^(?:agenda|notes?|minutes?|highlights?|summary|key points?|attendees?|participants?|present|venue|date|time|mode|subject|item|source|sources|page)\b[\s:–—-]*$/i;

function cleanInline(s: string): string {
  return s
    .replace(/\*\*/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .trim();
}

function splitSentences(text: string): string[] {
  const out: string[] = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '.' || ch === '!' || ch === '?') {
      let j = i + 1;
      while (j < text.length && /["')\]]/.test(text[j])) j++;
      if (j >= text.length || /\s/.test(text[j])) {
        const prevWord = /([A-Za-z.]+)$/.exec(text.slice(start, i))?.[1] || '';
        const isAbbrev =
          prevWord.length <= 1 || /^(shri|smt|dr|mr|ms|mrs|prof|no|vs|etc|i\.e|e\.g|rs)$/i.test(prevWord);
        if (!isAbbrev || ch !== '.') {
          out.push(text.slice(start, j).trim());
          start = j;
          i = j - 1;
        }
      }
    }
  }
  if (start < text.length) out.push(text.slice(start).trim());
  return out.filter(Boolean);
}

function formalizeSentence(sentence: string): string {
  let s = cleanInline(sentence);
  if (!s) return '';
  s = s.replace(/^[#>*\-\s]+/, '').trim();
  if (!s) return '';
  s = s[0].toUpperCase() + s.slice(1);
  if (/[,;:]$/.test(s)) s = s.slice(0, -1) + '.';
  if (!/[.!?]$/.test(s)) s += '.';
  return s;
}

/** Try to read an existing RoD (house format or plain text) out of a source. */
export function parseExistingRod(text: string): RodDoc | null {
  const src = (text || '').replace(/\r\n/g, '\n');
  if (!/\*{5,}/.test(src) && !/List of Participants/i.test(src)) return null;
  const lines = src.split('\n');
  const headerLines: string[] = [];
  const paragraphs: RodParagraph[] = [];
  const participants: Participant[] = [];
  let section: 'header' | 'body' | 'table' = 'header';
  let cur: RodParagraph | null = null;
  let expectingSubs = false;

  for (const raw of lines) {
    const line = raw.replace(/\s+$/, '').trim();
    if (!line) continue;
    if (/^\*{5,}$/.test(line) || /^List of Participants\b/i.test(line)) {
      section = 'table';
      cur = null;
      continue;
    }
    if (section === 'header') {
      headerLines.push(line);
      if (headerLines.length >= 6) section = 'body';
      continue;
    }
    if (section === 'body') {
      const sub = ROMAN_LINE_RE.exec(line);
      const num = /^(\d{1,2})[.)]?\s+(.+)$/.exec(line);
      if (sub && cur && expectingSubs && !num) {
        (cur.subItems ||= []).push(cleanInline(sub[2]));
        continue;
      }
      if (num) {
        cur = { id: uid('p'), text: cleanInline(num[2]) };
        paragraphs.push(cur);
        expectingSubs = /:\s*$/.test(cur.text);
        continue;
      }
      if (cur) {
        cur.text = cleanInline(`${cur.text} ${line}`);
        expectingSubs = /:\s*$/.test(cur.text);
      }
      continue;
    }
    // participants table
    const parts = line
      .split(/\s*\|\s*|\t+|\s{3,}/)
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length >= 3 && /^\d+$/.test(parts[0])) {
      participants.push({ sno: participants.length + 1, name: parts[1], designation: parts.slice(2).join(', ') });
    } else if (parts.length === 2 && /^\d+$/.test(parts[0])) {
      participants.push({ sno: participants.length + 1, name: parts[1], designation: '' });
    }
  }
  if (paragraphs.length < 2) return null;

  const header: RodHeader = {
    department: headerLines[0] || '',
    ministry: headerLines[1] || '',
    event: headerLines[2] || '',
    committee: headerLines[3] || '',
    date: (headerLines[4] || '').replace(/^date:\s*/i, ''),
    mode: (headerLines[5] || '').replace(/^mode:\s*/i, ''),
  };
  return { header, paragraphs, participants };
}

function modeOpening(mode: string): string {
  const m = (mode || '').toLowerCase();
  if (m.includes('virtual') || m.includes('video') || m.includes('vc') || m.includes('online')) return 'A virtual meeting';
  if (m.includes('hybrid')) return 'A hybrid meeting';
  if (m.includes('in-person') || m.includes('physical') || m.includes('offline')) return 'An in-person meeting';
  return 'A meeting';
}

const NAME_PREFIX = '(?:Shri|Smt\\.?|Ms\\.?|Dr\\.?|Mr\\.?|Prof\\.?)';

function extractParticipants(sources: SourceItem[], details: MeetingDetails): Participant[] {
  const found: Participant[] = [];
  const seen = new Set<string>();
  const re = new RegExp(
    `^${NAME_PREFIX}\\s+([A-Z][\\w.'’\\-]+(?:\\s+[A-Z][\\w.'’\\-]*){0,4})\\s*(?:,|\\s[–—-]\\s|\\t|\\s{2,}|\\|)\\s*(.{2,140})$`,
  );
  const add = (name: string, designation: string) => {
    const n = cleanInline(name);
    const key = n.toLowerCase();
    if (!n || seen.has(key)) return;
    seen.add(key);
    found.push({ sno: found.length + 1, name: n, designation: cleanInline(designation) });
  };
  for (const s of sources) {
    for (const rawLine of s.text.replace(/\r\n/g, '\n').split('\n')) {
      const line = rawLine.replace(/^\s*(?:[-•*]+|\d{1,2}[.)])\s*/, '').trim();
      const m = re.exec(line);
      if (m) add(m[1], m[2].replace(/[.;]$/, ''));
      if (found.length >= 40) break;
    }
  }
  const chair = details.chairName?.trim();
  if (chair) {
    const existing = found.find((p) => p.name.toLowerCase() === chair.toLowerCase());
    const suffix = details.chairDesignation?.trim() || '';
    if (existing) {
      if (!/chairperson/i.test(existing.designation)) {
        existing.designation = existing.designation ? `${existing.designation} (Chairperson)` : `${suffix} (Chairperson)`.trim();
      }
    } else {
      add(chair, suffix ? `${suffix} (Chairperson)` : 'Chairperson');
    }
  }
  return found.map((p, i) => ({ ...p, sno: i + 1 }));
}

/**
 * Deterministic, no-AI fallback: reformat an existing RoD found in the sources, or turn
 * notes/transcripts into a plain draft that the user can then edit.
 */
export function composeOfflineRod(details: MeetingDetails, sources: SourceItem[]): RodDoc {
  const header = headerFromDetails(details);
  const usable = sources.filter((s) => s.text.trim().length > 0);

  // 1) Prefer an existing RoD in the sources — reformat it and keep its content intact.
  for (const s of usable) {
    const existing = parseExistingRod(s.text);
    if (existing && existing.paragraphs.length >= 2) {
      return {
        header: overlayHeader(existing.header, header),
        paragraphs: existing.paragraphs,
        participants: existing.participants.length ? existing.participants : extractParticipants(usable, details),
        meta: {
          generatedBy: 'offline',
          sources: usable.map((x) => x.name),
          createdAt: new Date().toISOString(),
          notes: 'Reformatted from an existing RoD found in the sources. Configure an AI provider to redraft content.',
        },
      };
    }
  }

  // 2) Otherwise compose a plain draft from notes/transcripts.
  const chair = details.chairName?.trim()
    ? `${details.chairName.trim()}${details.chairDesignation?.trim() ? `, ${details.chairDesignation.trim()}` : ''}`
    : '';
  const committee = details.committee.trim() || 'Committee';
  const event = details.event.trim() || 'the event';
  const dateBody = formatBodyDate(details.dateISO) || 'the scheduled date';
  const venue = details.venue?.trim() ? ` at ${details.venue.trim()}` : '';
  const opening = `${modeOpening(details.mode)} of the ${committee} for ${event} was held on ${dateBody}${venue} under the chairpersonship of ${chair || 'the Chairperson'}. The meeting was convened to consider the matters placed before the Committee.`;

  const paragraphs: RodParagraph[] = [{ id: uid('p'), text: opening }];
  const sentences: string[] = [];
  const seen = new Set<string>();
  for (const s of usable) {
    for (const rawLine of s.text.replace(/\r\n/g, '\n').split('\n')) {
      const line = rawLine.trim();
      if (!line || line.length < 4) continue;
      if (/^\*{5,}$/.test(line) || /^List of Participants\b/i.test(line)) continue;
      if (/^(page\s+)?\d{1,3}(\s*\/\s*\d{1,3})?$/i.test(line)) continue;
      if (SKIP_LINE_RE.test(line)) continue;
      const cleaned = line.replace(BULLET_RE, '').replace(/^#+\s*/, '').trim();
      if (!cleaned || (cleaned.length < 90 && /:\s*$/.test(cleaned))) continue;
      for (const sent of splitSentences(cleaned)) {
        const formal = formalizeSentence(sent);
        if (formal.length < 12) continue;
        const key = formal.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        sentences.push(formal);
      }
    }
  }

  let bucket: string[] = [];
  let bucketLen = 0;
  const flush = () => {
    if (!bucket.length) return;
    paragraphs.push({ id: uid('p'), text: bucket.join(' ') });
    bucket = [];
    bucketLen = 0;
  };
  for (const sent of sentences) {
    if (paragraphs.length >= 12) break;
    if (bucket.length >= 2 && bucketLen + sent.length > 560) flush();
    bucket.push(sent);
    bucketLen += sent.length + 1;
  }
  flush();

  const lastText = (paragraphs[paragraphs.length - 1]?.text || '').toLowerCase();
  if (paragraphs.length === 1) {
    paragraphs.push({
      id: uid('p'),
      text: 'No narrative text could be read from the sources. Please add the notes, minutes or documents in Step 2, or configure an AI provider to draft the RoD.',
    });
  } else if (!lastText.includes('vote of thanks')) {
    paragraphs.push({
      id: uid('p'),
      text: 'The meeting concluded with a vote of thanks by the Chairperson.',
    });
  }

  return {
    header,
    paragraphs,
    participants: extractParticipants(usable, details),
    meta: {
      generatedBy: 'offline',
      sources: usable.map((x) => x.name),
      createdAt: new Date().toISOString(),
      notes: 'Plain draft composed without AI. Review, tighten wording and add **bold** key-topic phrases before export.',
    },
  };
}

/** Short, quiet label of the active AI configuration (for the top bar). */
export function activeAiLabel(settings: AISettings, aiStatus: AIStatus | null): { label: string; tone: 'ok' | 'warn' | 'off' } {
  const ready = providerReady(settings, aiStatus);
  const short = PROVIDER_META[settings.provider].shortLabel;
  if (ready.ok) return { label: short, tone: 'ok' };
  if (settings.provider === 'workers-ai') return { label: 'Offline composer', tone: 'off' };
  return { label: `${short} — key needed`, tone: 'warn' };
}

/** Default date header helper used by sample + reset flows. */
export function headerDateFor(iso: string): string {
  return formatHeaderDate(iso);
}
