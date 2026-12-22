import type { AIStatus, AISettings, ChatMessage, ProviderId } from '../../shared/types';
import { PROVIDER_META } from '../../shared/types';
import { api } from './api';

export interface CallOptions {
  system: string;
  user: string;
  /** Data URLs of images (for vision models). */
  images?: string[];
  maxTokens?: number;
  temperature?: number;
  /** Ask the provider for a JSON response where supported. */
  json?: boolean;
  /** Cancels the request when aborted. */
  signal?: AbortSignal;
}

/** Thrown when the model ran out of output room, so callers can explain rather than retry blindly. */
export class TruncatedError extends Error {
  constructor() {
    super('The model ran out of room before finishing. Remove a source, or choose a model with a larger output limit in Settings.');
    this.name = 'TruncatedError';
  }
}

/** True when the user cancelled the request. */
export function isAbort(e: unknown): boolean {
  return (e as { name?: string } | null)?.name === 'AbortError';
}

/** OpenAI reasoning models reject a custom temperature and spend part of the output budget on thinking. */
function isOpenAiReasoning(model: string): boolean {
  return /^(?:gpt-(?:[5-9]|\d{2})|o\d)/i.test(model);
}

export interface CallResult {
  text: string;
  model: string;
  provider: ProviderId;
}

/** Split a `data:<mime>;base64,<data>` URL into its parts. */
export function parseDataUrl(dataUrl: string): { mime: string; data: string } {
  const m = /^data:([^;,]+)(?:;[^,]*)?;base64,(.*)$/s.exec(dataUrl || '');
  if (!m) return { mime: 'image/jpeg', data: '' };
  return { mime: m[1], data: m[2] };
}

/** Resolve the model name to send for the current provider (text or vision). */
export function effectiveModel(settings: AISettings, aiStatus: AIStatus | null, vision = false): string {
  const meta = PROVIDER_META[settings.provider];
  if (vision) {
    if (settings.visionModel?.trim()) return settings.visionModel.trim();
    if (settings.provider === 'workers-ai') return aiStatus?.defaultVisionModel || meta.defaultVisionModel || '';
    if (settings.provider === 'custom') return settings.model.trim();
    return meta.defaultVisionModel || settings.model.trim() || meta.defaultModel;
  }
  if (settings.provider === 'workers-ai') {
    return settings.model.trim() || aiStatus?.defaultTextModel || meta.defaultModel;
  }
  return settings.model.trim() || meta.defaultModel;
}

export function providerReady(settings: AISettings, aiStatus: AIStatus | null): { ok: boolean; reason?: string } {
  const meta = PROVIDER_META[settings.provider];
  if (!meta) return { ok: false, reason: 'Unknown AI provider.' };
  if (settings.provider === 'workers-ai') {
    if (!aiStatus) return { ok: false, reason: 'Could not reach the server to check Workers AI status.' };
    if (!aiStatus.workersAI) {
      return {
        ok: false,
        reason:
          'Built-in Workers AI is only available on the Cloudflare deployment. Add a Groq, Gemini, OpenAI, Anthropic, OpenRouter or custom key in Settings, or use “Compose offline”.',
      };
    }
    return { ok: true };
  }
  if (meta.needsKey && !settings.apiKey.trim()) {
    return { ok: false, reason: `${meta.label} needs an API key. Add it in Settings.` };
  }
  if (meta.needsBaseUrl && !settings.baseUrl?.trim()) {
    return { ok: false, reason: 'The custom provider needs a Base URL, e.g. https://api.together.xyz/v1' };
  }
  return { ok: true };
}

export function visionReady(settings: AISettings, aiStatus: AIStatus | null): { ok: boolean; reason?: string } {
  const r = providerReady(settings, aiStatus);
  if (!r.ok) return r;
  if (!effectiveModel(settings, aiStatus, true)) {
    return { ok: false, reason: 'No vision-capable model is configured. Set a vision model in Settings.' };
  }
  return { ok: true };
}

type Json = Record<string, string>;

/** Extra output tokens allowed for models that think before answering. */
const THINKING_ROOM = 8000;

