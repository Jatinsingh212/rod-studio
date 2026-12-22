import { useCallback, useEffect, useRef, useState } from 'react';
import type { AIStatus, AISettings, SourceItem } from '../../shared/types';
import type { ShowToast } from '../types';
import { pool, transcribeSource } from './extract';
import { isAbort } from './providers';

export interface Transcriber {
  /** Progress message per source that is queued or running. */
  jobs: Record<string, string>;
  run: (items: SourceItem[]) => Promise<void>;
  cancel: () => void;
}

/** Transcription queue. It lives in the app shell, so work continues while the user moves between steps. */
export function useTranscriber(
  settings: AISettings,
  aiStatus: AIStatus | null,
  onPatch: (id: string, patch: Partial<SourceItem>) => void,
  toast: ShowToast,
): Transcriber {
  const [jobs, setJobs] = useState<Record<string, string>>({});
  const abort = useRef<AbortController | null>(null);

  const cancel = useCallback(() => abort.current?.abort(), []);
  useEffect(() => cancel, [cancel]);

  const run = useCallback(
    async (items: SourceItem[]) => {
      if (abort.current || !items.length) return;
      const ctl = new AbortController();
      abort.current = ctl;
      setJobs(Object.fromEntries(items.map((s) => [s.id, 'Waiting…'])));
      const say = (id: string, msg: string) => setJobs((j) => (id in j ? { ...j, [id]: msg } : j));
      let done = 0;
      let streak = 0;
      let lastError = '';
      const warnings: string[] = [];
      // Free tiers count requests per minute, so Groq gets one at a time.
      await pool(items, settings.provider === 'groq' ? 1 : 2, async (s) => {
        try {
          if (ctl.signal.aborted || streak >= 2) return;
          const { text, warning } = await transcribeSource(s, settings, aiStatus, (m) => say(s.id, m), ctl.signal);
          if (!text) throw new Error('Nothing legible was found. Try a clearer photo, or type the key points.');
          onPatch(s.id, { text, chars: text.length, status: 'ready', error: undefined });
          if (warning) warnings.push(`${s.name}: ${warning}`);
          done++;
          streak = 0;
        } catch (e: any) {
          if (isAbort(e) || ctl.signal.aborted) return;
          streak++;
          lastError = e?.message || 'Transcription failed.';
          onPatch(s.id, { status: 'error', error: lastError });
        } finally {
          setJobs(({ [s.id]: _done, ...rest }) => rest);
        }
      });
      abort.current = null;
      setJobs({});
      const left = items.length - done;
      if (ctl.signal.aborted) toast('info', `Transcription stopped. ${done} of ${items.length} finished.`);
      else if (left) toast('error', `${done} of ${items.length} transcribed. ${lastError}`);
      else if (warnings.length) toast('error', warnings.join(' '));
      else toast('success', items.length === 1 ? `Transcribed “${items[0].name}”.` : `Transcribed all ${items.length} sources.`);
    },
    [settings, aiStatus, onPatch, toast],
  );

  return { jobs, run, cancel };
}
