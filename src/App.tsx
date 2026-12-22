import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AIStatus, AISettings, MeetingDetails, RodDoc, SourceItem } from '../shared/types';
import { PROVIDER_META } from '../shared/types';
import { emptyRod, headerFromDetails } from '../shared/format';
import type { Step, ToastMessage } from './types';
import { api } from './lib/api';
import { activeAiLabel } from './lib/ai';
import { defaultDetails, loadDraft, loadSettings, saveDraft, saveSettings } from './lib/storage';
import { SAMPLE_DETAILS, sampleRod, sampleSources } from './lib/sample';
import { TopBar } from './components/TopBar';
import { Stepper } from './components/Stepper';
import { DetailsStep } from './components/DetailsStep';
import { SourcesStep } from './components/SourcesStep';
import { EditorStep } from './components/EditorStep';
import { GenerateModal } from './components/GenerateModal';
import { RefineModal } from './components/RefineModal';
import { SettingsModal } from './components/SettingsModal';
import { StyleGuideModal } from './components/StyleGuideModal';
import { IconAlert, IconCheck, IconInfo, IconX } from './components/icons';

export default function App() {
  const initial = useMemo(() => ({ draft: loadDraft(), settings: loadSettings() }), []);

  const [step, setStep] = useState<Step>(() => initial.draft?.step ?? 1);
  const [details, setDetails] = useState<MeetingDetails>(() => initial.draft?.details ?? defaultDetails());
  const [sources, setSources] = useState<SourceItem[]>(() => initial.draft?.sources ?? []);
  const [doc, setDoc] = useState<RodDoc>(() => initial.draft?.doc ?? emptyRod());
  const [settings, setSettings] = useState<AISettings>(() => initial.settings);
  const [aiStatus, setAiStatus] = useState<AIStatus | null>(null);
  const [statusChecked, setStatusChecked] = useState(false);

  const [showSettings, setShowSettings] = useState(false);
  const [showStyle, setShowStyle] = useState(false);
  const [showGenerate, setShowGenerate] = useState(false);
  const [showRefine, setShowRefine] = useState(false);

  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimer = useRef<number | null>(null);

  const showToast = useCallback((kind: ToastMessage['kind'], text: string) => {
    setToast({ id: Date.now(), kind, text });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), kind === 'error' ? 7000 : 4000);
  }, []);

  useEffect(
    () => () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    },
    [],
  );

  // Check which server-side AI capabilities are available (Workers AI binding on Cloudflare).
  useEffect(() => {
    let alive = true;
    api
      .aiStatus()
      .then((s) => {
        if (alive) setAiStatus(s);
      })
      .catch(() => {
        if (alive) setAiStatus(null);
      })
      .finally(() => {
        if (alive) setStatusChecked(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  // Autosave the working draft in this browser (debounced).
  useEffect(() => {
    const t = window.setTimeout(() => {
      saveDraft({ step, details, sources, doc });
    }, 450);
    return () => window.clearTimeout(t);
  }, [step, details, sources, doc]);

  const goStep = (target: Step) => {
    if (target === 3 && !doc.paragraphs.length && !doc.participants.length) {
      setDoc((d) => ({ ...d, header: headerFromDetails(details) }));
    }
    setStep(target);
  };

  const handleSaveSettings = (next: AISettings) => {
    setSettings(next);
    saveSettings(next);
    setShowSettings(false);
    showToast(
      'success',
      next.provider === 'workers-ai' && aiStatus && !aiStatus.workersAI
        ? 'Saved. Built-in Workers AI is not available on this deployment.'
        : `Saved — using ${PROVIDER_META[next.provider].shortLabel}.`,
    );
  };

  const handleLoadSample = useCallback(() => {
    const hasWork = doc.paragraphs.some((p) => p.text.trim() || (p.subItems || []).some((s) => s.trim())) || sources.length > 0;
    if (hasWork) {
      const ok = window.confirm('Load the sample meeting? This replaces your current details, sources and draft.');
      if (!ok) return;
    }
    setDetails({ ...SAMPLE_DETAILS });
    setSources(sampleSources());
    setDoc(sampleRod());
    setStep(3);
    setShowStyle(false);
    setShowGenerate(false);
    setShowRefine(false);
    showToast('success', 'Sample meeting loaded.');
  }, [doc, sources, showToast]);

  const handleGenerated = (next: RodDoc, info: { generatedBy: 'ai' | 'offline'; model?: string }) => {
    setDoc(next);
    setStep(3);
    setShowGenerate(false);
    showToast('success', info.generatedBy === 'ai' ? `Draft ready — ${info.model || 'AI'}` : 'Offline draft ready to edit.');
  };

  const handleRefined = (next: RodDoc, model: string) => {
    setDoc(next);
    setShowRefine(false);
    showToast('success', `Revised with ${model}.`);
  };

  const aiLabel = !statusChecked ? { label: 'Checking…', tone: 'off' as const } : activeAiLabel(settings, aiStatus);

  return (
    <div className="app">
      <TopBar aiLabel={aiLabel} onOpenSettings={() => setShowSettings(true)} onOpenStyle={() => setShowStyle(true)} />

      <Stepper step={step} onGo={goStep} canGo={() => true} onLoadSample={handleLoadSample} />

      <main className={step === 3 ? 'container editor-main' : 'container narrow-main'}>
        {step === 1 && <DetailsStep details={details} onChange={setDetails} onNext={() => goStep(2)} />}
        {step === 2 && (
          <SourcesStep
            sources={sources}
            setSources={setSources}
            settings={settings}
            aiStatus={aiStatus}
            onToast={showToast}
            onBack={() => goStep(1)}
            onNext={() => goStep(3)}
            onLoadSample={handleLoadSample}
            onOpenSettings={() => setShowSettings(true)}
          />
        )}
        {step === 3 && (
          <EditorStep
            doc={doc}
            setDoc={setDoc}
            details={details}
            sources={sources}
            settings={settings}
            aiStatus={aiStatus}
            onBack={() => goStep(2)}
            onOpenGenerate={() => setShowGenerate(true)}
            onOpenRefine={() => setShowRefine(true)}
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

      {showSettings && (
        <SettingsModal open settings={settings} aiStatus={aiStatus} onClose={() => setShowSettings(false)} onSave={handleSaveSettings} />
      )}
      {showStyle && <StyleGuideModal open onClose={() => setShowStyle(false)} onLoadSample={handleLoadSample} />}
      {showGenerate && (
        <GenerateModal
          open
          details={details}
          sources={sources}
          settings={settings}
          aiStatus={aiStatus}
          doc={doc}
          onClose={() => setShowGenerate(false)}
          onOpenSettings={() => {
            setShowGenerate(false);
            setShowSettings(true);
          }}
          onGenerated={handleGenerated}
        />
      )}
      {showRefine && (
        <RefineModal
          open
          doc={doc}
          settings={settings}
          aiStatus={aiStatus}
          onClose={() => setShowRefine(false)}
          onOpenSettings={() => {
            setShowRefine(false);
            setShowSettings(true);
          }}
          onRefined={handleRefined}
        />
      )}

      {toast && (
        <div className={`toast toast-${toast.kind}`} role="status" aria-live="polite" key={toast.id}>
          {toast.kind === 'success' ? <IconCheck size={16} /> : toast.kind === 'error' ? <IconAlert size={16} /> : <IconInfo size={16} />}
          <span>{toast.text}</span>
          <button type="button" className="toast-close" onClick={() => setToast(null)} aria-label="Dismiss notification">
            <IconX size={14} />
          </button>
        </div>
      )}
    </div>
  );
}
