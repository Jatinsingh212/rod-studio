import type { AISettings, MeetingDetails, ProviderId, RodDoc, SourceItem } from '../../shared/types';
import { PROVIDER_META, RETIRED_MODELS } from '../../shared/types';
import { emptyRod, uid } from '../../shared/format';

const SETTINGS_KEY = 'rod-studio:settings:v1';
/** Single-draft storage used before meetings were kept separately; migrated on first load. */
const LEGACY_DRAFT_KEY = 'rod-studio:draft:v1';
const INDEX_KEY = 'rod-studio:meetings:v2';
const ACTIVE_KEY = 'rod-studio:active:v2';
const MEETING_PREFIX = 'rod-studio:meeting:';

export const DEFAULT_SETTINGS: AISettings = {
  provider: 'workers-ai',
  apiKey: '',
  model: '',
  visionModel: '',
  baseUrl: '',
  keys: {},
};

export function defaultDetails(): MeetingDetails {
  const now = new Date();
  const iso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return {
    department: 'Department of Sports',
    ministry: 'Ministry of Youth Affairs and Sports',
    event: 'India Sports Expo 2027',
    committee: '',
    dateISO: iso,
    mode: 'Virtual Meeting',
    venue: '',
    chairName: '',
    chairDesignation: '',
    extraInstructions: '',
  };
}

export function loadSettings(): AISettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (s && typeof s === 'object' && typeof s.provider === 'string' && s.provider in PROVIDER_META) {
        const provider = s.provider as ProviderId;
        const next: AISettings = { ...DEFAULT_SETTINGS, ...s, provider, keys: { ...(s.keys || {}) } };
        if (next.apiKey && !next.keys![provider]) next.keys![provider] = next.apiKey;
        if (RETIRED_MODELS.has(next.model)) next.model = '';
        if (RETIRED_MODELS.has(next.visionModel || '')) next.visionModel = '';
        return next;
      }
    }
  } catch {
    /* ignore corrupt storage */
  }
  return { ...DEFAULT_SETTINGS };
}

export function saveSettings(settings: AISettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* storage full or blocked */
  }
}

export interface Meeting {
  id: string;
  step: 1 | 2 | 3;
  details: MeetingDetails;
  sources: SourceItem[];
  doc: RodDoc;
}

export interface MeetingSummary {
  id: string;
  title: string;
  dateISO: string;
  paragraphs: number;
  sources: number;
  updatedAt: number;
}

/** A blank meeting. Department, ministry, event and chair carry over from `from`, as they rarely change. */
export function newMeeting(from?: MeetingDetails): Meeting {
  const base = defaultDetails();
  return {
    id: uid('m'),
    step: 1,
    details: from
      ? {
          ...base,
          department: from.department,
          ministry: from.ministry,
          event: from.event,
          mode: from.mode,
          chairName: from.chairName,
          chairDesignation: from.chairDesignation,
        }
      : base,
    sources: [],
    doc: emptyRod(),
  };
}

