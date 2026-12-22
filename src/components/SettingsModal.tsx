import { useState } from 'react';
import type { AIStatus, AISettings, ProviderId } from '../../shared/types';
import { PROVIDER_META } from '../../shared/types';
import { callModel } from '../lib/providers';
import { Modal } from './Modal';
import { IconAlert, IconCheck, IconEye, IconEyeOff, IconInfo, IconRefresh } from './icons';

interface SettingsModalProps {
  settings: AISettings;
  aiStatus: AIStatus | null;
  onClose: () => void;
  onSave: (next: AISettings) => void;
}

const PROVIDERS = Object.keys(PROVIDER_META) as ProviderId[];

function tierClass(tierLabel: string): string {
  if (/free/i.test(tierLabel)) return 'tier-free';
  if (/paid|pay/i.test(tierLabel)) return 'tier-paid';
  return 'tier-varies';
}

export function SettingsModal({ settings, aiStatus, onClose, onSave }: SettingsModalProps) {
  const [draft, setDraft] = useState<AISettings>({ ...settings });
  const [showKey, setShowKey] = useState(false);
  const [test, setTest] = useState<{ status: 'idle' | 'testing' | 'ok' | 'fail'; msg: string }>({ status: 'idle', msg: '' });

  const meta = PROVIDER_META[draft.provider];
  const isWorkers = draft.provider === 'workers-ai';
  const textDefault = isWorkers ? aiStatus?.defaultTextModel || meta.defaultModel : meta.defaultModel;
  const visionDefault = isWorkers
    ? aiStatus?.defaultVisionModel || meta.defaultVisionModel || ''
    : draft.provider === 'custom'
      ? ''
      : meta.defaultVisionModel || '';

  const changeProvider = (provider: ProviderId) => {
    const m = PROVIDER_META[provider];
    // Each provider keeps its own key, so switching never sends one provider's key to another.
    setDraft((d) => ({
      ...d,
      provider,
      keys: { ...d.keys, [d.provider]: d.apiKey.trim() },
      apiKey: d.keys?.[provider] || '',
      model: provider === 'workers-ai' ? '' : m.defaultModel,
      visionModel: provider === 'workers-ai' ? '' : m.defaultVisionModel || '',
    }));
    setTest({ status: 'idle', msg: '' });
  };

  const resetModels = () => {
    setDraft((d) => ({ ...d, model: isWorkers ? '' : meta.defaultModel, visionModel: isWorkers ? '' : meta.defaultVisionModel || '' }));
    setTest({ status: 'idle', msg: '' });
  };

  const handleTest = async () => {
    setTest({ status: 'testing', msg: 'Contacting the provider…' });
    try {
      const res = await callModel(draft, aiStatus, {
        system: 'You are a connection test for a document drafting tool.',
        user: 'Reply with the single word: OK',
        maxTokens: 512,
        temperature: 0,
      });
      setTest({ status: 'ok', msg: `Connected — ${res.model} replied “${res.text.trim().replace(/\s+/g, ' ').slice(0, 60)}”` });
    } catch (e: any) {
      setTest({ status: 'fail', msg: e?.message || 'Connection failed.' });
    }
  };

  const handleSave = () => {
    onSave({
      provider: draft.provider,
      apiKey: (draft.apiKey || '').trim(),
      model: (draft.model || '').trim(),
      visionModel: (draft.visionModel || '').trim(),
      baseUrl: (draft.baseUrl || '').trim(),
      keys: { ...draft.keys, [draft.provider]: (draft.apiKey || '').trim() },
    });
  };

  const testing = test.status === 'testing';

  return (
    <Modal
      title="AI settings"
      subtitle="Choose the provider that drafts and transcribes for you."
      onClose={onClose}
      busy={testing}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={testing}>
            Cancel
          </button>
          <button type="button" className="btn btn-secondary" onClick={handleTest} disabled={testing}>
            {testing && <span className="spinner xs" />}
            {testing ? 'Testing…' : 'Test connection'}
          </button>
          <div className="grow" />
          <button type="button" className="btn btn-primary" onClick={handleSave} disabled={testing}>
            Save
          </button>
        </>
      }
    >
      {aiStatus ? (
        aiStatus.workersAI ? (
          <div className="note note-ok">
            <IconCheck size={15} />
            <div>Built-in Workers AI is active on this deployment ({aiStatus.runtime}) — no API key needed.</div>
          </div>
        ) : (
          <div className="note note-muted">
            <IconInfo size={15} />
            <div>
              Built-in Workers AI is not available on this deployment ({aiStatus.runtime}). Add your own provider key
              below, or use “Compose offline”.
            </div>
          </div>
        )
      ) : (
        <div className="note note-muted">
          <IconInfo size={15} />
          <div>Could not check the server&apos;s AI status. You can still configure a provider below.</div>
        </div>
      )}

      <div className="field">
        <label htmlFor="s-provider">Provider</label>
        <select
          id="s-provider"
          className="input select"
          value={draft.provider}
          onChange={(e) => changeProvider(e.target.value as ProviderId)}
        >
          {PROVIDERS.map((p) => (
            <option key={p} value={p}>
              {PROVIDER_META[p].label}
              {p === 'workers-ai' && aiStatus?.workersAI ? ' — active' : ''}
            </option>
          ))}
        </select>
        <div className="provider-meta">
          <span className={`tier ${tierClass(meta.tierLabel)}`}>{meta.tierLabel}</span>
          <p>{meta.pricing}</p>
        </div>
      </div>

      {!isWorkers && (
        <div className="field">
          <label htmlFor="s-key">
            API key {draft.provider === 'custom' && <span className="opt">optional for local servers</span>}
          </label>
          <div className="key-wrap">
            <input
              id="s-key"
              className="input"
              type={showKey ? 'text' : 'password'}
              value={draft.apiKey}
              onChange={(e) => setDraft((d) => ({ ...d, apiKey: e.target.value }))}
              placeholder={meta.keyPlaceholder || 'API key'}
              autoComplete="off"
              spellCheck={false}
            />
            <button
              type="button"
              className="icon-btn key-toggle"
              onClick={() => setShowKey((v) => !v)}
              aria-label={showKey ? 'Hide API key' : 'Show API key'}
              title={showKey ? 'Hide key' : 'Show key'}
            >
              {showKey ? <IconEyeOff size={16} /> : <IconEye size={16} />}
            </button>
          </div>
          <span className="hint">{meta.keyHint}</span>
        </div>
      )}

      {meta.needsBaseUrl && (
        <div className="field">
          <label htmlFor="s-base">Base URL</label>
          <input
            id="s-base"
            className="input"
            value={draft.baseUrl || ''}
            onChange={(e) => setDraft((d) => ({ ...d, baseUrl: e.target.value }))}
            placeholder="https://api.together.xyz/v1"
            spellCheck={false}
          />
          <span className="hint">OpenAI-compatible endpoint — Together, Fireworks, Ollama, LM Studio, vLLM…</span>
        </div>
      )}

      <div className="settings-models">
        <div className="field">
          <label htmlFor="s-model">Text model</label>
          <input
            id="s-model"
            className="input"
            value={draft.model}
            onChange={(e) => setDraft((d) => ({ ...d, model: e.target.value }))}
            placeholder={textDefault || 'Model name'}
            spellCheck={false}
          />
          <span className="hint">Blank uses {textDefault}.</span>
        </div>
        <div className="field">
          <label htmlFor="s-vmodel">Vision model</label>
          <input
            id="s-vmodel"
            className="input"
            value={draft.visionModel || ''}
            onChange={(e) => setDraft((d) => ({ ...d, visionModel: e.target.value }))}
            placeholder={visionDefault || (draft.provider === 'custom' ? 'Vision-capable model' : 'Model name')}
            spellCheck={false}
          />
          <span className="hint">
            {visionDefault
              ? `Blank uses ${visionDefault}.`
              : 'Optional. Needed to transcribe photos and scanned PDFs.'}
          </span>
        </div>
        <button type="button" className="link-btn" onClick={resetModels}>
          <IconRefresh size={13} /> Reset to provider defaults
        </button>
      </div>

      {test.status !== 'idle' && (
        <div className={`note ${test.status === 'ok' ? 'note-ok' : test.status === 'fail' ? 'note-error' : 'note-muted'}`} role="status">
          {test.status === 'ok' ? <IconCheck size={15} /> : test.status === 'fail' ? <IconAlert size={15} /> : <span className="spinner xs" />}
          <div>{test.status === 'testing' ? test.msg : test.status === 'ok' ? test.msg : `Connection failed: ${test.msg}`}</div>
        </div>
      )}

      <p className="privacy-note">
        Keys are stored in this browser only and sent directly to the provider. Workers AI calls go through this
        deployment.
      </p>
    </Modal>
  );
}
