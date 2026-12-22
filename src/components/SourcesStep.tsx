import { useEffect, useMemo, useRef, useState, type Dispatch, type DragEvent, type SetStateAction } from 'react';
import type { AIStatus, AISettings, SourceItem, SourceKind } from '../../shared/types';
import { uid } from '../../shared/format';
import type { ShowToast } from '../types';
import { readSources, sourcesFromFiles } from '../lib/extract';
import { visionReady } from '../lib/providers';
import type { Transcriber } from '../lib/transcriber';
import { TranscriptModal } from './TranscriptModal';
import { IconAlert, IconArrowLeft, IconArrowRight, IconChevron, IconFilePlus, IconInfo, IconPlus, IconScan, IconTrash, IconUpload } from './icons';

interface SourcesStepProps {
  sources: SourceItem[];
  setSources: Dispatch<SetStateAction<SourceItem[]>>;
  patchSource: (id: string, patch: Partial<SourceItem>) => void;
  transcriber: Transcriber;
  settings: AISettings;
  aiStatus: AIStatus | null;
  hasDraft: boolean;
  onToast: ShowToast;
  onBack: () => void;
  onNext: () => void;
  onGenerate: () => void;
  onLoadSample: () => void;
  onOpenSettings: () => void;
}

const KIND_LABEL: Record<SourceKind, string> = {
  pdf: 'PDF',
  pptx: 'PPTX',
  docx: 'DOCX',
  image: 'IMAGE',
  text: 'TEXT',
  unknown: 'FILE',
};

const STATUS_LABEL: Record<SourceItem['status'], string> = {
  reading: 'Reading',
  ready: 'Ready',
  'needs-ocr': 'Needs transcription',
  error: 'Failed',
  empty: 'No text',
};

function effectiveStatus(s: SourceItem): SourceItem['status'] {
  if (s.status === 'reading') return 'reading';
  if (s.text.trim()) return 'ready';
  if (s.status === 'error') return 'error';
  if (canTranscribe(s)) return 'needs-ocr';
  return s.status === 'ready' ? 'empty' : s.status;
}

function canTranscribe(s: SourceItem): boolean {
  return s.kind === 'image' || !!s.needsOcr;
}

function rowsFor(text: string): number {
  const lines = (text || '').split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / 105)), 0);
  return Math.max(4, Math.min(16, lines + 1));
}

