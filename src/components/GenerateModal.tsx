import { useEffect, useMemo, useRef, useState } from 'react';
import type { AIStatus, AISettings, MeetingDetails, RodDoc, SourceItem } from '../../shared/types';
import { PROVIDER_META } from '../../shared/types';
import { formatHeaderDate } from '../../shared/format';
import { conflictingDates } from '../../shared/review';
import { generateRod, sourceCoverage } from '../lib/ai';
import { effectiveModel, isAbort, providerReady } from '../lib/providers';
import { Modal } from './Modal';
import { IconAlert, IconInfo } from './icons';

interface GenerateModalProps {
  details: MeetingDetails;
  sources: SourceItem[];
  settings: AISettings;
  aiStatus: AIStatus | null;
  hasDraft: boolean;
  onClose: () => void;
  onOpenSettings: () => void;
  /** Correct the meeting date without leaving the dialog. */
  onUseDate: (iso: string) => void;
  onEditDetails: () => void;
  onGenerated: (doc: RodDoc, info: { generatedBy: 'ai' | 'offline'; model?: string }) => void;
}

export function GenerateModal({
  details,
  sources,
  settings,
  aiStatus,
  hasDraft,
  onClose,
  onOpenSettings,
  onUseDate,
  onEditDetails,
  onGenerated,
}: GenerateModalProps) {
  const [instructions, setInstructions] = useState(details.extraInstructions || '');
  const [running, setRunning] = useState<null | 'ai' | 'offline'>(null);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');

  const usable = useMemo(() => sources.filter((s) => s.text.trim().length > 0), [sources]);
  const totalChars = usable.reduce((n, s) => n + s.text.trim().length, 0);
  const ready = providerReady(settings, aiStatus);
  const model = effectiveModel(settings, aiStatus, false);
  const providerLabel = PROVIDER_META[settings.provider].shortLabel;
  const trimmed = useMemo(() => sourceCoverage(usable, settings.provider).filter((c) => c.used < c.total), [usable, settings.provider]);
  const untranscribed = sources.filter((s) => !s.text.trim() && (s.kind === 'image' || s.needsOcr)).length;
  const otherDates = useMemo(() => conflictingDates(details.dateISO, usable), [details.dateISO, usable]);
  const abort = useRef<AbortController | null>(null);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    if (!running) return;
    setSeconds(0);
    const started = Date.now(); // background tabs run timers late, so measure rather than count
    const t = window.setInterval(() => setSeconds(Math.round((Date.now() - started) / 1000)), 1000);
    return () => window.clearInterval(t);
  }, [running]);
  const dateLabel = formatHeaderDate(details.dateISO) || details.dateISO;

  const run = async (forceOffline: boolean) => {
    if (running) return;
    setError('');
    setRunning(forceOffline ? 'offline' : 'ai');
    const ctl = new AbortController();
    abort.current = ctl;
    setProgress(forceOffline ? 'Composing from your sources…' : 'Preparing the request…');
    try {
      const res = await generateRod({
        details,
        sources,
        instructions,
        settings,
        aiStatus,
        forceOffline,
        signal: ctl.signal,
        onProgress: setProgress,
      });
      onGenerated(res.doc, { generatedBy: res.generatedBy, model: res.model });
    } catch (e: any) {
      if (!isAbort(e)) setError(e?.message || 'Drafting failed.');
      setRunning(null);
    }
  };

  return (
    <Modal
      title="Generate draft"
      subtitle="Draft the Record of Discussion from your meeting details and sources."
      onClose={onClose}
      busy={!!running}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={() => (running ? abort.current?.abort() : onClose())}>
            {running ? 'Stop' : 'Cancel'}
          </button>
          <div className="grow" />
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => run(true)}
            disabled={!!running || usable.length === 0}
            title="Reformat an existing RoD or compose a plain draft from notes without AI"
          >
            {running === 'offline' && <span className="spinner xs" />}
            Compose offline
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => run(false)}
            disabled={!!running || !ready.ok || usable.length === 0}
          >
            {running === 'ai' && <span className="spinner xs light" />}
            {running === 'ai' ? 'Drafting…' : 'Draft with AI'}
          </button>
        </>
      }
    >
      <dl className="kv">
        <div>
          <dt>Meeting</dt>
          <dd>
            {details.committee || 'Committee meeting'}
            <span className="kv-sub">
              {dateLabel} · {details.mode}
            </span>
          </dd>
        </div>
        <div>
          <dt>Sources</dt>
          <dd>
            {usable.length} of {sources.length} with text
            <span className="kv-sub">{totalChars.toLocaleString('en-IN')} characters</span>
          </dd>
        </div>
        <div>
          <dt>Model</dt>
          <dd>
            <code>{model || 'default'}</code>
            <span className="kv-sub">{providerLabel}</span>
          </dd>
        </div>
      </dl>

      {otherDates.length > 0 && (
        <div className="note note-warn" role="alert">
          <IconAlert size={15} />
          <div>
            <strong>Check the meeting date.</strong> Meeting details say {dateLabel}, but your sources say{' '}
            {otherDates.slice(0, 3).map(formatHeaderDate).join(' or ')}. The draft will use the date in Meeting details.
            <div className="note-actions">
              {otherDates.slice(0, 3).map((d) => (
                <button type="button" key={d} className="btn btn-secondary btn-sm" onClick={() => onUseDate(d)} disabled={!!running}>
                  Use {formatHeaderDate(d)}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {!details.committee.trim() && (
        <div className="note note-warn">
          <IconInfo size={15} />
          <div>
            No committee name yet, so the draft will only say “Committee Meeting”.
            <div className="note-actions">
              <button type="button" className="btn btn-secondary btn-sm" onClick={onEditDetails} disabled={!!running}>
                Edit meeting details
              </button>
            </div>
          </div>
        </div>
      )}

      {usable.length === 0 && (
        <div className="note note-warn">
          <IconAlert size={15} />
          <div>No source text yet. Add files or paste notes in Sources first.</div>
        </div>
      )}

      {usable.length > 0 && !ready.ok && (
        <div className="note note-warn">
          <IconInfo size={15} />
          <div>
            <strong>AI drafting is not configured.</strong> {ready.reason}
            <div className="note-actions">
              <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenSettings}>
                Open settings
              </button>
            </div>
          </div>
        </div>
      )}

      {ready.ok && trimmed.length > 0 && (
        <div className="note note-warn">
          <IconAlert size={15} />
          <div>
            <strong>{providerLabel} cannot read everything in one go.</strong> The middle of{' '}
            {trimmed.length === 1 ? 'this source' : 'these sources'} will be left out:
            <ul className="trim-list">
              {trimmed.map((c, i) => (
                <li key={i}>
                  {c.name} — {Math.round((c.used / c.total) * 100)}% read
                </li>
              ))}
            </ul>
            Trim what is not needed in Sources, or choose a provider with a larger limit in Settings.
          </div>
        </div>
      )}

      {untranscribed > 0 && usable.length > 0 && (
        <div className="note note-warn">
          <IconAlert size={15} />
          <div>
            {untranscribed} photo{untranscribed === 1 ? ' or scan has' : 's or scans have'} not been transcribed, so the draft will not cover{' '}
            {untranscribed === 1 ? 'it' : 'them'}.
          </div>
        </div>
      )}

      {hasDraft && (
        <div className="note note-muted">
          <IconInfo size={15} />
          <div>This replaces the current draft. You can undo it afterwards.</div>
        </div>
      )}

      <div className="field">
        <label htmlFor="gen-instructions">
          Instructions <span className="opt">optional</span>
        </label>
        <textarea
          id="gen-instructions"
          className="textarea"
          rows={3}
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
          placeholder="e.g. Emphasise the curtain raiser; treat budget figures as proposals."
          disabled={!!running}
        />
      </div>

      {running && (
        <div className="progress" role="status" aria-live="polite">
          <div className="progress-head">
            <span className="spinner" />
            <span>{running === 'offline' ? 'Composing offline draft…' : 'Drafting the Record of Discussion…'}</span>
          </div>
          <div className="progress-msg">{progress || 'Working…'}</div>
          <div className="progress-track">
            <span />
          </div>
          {running === 'ai' && (
            <p className="progress-hint">
              {seconds} s so far. Usually 20–90 seconds, depending on the model and source length.
            </p>
          )}
        </div>
      )}

      {error && (
        <div className="note note-error" role="alert">
          <IconAlert size={15} />
          <div>
            <strong>Drafting failed.</strong> {error}
            <div className="note-actions">
              <span className="note-hint">Try again, switch provider in Settings, or compose offline.</span>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
