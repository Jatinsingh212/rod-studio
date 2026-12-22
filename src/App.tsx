import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AIStatus, AISettings, MeetingDetails, RodDoc, SourceItem } from '../shared/types';
import { PROVIDER_META } from '../shared/types';
import { headerFromDetails, uid } from '../shared/format';
import type { SaveState, ShowToast, Step, ToastMessage } from './types';
import { api } from './lib/api';
import { activeAiLabel } from './lib/ai';
import { getFile, pruneFiles } from './lib/files';
import { useHistory } from './lib/history';
import { useTranscriber } from './lib/transcriber';
import {
  allSourceIds,
  deleteMeeting,
  isUntouched,
  loadMeeting,
  loadSettings,
  meetingKey,
  newMeeting,
  openInitialMeeting,
  saveMeeting,
  saveSettings,
  serializeMeeting,
  setActiveMeeting,
  type Meeting,
} from './lib/storage';
import { SAMPLE_DETAILS, sampleRod, sampleSources } from './lib/sample';
import { TopBar } from './components/TopBar';
import { Stepper } from './components/Stepper';
import { DetailsStep } from './components/DetailsStep';
import { SourcesStep } from './components/SourcesStep';
import { EditorStep } from './components/EditorStep';
import { GenerateModal } from './components/GenerateModal';
import { MeetingsModal } from './components/MeetingsModal';
import { RefineModal } from './components/RefineModal';
import { SettingsModal } from './components/SettingsModal';
import { StyleGuideModal } from './components/StyleGuideModal';
import { IconAlert, IconCheck, IconInfo, IconX } from './components/icons';

const SAVE_DELAY = 450;

export function hasDraftText(doc: RodDoc): boolean {
  return doc.paragraphs.some((p) => p.text.trim() || (p.subItems || []).some((s) => s.trim()));
}

