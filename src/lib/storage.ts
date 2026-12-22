import type { AISettings, MeetingDetails, ProviderId, RodDoc, SourceItem } from '../../shared/types';
import { PROVIDER_META } from '../../shared/types';

const SETTINGS_KEY = 'rod-studio:settings:v1';
const DRAFT_KEY = 'rod-studio:draft:v1';

export const DEFAULT_SETTINGS: AISettings = {
  provider: 'workers-ai',
  apiKey: '',
  model: '',
  visionModel: '',
  baseUrl: '',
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
        return { ...DEFAULT_SETTINGS, ...s, provider: s.provider as ProviderId };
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

export interface Draft {
  step: 1 | 2 | 3;
  details: MeetingDetails;
  sources: SourceItem[];
  doc: RodDoc;
}

/** Strip non-serialisable / heavy fields before persisting sources. */
function slimSource(s: SourceItem): SourceItem {
  return {
    id: s.id,
    name: s.name,
    kind: s.kind,
    text: s.text,
    chars: s.chars,
    pages: s.pages,
    slides: s.slides,
    needsOcr: s.needsOcr,
    status: s.status,
    error: s.error,
    pasted: s.pasted,
  };
}

export function loadDraft(): Draft | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw);
    if (!d || typeof d !== 'object' || !d.details || !d.doc) return null;
    return {
      step: d.step === 2 || d.step === 3 ? d.step : 1,
      details: { ...defaultDetails(), ...d.details },
      sources: Array.isArray(d.sources) ? (d.sources as SourceItem[]).map((s) => ({ ...s, status: s.status || 'empty' })) : [],
      doc: d.doc as RodDoc,
    };
  } catch {
    return null;
  }
}

export function saveDraft(draft: Draft): boolean {
  try {
    const payload: Draft = {
      step: draft.step,
      details: draft.details,
      sources: draft.sources.map(slimSource),
      doc: draft.doc,
    };
    localStorage.setItem(DRAFT_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function clearDraft(): void {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    /* ignore */
  }
}