async function postJson(url: string, headers: Json, body: unknown, signal?: AbortSignal): Promise<any> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal,
    });
  } catch (e: any) {
    if (isAbort(e)) throw e;
    const msg = String(e?.message || e || '');
    if (/failed to fetch|networkerror|load failed/i.test(msg)) {
      throw new Error(
        'Network error — the AI provider could not be reached. Check your internet connection, the API key restrictions (browser/CORS), or try another provider.',
      );
    }
    throw new Error(msg || 'Network error');
  }
  const raw = await res.text();
  let data: any = null;
  try {
    data = raw ? JSON.parse(raw) : null;
  } catch {
    data = null;
  }
  if (!res.ok) {
    const err = data?.error;
    const rawMsg =
      (typeof err === 'string' ? err : err?.message) ||
      data?.message ||
      data?.errors?.[0]?.message ||
      (raw ? raw.slice(0, 300) : '') ||
      `Request failed (${res.status})`;
    let msg: string = typeof rawMsg === 'string' ? rawMsg : JSON.stringify(rawMsg);
    // Make rate-limit and request-size failures actionable.
    if (res.status === 429 && !/wait|rate limit|try again/i.test(msg)) {
      msg += ' Rate limit reached — wait a minute and try again.';
    }
    if ((res.status === 413 || /tokens per minute|\bTPM\b|too large/i.test(msg)) && !/shorten the sources/i.test(msg)) {
      msg += ' Shorten the sources, wait a minute, or switch provider in Settings.';
    }
    throw new Error(msg);
  }
  if (data == null) throw new Error('The provider returned an empty or non-JSON response.');
  return data;
}

function openAiUserContent(text: string, images?: string[]): unknown {
  if (!images?.length) return text;
  return [
    { type: 'text', text },
    ...images.map((url) => ({ type: 'image_url', image_url: { url } })),
  ];
}

function extractOpenAiText(data: any): string {
  const choice = data?.choices?.[0];
  const content = choice?.message?.content ?? choice?.text ?? '';
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((p: any) => (typeof p === 'string' ? p : p?.text ?? p?.content ?? ''))
      .join('');
  }
  return '';
}