function isTextField(el: EventTarget | null): boolean {
  return el instanceof HTMLElement && (el.isContentEditable || /^(?:INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
}

export default function App() {
  const initial = useMemo(() => ({ meeting: openInitialMeeting(), settings: loadSettings() }), []);

  const [meetingId, setMeetingId] = useState(initial.meeting.id);
  const [step, setStep] = useState<Step>(initial.meeting.step);
  const [details, setDetails] = useState<MeetingDetails>(initial.meeting.details);
  const [sources, setSources] = useState<SourceItem[]>(initial.meeting.sources);
  const history = useHistory<RodDoc>(() => initial.meeting.doc);
  const { value: doc, set: setDoc, undo, redo, reset: resetDoc } = history;

  const [settings, setSettings] = useState<AISettings>(initial.settings);
  const [aiStatus, setAiStatus] = useState<AIStatus | null>(null);
  const [statusChecked, setStatusChecked] = useState(false);
  const [save, setSave] = useState<SaveState>({ status: 'saved', at: 0 });
  const [modal, setModal] = useState<null | 'settings' | 'style' | 'generate' | 'refine' | 'meetings'>(null);
  const closeModal = useCallback(() => setModal(null), []);

  /* ------------------------------------------------------------------ toast */

  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const showToast = useCallback<ShowToast>((kind, text, action) => {
    setToast({ id: Date.now(), kind, text, action });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), action || kind === 'error' ? 9000 : 4000);
  }, []);
  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  /* ------------------------------------------------------------------ server AI status */

  useEffect(() => {
    let alive = true;
    api
      .aiStatus()
      .then((s) => alive && setAiStatus(s))
      .catch(() => alive && setAiStatus(null))
      .finally(() => alive && setStatusChecked(true));
    return () => {
      alive = false;
    };
  }, []);

  /* ------------------------------------------------------------------ saving */

  const meeting = useMemo<Meeting>(() => ({ id: meetingId, step, details, sources, doc }), [meetingId, step, details, sources, doc]);
  const latest = useRef(meeting);
  latest.current = meeting;
  const stored = useRef(serializeMeeting(initial.meeting));

  const flush = useCallback((): boolean => {
    const json = serializeMeeting(latest.current);
    if (json === stored.current) return true;
    const ok = saveMeeting(latest.current, json);
    if (ok) stored.current = json;
    setSave((s) => ({ status: ok ? 'saved' : 'failed', at: ok ? Date.now() : s.at }));
    return ok;
  }, []);

  useEffect(() => {
    if (serializeMeeting(meeting) === stored.current) {
      // Undone back to the saved text: nothing is pending, whatever the last attempt said.
      setSave((s) => (s.status === 'saved' ? s : { ...s, status: 'saved' }));
      return;
    }
    setSave((s) => (s.status === 'failed' ? s : { ...s, status: 'saving' }));
    const t = window.setTimeout(flush, SAVE_DELAY);
    return () => window.clearTimeout(t);
  }, [meeting, flush]);

  // Do not lose the last few keystrokes when the tab is closed or put in the background.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [flush]);

  useEffect(() => setActiveMeeting(meetingId), [meetingId]);
  useEffect(() => void pruneFiles(new Set([...allSourceIds(), ...latest.current.sources.map((s) => s.id)])), []);

  /* ------------------------------------------------------------------ sources */

  const patchSource = useCallback((id: string, patch: Partial<SourceItem>) => {
    setSources((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  }, []);
  const transcriber = useTranscriber(settings, aiStatus, patchSource, showToast);

  // Bring stored photos and scanned PDFs back after a reload or when another meeting is opened.
  useEffect(() => {
    let alive = true;
    for (const s of latest.current.sources) {
      if (s.file || !(s.kind === 'image' || s.needsOcr)) continue;
      void getFile(s.id).then((file) => {
        if (alive && file) patchSource(s.id, { file, ...(s.kind === 'image' ? { previewUrl: URL.createObjectURL(file) } : {}) });
      });
    }
    return () => {
      alive = false;
    };
  }, [meetingId, patchSource]);

  /* ------------------------------------------------------------------ meetings */

  const openMeeting = useCallback(
    (m: Meeting) => {
      if (!flush()) {
        showToast('error', 'This meeting could not be saved, so it stays open. Download a backup or delete old meetings first.');
        return false;
      }
      transcriber.cancel();
      const left = latest.current;
      if (left.id !== m.id && isUntouched(left)) deleteMeeting(left.id);
      stored.current = serializeMeeting(m);
      setMeetingId(m.id);
      setStep(m.step);
      setDetails(m.details);
      setSources(m.sources);
      resetDoc(m.doc);
      setSave({ status: 'saved', at: 0 });
      setModal(null);
      window.scrollTo(0, 0);
      return true;
    },
    [flush, resetDoc, showToast, transcriber],
  );

  // Keep two tabs on the same meeting in step instead of letting them overwrite each other.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== meetingKey(latest.current.id) || !e.newValue || e.newValue === stored.current) return;
      const m = loadMeeting(latest.current.id);
      if (!m) return;
      stored.current = serializeMeeting(m);
      setDetails(m.details);
      setSources((prev) => m.sources.map((s) => ({ ...s, file: prev.find((x) => x.id === s.id)?.file, previewUrl: prev.find((x) => x.id === s.id)?.previewUrl })));
      resetDoc(m.doc);
      showToast('info', 'Updated with changes from another tab.');
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [resetDoc, showToast]);

  const handleNewMeeting = () => {
    openMeeting(newMeeting(details));
  };

  const handleLoadSample = useCallback(() => {
    const m: Meeting = { id: uid('m'), step: 3, details: { ...SAMPLE_DETAILS }, sources: sampleSources(), doc: sampleRod() };
    if (!openMeeting(m)) return;
    saveMeeting(m);
    showToast('success', 'Sample opened as a separate meeting. Your own work is under Meetings.');
  }, [openMeeting, showToast]);

  /* ------------------------------------------------------------------ steps */

  const drafted = hasDraftText(doc);
  const goStep = (target: Step) => {
    if (target === 3 && !doc.paragraphs.length && !doc.participants.length) {
      (history.canUndo ? setDoc : resetDoc)({ ...doc, header: headerFromDetails(details) });
    }
    setStep(target);
    window.scrollTo(0, 0);
  };
  const done: Record<Step, boolean> = {
    1: !!details.committee.trim() && !!details.dateISO,
    2: sources.some((s) => s.text.trim()),
    3: drafted,
  };

  /* ------------------------------------------------------------------ shortcuts */

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 's') {
        e.preventDefault();
        if (flush()) showToast('success', 'Saved in this browser.');
        return;
      }
      // Inside a text field the browser's own undo is the right one.
      if (step !== 3 || modal || isTextField(e.target)) return;
      if (key === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (key === 'y') {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step, modal, undo, redo, flush, showToast]);

  /* ------------------------------------------------------------------ AI results */

  const handleSaveSettings = (next: AISettings) => {
    setSettings(next);
    saveSettings(next);
    setModal(null);
    showToast(
      'success',
      next.provider === 'workers-ai' && aiStatus && !aiStatus.workersAI
        ? 'Saved. Built-in Workers AI is not available on this deployment.'
        : `Saved — using ${PROVIDER_META[next.provider].shortLabel}.`,
    );
  };

  const handleGenerated = (next: RodDoc, info: { generatedBy: 'ai' | 'offline'; model?: string }) => {
    setDoc(next);
    setStep(3);
    setModal(null);
    showToast('success', info.generatedBy === 'ai' ? 'Draft ready. Check the review notes before you export.' : 'Offline draft ready to edit.', drafted ? { label: 'Undo', run: undo } : undefined);
  };

  const handleRefined = (next: RodDoc) => {
    setDoc(next);
    setModal(null);
    showToast('success', 'Revision applied.', { label: 'Undo', run: undo });
  };

  const aiLabel = !statusChecked ? { label: 'Checking…', tone: 'off' as const } : activeAiLabel(settings, aiStatus);

  return (
    <div className="app">
      <TopBar
        aiLabel={aiLabel}
        onOpenMeetings={() => {
          flush();
          setModal('meetings');
        }}
        onOpenSettings={() => setModal('settings')}
        onOpenStyle={() => setModal('style')}
      />

      <Stepper step={step} done={done} save={save} onGo={goStep} onLoadSample={handleLoadSample} />

      <main className={step === 3 ? 'container editor-main' : 'container narrow-main'}>
        {step === 1 && <DetailsStep details={details} onChange={setDetails} onNext={() => goStep(2)} />}
        {step === 2 && (
          <SourcesStep
            key={meetingId}
            sources={sources}
            setSources={setSources}
            patchSource={patchSource}
            transcriber={transcriber}
            settings={settings}
            aiStatus={aiStatus}
            hasDraft={drafted}
            onToast={showToast}
            onBack={() => goStep(1)}
            onNext={() => goStep(3)}
            onGenerate={() => {
              goStep(3);
              setModal('generate');
            }}
            onLoadSample={handleLoadSample}
            onOpenSettings={() => setModal('settings')}
          />
        )}
        {step === 3 && (
          <EditorStep
            key={meetingId}
            doc={doc}
            setDoc={setDoc}
            undo={undo}
            redo={redo}
            canUndo={history.canUndo}
            canRedo={history.canRedo}
            details={details}
            sources={sources}
            onBack={() => goStep(2)}
            onOpenGenerate={() => setModal('generate')}
            onOpenRefine={() => setModal('refine')}
            onToast={showToast}
          />
        )}
      </main>

      <footer className="footer">
        <div className="container footer-inner">
          <span>ROD Studio</span>
          <span>Drafts, sources and keys stay in this browser.</span>
        </div>
      </footer>

      {modal === 'meetings' && (
        <MeetingsModal activeId={meetingId} onClose={closeModal} onOpen={openMeeting} onNew={handleNewMeeting} onLoadSample={handleLoadSample} onToast={showToast} />
      )}
      {modal === 'settings' && <SettingsModal settings={settings} aiStatus={aiStatus} onClose={closeModal} onSave={handleSaveSettings} />}
      {modal === 'style' && <StyleGuideModal onClose={closeModal} onLoadSample={handleLoadSample} />}
      {modal === 'generate' && (
        <GenerateModal
          details={details}
          sources={sources}
          settings={settings}
          aiStatus={aiStatus}
          hasDraft={drafted}
          onClose={closeModal}
          onOpenSettings={() => setModal('settings')}
          onUseDate={(dateISO) => setDetails((d) => ({ ...d, dateISO }))}
          onEditDetails={() => {
            closeModal();
            setStep(1);
          }}
          onGenerated={handleGenerated}
        />
      )}
      {modal === 'refine' && (
        <RefineModal
          doc={doc}
          settings={settings}
          aiStatus={aiStatus}
          onClose={closeModal}
          onOpenSettings={() => setModal('settings')}
          onRefined={handleRefined}
        />
      )}

      {toast && (
        <div className={`toast toast-${toast.kind}`} role={toast.kind === 'error' ? 'alert' : 'status'} key={toast.id}>
          {toast.kind === 'success' ? <IconCheck size={16} /> : toast.kind === 'error' ? <IconAlert size={16} /> : <IconInfo size={16} />}
          <span>{toast.text}</span>
          {toast.action && (
            <button
              type="button"
              className="toast-action"
              onClick={() => {
                toast.action!.run();
                setToast(null);
              }}
            >
              {toast.action.label}
            </button>
          )}
          <button type="button" className="toast-close" onClick={() => setToast(null)} aria-label="Dismiss notification">
            <IconX size={14} />
          </button>
        </div>
      )}
    </div>
  );
}
