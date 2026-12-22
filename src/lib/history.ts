import { useCallback, useState, type SetStateAction } from 'react';

export interface History<T> {
  past: T[];
  present: T;
  future: T[];
  /** Identifies the field being typed in, so a burst of typing undoes as one step. */
  key: string | null;
  at: number;
}

const LIMIT = 100;
const BURST_MS = 1200;

export function startHistory<T>(present: T): History<T> {
  return { past: [], present, future: [], key: null, at: 0 };
}

export function pushHistory<T>(h: History<T>, action: SetStateAction<T>, key: string | null, now: number): History<T> {
  const next = typeof action === 'function' ? (action as (prev: T) => T)(h.present) : action;
  if (Object.is(next, h.present)) return h;
  if (key && key === h.key && now - h.at < BURST_MS) return { ...h, present: next, future: [], at: now };
  return { past: [...h.past, h.present].slice(-LIMIT), present: next, future: [], key, at: now };
}

export function undoHistory<T>(h: History<T>): History<T> {
  if (!h.past.length) return h;
  return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future], key: null, at: 0 };
}

export function redoHistory<T>(h: History<T>): History<T> {
  if (!h.future.length) return h;
  return { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1), key: null, at: 0 };
}

/** State with undo/redo. Pass a `key` when setting from a text field to group a burst of typing. */
export function useHistory<T>(init: () => T) {
  const [h, setH] = useState<History<T>>(() => startHistory(init()));
  const set = useCallback((action: SetStateAction<T>, key?: string) => {
    const now = Date.now();
    setH((s) => pushHistory(s, action, key ?? null, now));
  }, []);
  const undo = useCallback(() => setH(undoHistory), []);
  const redo = useCallback(() => setH(redoHistory), []);
  /** Start over with a new value and no history (used when another meeting is opened). */
  const reset = useCallback((value: T) => setH(startHistory(value)), []);
  return { value: h.present, set, undo, redo, reset, canUndo: h.past.length > 0, canRedo: h.future.length > 0 };
}