export function SourcesStep({
  sources,
  setSources,
  patchSource,
  transcriber,
  settings,
  aiStatus,
  hasDraft,
  onToast,
  onBack,
  onNext,
  onGenerate,
  onLoadSample,
  onOpenSettings,
}: SourcesStepProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [viewing, setViewing] = useState<string | null>(null);
  /** Cards the user opened, closed or typed in; other cards fold once their text is ready. */
  const [folded, setFolded] = useState<Record<string, boolean>>({});

  const vision = useMemo(() => visionReady(settings, aiStatus), [settings, aiStatus]);
  const withText = sources.filter((s) => s.text.trim()).length;
  const waiting = sources.filter((s) => !s.text.trim() && canTranscribe(s));
  const reading = sources.filter((s) => s.status === 'reading').length;
  const totalChars = sources.reduce((n, s) => n + s.text.trim().length, 0);
  const jobCount = Object.keys(transcriber.jobs).length;
  const viewed = viewing ? sources.find((s) => s.id === viewing) : undefined;

  const handleFiles = async (files: File[]) => {
    if (!files.length) return;
    const added = sourcesFromFiles(files);
    setSources((prev) => [...prev, ...added]);
    let failed = added.filter((s) => s.status === 'error').length;
    await readSources(added, (id, patch) => {
      if (patch.status === 'error') failed++;
      patchSource(id, patch);
    });
    if (failed) onToast('error', `${failed} of ${added.length} file${added.length === 1 ? '' : 's'} could not be read. The reason is shown on each one.`);
  };

  // Photos copied from WhatsApp Web, Snipping Tool and the like can be pasted straight in.
  const filesRef = useRef(handleFiles);
  filesRef.current = handleFiles;
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files || []);
      if (!files.length) return;
      e.preventDefault();
      void filesRef.current(files);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    void handleFiles(Array.from(e.dataTransfer.files || []));
  };

  const addPasted = () => {
    const n = sources.filter((s) => s.pasted).length + 1;
    setSources((prev) => [{ id: uid('s'), name: `Pasted notes ${n}`, kind: 'text', text: '', status: 'empty', pasted: true }, ...prev]);
  };

  const removeSource = (s: SourceItem) => {
    const index = sources.indexOf(s);
    setSources((prev) => prev.filter((x) => x.id !== s.id));
    onToast('info', `Removed “${s.name}”.`, {
      label: 'Undo',
      run: () => setSources((prev) => (prev.some((x) => x.id === s.id) ? prev : [...prev.slice(0, index), s, ...prev.slice(index)])),
    });
  };

  const updateText = (id: string, text: string) => patchSource(id, { text, chars: text.length, status: text.trim() ? 'ready' : 'empty', error: undefined });

  return (
    <section className="step-panel">
      <div className="page-head">
        <div>
          <h1>Sources</h1>
          <p className="page-sub">Minutes, decks, transcripts, or photos of handwritten notes.</p>
        </div>
        <div className="head-actions">
          <button type="button" className="btn btn-secondary" onClick={addPasted}>
            <IconPlus size={15} /> Paste notes
          </button>
        </div>
      </div>

      <div
        className={`dropzone${dragging ? ' dragging' : ''}`}
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDrop={onDrop}
        onDragOver={(e) => {
          e.preventDefault();
          if (!dragging) setDragging(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
        }}
        aria-label="Upload meeting files"
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          hidden
          accept=".pdf,.pptx,.docx,.txt,.md,.markdown,.csv,.tsv,.json,.vtt,.srt,.png,.jpg,.jpeg,.webp,.gif,.bmp,.heic,.heif"
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => {
            const files = Array.from(e.target.files || []);
            e.target.value = '';
            void handleFiles(files);
          }}
        />
        <div className="drop-icon">{reading ? <span className="spinner" /> : <IconUpload size={18} />}</div>
        <div className="drop-copy">
          <div className="drop-title">{reading ? `Reading ${reading} file${reading === 1 ? '' : 's'}…` : 'Drop files, paste a photo, or click to browse'}</div>
          <div className="drop-sub">PDF (including scanned) · PPTX · DOCX · TXT / MD · JPG, PNG, WEBP — 25 MB each</div>
        </div>
      </div>

      {sources.length === 0 && (
        <p className="sources-empty">
          No sources yet. To see a finished example first,{' '}
          <button type="button" className="link-btn" onClick={onLoadSample}>
            open the sample meeting
          </button>
          .
        </p>
      )}

      {sources.length > 0 && (
        <div className="sources-bar">
          <span>
            {withText} of {sources.length} source{sources.length === 1 ? '' : 's'} with text
          </span>
          <span>{totalChars.toLocaleString('en-IN')} characters</span>
          <span className="grow" />
          {jobCount > 0 ? (
            <>
              <span role="status">{jobCount} left to transcribe</span>
              <button type="button" className="btn btn-secondary btn-sm" onClick={transcriber.cancel}>
                Stop
              </button>
            </>
          ) : (
            waiting.length > 0 && (
              <>
                <span className="warn-text">{waiting.length} need transcription</span>
                {vision.ok ? (
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => void transcriber.run(waiting)}>
                    <IconScan size={14} /> {waiting.length === 1 ? 'Transcribe' : `Transcribe all ${waiting.length}`}
                  </button>
                ) : (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenSettings}>
                    Set up transcription
                  </button>
                )}
              </>
            )
          )}
        </div>
      )}

      <div className="source-list">
        {sources.map((s) => {
          const st = effectiveStatus(s);
          const job = transcriber.jobs[s.id];
          const chars = s.text.trim().length;
          const isFolded = folded[s.id] ?? (st === 'ready' && !s.pasted);
          const metaBits = [
            s.pages ? `${s.pages} page${s.pages === 1 ? '' : 's'}` : '',
            s.slides ? `${s.slides} slide${s.slides === 1 ? '' : 's'}` : '',
            s.pasted ? 'typed / pasted' : '',
            chars ? `${chars.toLocaleString('en-IN')} characters` : '',
          ].filter(Boolean);
          return (
            <article className={`source-card status-${st}${isFolded ? ' folded' : ''}`} key={s.id}>
              <div className="source-head">
                {s.previewUrl ? (
                  <button type="button" className="source-thumb" onClick={() => setViewing(s.id)} aria-label={`Open ${s.name} next to its text`} title="Open next to its text">
                    <img src={s.previewUrl} alt="" />
                  </button>
                ) : (
                  <span className="kind-badge">{KIND_LABEL[s.kind] || 'FILE'}</span>
                )}
                <div className="source-title">
                  <div className="source-name" title={s.name}>
                    {s.name}
                  </div>
                  {(job || metaBits.length > 0) && <div className="source-meta">{job || metaBits.join(' · ')}</div>}
                </div>
                <span className={`source-status st-${job ? 'transcribing' : st}`}>
                  {job || st === 'reading' ? <span className="spinner xs" /> : <span className="status-dot" />}
                  {job ? 'Transcribing' : STATUS_LABEL[st]}
                </span>
                <div className="source-actions">
                  {s.previewUrl && s.text.trim() && (
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setViewing(s.id)}>
                      Check
                    </button>
                  )}
                  {canTranscribe(s) && !job && (
                    <button
                      type="button"
                      className={`btn btn-sm ${s.text.trim() ? 'btn-ghost' : 'btn-secondary'}`}
                      onClick={() => void transcriber.run([s])}
                      disabled={jobCount > 0 || !vision.ok}
                    >
                      <IconScan size={14} /> {s.text.trim() ? 'Redo' : 'Transcribe'}
                    </button>
                  )}
                  <button
                    type="button"
                    className={`icon-btn fold${isFolded ? '' : ' open'}`}
                    onClick={() => setFolded((f) => ({ ...f, [s.id]: !isFolded }))}
                    aria-expanded={!isFolded}
                    aria-label={`${isFolded ? 'Show' : 'Hide'} text of ${s.name}`}
                    title={isFolded ? 'Show text' : 'Hide text'}
                  >
                    <IconChevron size={16} />
                  </button>
                  <button type="button" className="icon-btn danger" onClick={() => removeSource(s)} aria-label={`Remove ${s.name}`} title="Remove source" disabled={!!job}>
                    <IconTrash size={15} />
                  </button>
                </div>
              </div>

              {!isFolded && st === 'needs-ocr' && !job && (
                <div className="note note-warn">
                  <IconInfo size={15} />
                  <div>
                    {s.kind === 'image' ? 'Image not transcribed yet. ' : 'Scanned PDF with no text layer. '}
                    {vision.ok ? 'Transcribe it, or type the key points below.' : `${vision.reason} You can also type the key points below.`}
                  </div>
                </div>
              )}

              {st === 'error' && s.error && (
                <div className="note note-error">
                  <IconAlert size={15} />
                  <div>{s.error}</div>
                </div>
              )}

              {!isFolded && st !== 'reading' && (
                <textarea
                  className="textarea source-text"
                  rows={rowsFor(s.text)}
                  value={s.text}
                  spellCheck={false}
                  placeholder={
                    s.kind === 'image'
                      ? 'Transcribed notes appear here, or type what the image says…'
                      : s.pasted
                        ? 'Paste transcript, minutes or notes…'
                        : 'Extracted text appears here. Edit or trim as needed…'
                  }
                  // Typing makes the source ready; without this the card would fold away mid-word.
                  onFocus={() => setFolded((f) => (f[s.id] === false ? f : { ...f, [s.id]: false }))}
                  onChange={(e) => updateText(s.id, e.target.value)}
                  aria-label={`Text of ${s.name}`}
                />
              )}
            </article>
          );
        })}
      </div>

      <div className="step-actions">
        <button type="button" className="btn btn-ghost" onClick={onBack}>
          <IconArrowLeft size={15} /> Back
        </button>
        <div className="step-actions-right">
          {sources.length > 0 && withText === 0 && <span className="hint warn-text">Add or transcribe at least one source with text.</span>}
          {withText > 0 && !hasDraft ? (
            <>
              <button type="button" className="btn btn-ghost" onClick={onNext}>
                Write it myself
              </button>
              <button type="button" className="btn btn-primary" onClick={onGenerate} disabled={reading > 0 || jobCount > 0}>
                <IconFilePlus size={15} /> Generate draft
              </button>
            </>
          ) : (
            <button type="button" className="btn btn-primary" onClick={onNext}>
              Draft &amp; export <IconArrowRight size={15} />
            </button>
          )}
        </div>
      </div>

      {viewed?.previewUrl && <TranscriptModal source={viewed} onChange={(text) => updateText(viewed.id, text)} onClose={() => setViewing(null)} />}
    </section>
  );
}