/** Call the configured AI provider (from the browser for third-party providers, via the server for Workers AI). */
export async function callModel(settings: AISettings, aiStatus: AIStatus | null, opts: CallOptions): Promise<CallResult> {
  const ready = providerReady(settings, aiStatus);
  if (!ready.ok) throw new Error(ready.reason || 'The AI provider is not configured.');
  const images = (opts.images || []).filter((u) => typeof u === 'string' && u.startsWith('data:image/'));
  const hasImages = images.length > 0;
  const provider = settings.provider;
  const model = effectiveModel(settings, aiStatus, hasImages);
  const requestedMax = opts.maxTokens ?? 8192;
  // Groq's free tier allows 8K tokens per minute (prompt + completion budget), so keep completion room modest.
  const maxTokens = provider === 'groq' ? Math.min(requestedMax, 3200) : requestedMax;
  // Groq's GPT-OSS models recommend 0.5–0.7 for stable output; vision (Qwen) runs without reasoning tokens at default effort.
  const temperature = provider === 'groq' && !hasImages ? Math.max(opts.temperature ?? 0.5, 0.5) : (opts.temperature ?? 0.2);

  if (provider === 'workers-ai') {
    const messages: ChatMessage[] = [
      { role: 'system', content: opts.system },
      { role: 'user', content: opts.user },
    ];
    const res = await api.workersChat({ model, messages, images: hasImages ? images : undefined, maxTokens, temperature }, opts.signal);
    const text = (res.text || '').trim();
    if (res.truncated && opts.json) throw new TruncatedError();
    if (!text) throw new Error('Workers AI returned an empty response. Try again or switch provider in Settings.');
    return { text, model: res.model || model, provider };
  }

  if (provider === 'gemini') {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const parts: any[] = [{ text: opts.user }];
    for (const img of images) {
      const { mime, data } = parseDataUrl(img);
      if (data) parts.push({ inline_data: { mime_type: mime, data } });
    }
    const body: any = {
      system_instruction: { parts: [{ text: opts.system }] },
      contents: [{ role: 'user', parts }],
      generationConfig: {
        temperature,
        maxOutputTokens: maxTokens,
        ...(opts.json ? { responseMimeType: 'application/json' } : {}),
      },
    };
    // The key travels in a header: URLs end up in history, logs and proxies.
    const data = await postJson(url, { 'x-goog-api-key': settings.apiKey.trim() }, body, opts.signal);
    const candidate = data?.candidates?.[0];
    if (candidate?.finishReason === 'MAX_TOKENS' && opts.json) throw new TruncatedError();
    const text = (candidate?.content?.parts || [])
      .map((p: any) => (typeof p?.text === 'string' ? p.text : ''))
      .join('')
      .trim();
    if (!text) {
      const reason = candidate?.finishReason || data?.promptFeedback?.blockReason;
      throw new Error(`Gemini returned no text${reason ? ` (${reason})` : ''}. Try again or choose another model in Settings.`);
    }
    return { text, model, provider };
  }

  if (provider === 'openai' || provider === 'groq' || provider === 'openrouter' || provider === 'custom') {
    let url: string;
    const headers: Json = {};
    if (provider === 'openai') {
      url = 'https://api.openai.com/v1/chat/completions';
      headers.Authorization = `Bearer ${settings.apiKey.trim()}`;
    } else if (provider === 'groq') {
      url = 'https://api.groq.com/openai/v1/chat/completions';
      headers.Authorization = `Bearer ${settings.apiKey.trim()}`;
    } else if (provider === 'openrouter') {
      url = 'https://openrouter.ai/api/v1/chat/completions';
      headers.Authorization = `Bearer ${settings.apiKey.trim()}`;
      if (typeof location !== 'undefined') {
        headers['HTTP-Referer'] = location.origin;
        headers['X-Title'] = 'ROD Studio';
      }
    } else {
      const base = (settings.baseUrl || '').trim().replace(/\/+$/, '');
      url = /\/chat\/completions$/i.test(base) ? base : `${base}/chat/completions`;
      if (settings.apiKey.trim()) headers.Authorization = `Bearer ${settings.apiKey.trim()}`;
    }
    const body: any = {
      model,
      messages: [
        { role: 'system', content: opts.system },
        { role: 'user', content: openAiUserContent(opts.user, hasImages ? images : undefined) },
      ],
    };
    const reasoning = provider === 'openai' && isOpenAiReasoning(model);
    if (!reasoning) body.temperature = temperature;
    if (provider === 'openai' || provider === 'groq') body.max_completion_tokens = reasoning ? maxTokens + THINKING_ROOM : maxTokens;
    else body.max_tokens = maxTokens;
    if (provider === 'groq' && /gpt-oss/i.test(model)) {
      // Keep reasoning short so the JSON answer fits inside the free-tier token budget.
      body.reasoning_effort = 'low';
      body.include_reasoning = false;
    }
    if (opts.json && provider !== 'custom') body.response_format = { type: 'json_object' };
    const data = await postJson(url, headers, body, opts.signal);
    if (data?.choices?.[0]?.finish_reason === 'length' && opts.json) throw new TruncatedError();
    const text = extractOpenAiText(data).trim();
    if (!text) throw new Error(`${PROVIDER_META[provider].label} returned an empty response. Try again or switch provider in Settings.`);
    return { text, model, provider };
  }

  // Anthropic
  const content: any[] = [];
  for (const img of images) {
    const { mime, data } = parseDataUrl(img);
    if (data) content.push({ type: 'image', source: { type: 'base64', media_type: mime, data } });
  }
  content.push({ type: 'text', text: opts.user });
  // Current Claude models reject sampling parameters, and their thinking counts towards max_tokens.
  const body = {
    model,
    max_tokens: maxTokens + THINKING_ROOM,
    system: opts.system,
    messages: [{ role: 'user', content }],
  };
  const data = await postJson(
    'https://api.anthropic.com/v1/messages',
    {
      'x-api-key': settings.apiKey.trim(),
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body,
    opts.signal,
  );
  if (data?.stop_reason === 'max_tokens' && opts.json) throw new TruncatedError();
  const text = (data?.content || [])
    .filter((c: any) => c?.type === 'text')
    .map((c: any) => c.text || '')
    .join('')
    .trim();
  if (!text) throw new Error('Claude returned an empty response. Try again or switch provider in Settings.');
  return { text, model, provider };
}