/** Strip non-serialisable / heavy fields before persisting sources. */
function slimSource({ file: _file, previewUrl: _previewUrl, ...rest }: SourceItem): SourceItem {
  return rest;
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');

/** Rebuild a meeting from untrusted JSON (storage or a backup file) so a damaged one cannot break the app. */
export function reviveMeeting(raw: any): Meeting | null {
  if (!raw || typeof raw !== 'object' || !raw.details || !raw.doc) return null;
  const details = { ...defaultDetails() } as Record<string, string>;
  for (const k of Object.keys(details)) if (typeof raw.details[k] === 'string') details[k] = raw.details[k];
  const doc = raw.doc;
  const paragraphs = (Array.isArray(doc.paragraphs) ? doc.paragraphs : []).filter(Boolean).map((p: any) => ({
    id: str(p.id) || uid('p'),
    text: str(p.text),
    ...(Array.isArray(p.subItems) && p.subItems.length ? { subItems: p.subItems.map(str) } : {}),
  }));
  const participants = (Array.isArray(doc.participants) ? doc.participants : [])
    .filter(Boolean)
    .map((p: any, i: number) => ({ sno: i + 1, name: str(p.name), designation: str(p.designation) }));
  const header = { ...emptyRod().header } as Record<string, string>;
  for (const k of Object.keys(header)) if (typeof doc.header?.[k] === 'string') header[k] = doc.header[k];
  const sources = (Array.isArray(raw.sources) ? raw.sources : []).filter(Boolean).map((s: any): SourceItem => {
    const text = str(s.text);
    const interrupted = s.status === 'reading';
    return {
      ...slimSource(s),
      id: str(s.id) || uid('s'),
      name: str(s.name) || 'Source',
      kind: ['pdf', 'pptx', 'docx', 'text', 'image'].includes(s.kind) ? s.kind : 'unknown',
      text,
      status: interrupted ? 'error' : text.trim() ? 'ready' : ['needs-ocr', 'error'].includes(s.status) ? s.status : 'empty',
      error: interrupted ? 'Reading was interrupted. Remove this file and add it again.' : str(s.error) || undefined,
    };
  });
  return {
    id: str(raw.id) || uid('m'),
    step: raw.step === 2 || raw.step === 3 ? raw.step : 1,
    details: details as unknown as MeetingDetails,
    sources,
    doc: {
      header: header as unknown as RodDoc['header'],
      paragraphs,
      participants,
      ...(doc.meta && typeof doc.meta === 'object' ? { meta: doc.meta } : {}),
    },
  };
}

export function listMeetings(): MeetingSummary[] {
  try {
    const list = JSON.parse(localStorage.getItem(INDEX_KEY) || '[]');
    return Array.isArray(list)
      ? list.filter((m) => m && typeof m.id === 'string').sort((a: MeetingSummary, b: MeetingSummary) => b.updatedAt - a.updatedAt)
      : [];
  } catch {
    return [];
  }
}

export function loadMeeting(id: string): Meeting | null {
  try {
    const m = reviveMeeting(JSON.parse(localStorage.getItem(MEETING_PREFIX + id) || 'null'));
    return m && { ...m, id };
  } catch {
    return null;
  }
}

export function meetingKey(id: string): string {
  return MEETING_PREFIX + id;
}

/** The exact string stored for a meeting; compare it to skip writes that change nothing. */
export function serializeMeeting(m: Meeting): string {
  return JSON.stringify({ ...m, sources: m.sources.map(slimSource) });
}

function summarize(m: Meeting): MeetingSummary {
  return {
    id: m.id,
    title: m.details.committee.trim() || m.doc.header.committee.trim(),
    dateISO: m.details.dateISO,
    paragraphs: m.doc.paragraphs.filter((p) => p.text.trim()).length,
    sources: m.sources.length,
    updatedAt: Date.now(),
  };
}

/** Save a meeting. Returns false when the browser refused (storage full or blocked). */
export function saveMeeting(m: Meeting, json = serializeMeeting(m)): boolean {
  try {
    localStorage.setItem(MEETING_PREFIX + m.id, json);
    localStorage.setItem(INDEX_KEY, JSON.stringify([summarize(m), ...listMeetings().filter((x) => x.id !== m.id)]));
    return true;
  } catch {
    return false;
  }
}

/** Nothing typed, added or drafted, so there is nothing to lose by not keeping it. */
export function isUntouched(m: Meeting): boolean {
  const base = defaultDetails();
  return (
    !m.sources.length &&
    !m.doc.paragraphs.length &&
    !m.doc.participants.length &&
    (Object.keys(base) as (keyof MeetingDetails)[]).every((k) => (m.details[k] ?? '') === (base[k] ?? ''))
  );
}

export function setActiveMeeting(id: string): void {
  try {
    localStorage.setItem(ACTIVE_KEY, id);
  } catch {
    /* not essential */
  }
}

export function deleteMeeting(id: string): void {
  try {
    localStorage.removeItem(MEETING_PREFIX + id);
    localStorage.setItem(INDEX_KEY, JSON.stringify(listMeetings().filter((x) => x.id !== id)));
  } catch {
    /* ignore */
  }
}

/** The meeting to show on start: the last one open, a migrated v1 draft, or a blank one. */
export function openInitialMeeting(): Meeting {
  try {
    const legacy = localStorage.getItem(LEGACY_DRAFT_KEY);
    if (legacy) {
      const m = reviveMeeting(JSON.parse(legacy));
      if (m && saveMeeting(m)) {
        localStorage.removeItem(LEGACY_DRAFT_KEY);
        return m;
      }
      if (m) return m;
    }
  } catch {
    /* fall through to v2 storage */
  }
  let active: string | null = null;
  try {
    active = localStorage.getItem(ACTIVE_KEY);
  } catch {
    /* storage blocked */
  }
  return (active && loadMeeting(active)) || listMeetings().map((s) => loadMeeting(s.id)).find((m) => m !== null) || newMeeting();
}

/** Ids of every source in every saved meeting (used to clean up stored files). */
export function allSourceIds(): Set<string> {
  return new Set(listMeetings().flatMap((s) => loadMeeting(s.id)?.sources.map((x) => x.id) ?? []));
}

/* ------------------------------------------------------------------ backup */

const BACKUP_KIND = 'rod-studio-backup';

/** Every meeting as one JSON file. API keys and photos are deliberately left out. */
export function buildBackup(): string {
  const meetings = listMeetings()
    .map((s) => loadMeeting(s.id))
    .filter((m): m is Meeting => m !== null);
  return JSON.stringify({ kind: BACKUP_KIND, version: 2, savedAt: new Date().toISOString(), meetings }, null, 1);
}

const contentOf = (m: Meeting): string => JSON.stringify([m.details, m.sources.map(slimSource), m.doc]);

/**
 * Add the meetings in a backup file. Nothing is overwritten: a meeting that is already here is skipped,
 * and one that has changed since the backup is kept beside the restored copy.
 */
export function restoreBackup(json: string): { added: number; skipped: number } {
  let data: any;
  try {
    data = JSON.parse(json);
  } catch {
    throw new Error('This file is not a ROD Studio backup.');
  }
  if (data?.kind !== BACKUP_KIND || !Array.isArray(data.meetings)) throw new Error('This file is not a ROD Studio backup.');
  const here = listMeetings().flatMap((s) => loadMeeting(s.id) ?? []);
  const ids = new Set(here.map((m) => m.id));
  const contents = new Set(here.map(contentOf));
  let added = 0;
  let skipped = 0;
  for (const raw of data.meetings) {
    const m = reviveMeeting(raw);
    if (!m) continue;
    if (contents.has(contentOf(m))) {
      skipped++;
      continue;
    }
    if (!saveMeeting(ids.has(m.id) ? { ...m, id: uid('m') } : m)) throw new Error(`This browser’s storage is full. ${added} meeting${added === 1 ? '' : 's'} restored.`);
    added++;
  }
  return { added, skipped };
}
