// Shared data model used by the frontend, the API and the exporters.

export interface RodHeader {
  /** e.g. "Department of Sports" */
  department: string;
  /** e.g. "Ministry of Youth Affairs and Sports" */
  ministry: string;
  /** e.g. "India Sports Expo 2027" */
  event: string;
  /** e.g. "Event Planning and Execution Committee Meeting" */
  committee: string;
  /** Display date, e.g. "8th December 2026" */
  date: string;
  /** e.g. "Virtual Meeting" | "In-person Meeting" | "Hybrid Mode" */
  mode: string;
}

export interface RodParagraph {
  id: string;
  /** Paragraph text. Key topic phrases may be wrapped in **double asterisks** to render bold. */
  text: string;
  /** Optional roman-numeral sub-items (i., ii., iii. ...) rendered under the paragraph. */
  subItems?: string[];
}

export interface Participant {
  sno: number;
  name: string;
  designation: string;
}

export interface RodDoc {
  header: RodHeader;
  paragraphs: RodParagraph[];
  participants: Participant[];
  meta?: {
    generatedBy?: string;
    model?: string;
    sources?: string[];
    createdAt?: string;
    notes?: string;
    /** Sources that were too long to send in full when the draft was generated. */
    trimmed?: { name: string; used: number; total: number }[];
  };
}

export interface MeetingDetails {
  department: string;
  ministry: string;
  event: string;
  committee: string;
  /** ISO date (yyyy-mm-dd) chosen in the form */
  dateISO: string;
  mode: string;
  venue?: string;
  chairName?: string;
  chairDesignation?: string;
  extraInstructions?: string;
}

export type SourceKind = 'pdf' | 'pptx' | 'docx' | 'text' | 'image' | 'unknown';

export interface SourceItem {
  id: string;
  name: string;
  kind: SourceKind;
  /** Extracted or transcribed text. Editable by the user. */
  text: string;
  /** Raw char count reported by the extractor */
  chars?: number;
  pages?: number;
  slides?: number;
  /** True when the server could not extract a text layer (scanned PDF) */
  needsOcr?: boolean;
  /** Object URL for image sources (kept client-side only) */
  previewUrl?: string;
  /** Original file; images and scanned PDFs are also kept in this browser's IndexedDB. */
  file?: Blob;
  status: 'reading' | 'ready' | 'needs-ocr' | 'error' | 'empty';
  error?: string;
  /** True when the source was produced by pasting text */
  pasted?: boolean;
}

export interface ExtractResponseFile {
  name: string;
  kind: SourceKind;
  text: string;
  chars: number;
  pages?: number;
  slides?: number;
  needsOcr?: boolean;
  error?: string;
}

export type ProviderId = 'workers-ai' | 'groq' | 'gemini' | 'openai' | 'anthropic' | 'openrouter' | 'custom';

export interface AISettings {
  provider: ProviderId;
  apiKey: string;
  model: string;
  baseUrl?: string;
  visionModel?: string;
  /** Saved key per provider, so a key is never sent to a provider it does not belong to. */
  keys?: Partial<Record<ProviderId, string>>;
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ImageInput {
  dataUrl: string;
  label?: string;
}

export interface AIStatus {
  workersAI: boolean;
  runtime: string;
  defaultTextModel?: string;
  defaultVisionModel?: string;
}

export const WORKERS_AI_TEXT_MODEL = '@cf/openai/gpt-oss-120b';
export const WORKERS_AI_VISION_MODEL = '@cf/meta/llama-4-scout-17b-16e-instruct';
export const GROQ_TEXT_MODEL = 'openai/gpt-oss-120b';
export const GROQ_VISION_MODEL = 'qwen/qwen3.8-27b';

/** Former defaults that providers have retired (or are about to). Saved settings fall back to the current default. */
export const RETIRED_MODELS = new Set(['claude-sonnet-4-5', 'gpt-4.1-mini']);

export const PROVIDER_META: Record<
  ProviderId,
  {
    label: string;
    shortLabel: string;
    defaultModel: string;
    defaultVisionModel?: string;
    keyHint: string;
    keyPlaceholder?: string;
    /** Short tier label shown next to the provider in Settings. */
    tierLabel: string;
    /** One-line, current pricing note shown under the provider picker. */
    pricing: string;
    needsKey: boolean;
    needsBaseUrl?: boolean;
  }
> = {
  'workers-ai': {
    label: 'Workers AI (built-in)',
    shortLabel: 'Workers AI',
    defaultModel: WORKERS_AI_TEXT_MODEL,
    defaultVisionModel: WORKERS_AI_VISION_MODEL,
    keyHint: 'No API key needed — built into the Cloudflare deployment.',
    tierLabel: 'free daily allowance',
    pricing:
      'Free on Cloudflare Workers: 10,000 Neurons/day (roughly 20–30 drafts). Past that, Cloudflare requires the Workers Paid plan ($0.011 per 1,000 Neurons).',
    needsKey: false,
  },
  groq: {
    label: 'Groq',
    shortLabel: 'Groq',
    defaultModel: GROQ_TEXT_MODEL,
    defaultVisionModel: GROQ_VISION_MODEL,
    keyHint: 'Free key at console.groq.com/keys — no card required.',
    keyPlaceholder: 'gsk_…',
    tierLabel: 'free tier',
    pricing:
      'Free tier: rate-limited (100 requests/day, 8K tokens/minute on GPT-OSS 120B), so ROD Studio trims long inputs for Groq. Paid Developer plan lifts the limits.',
    needsKey: true,
  },
  gemini: {
    label: 'Google Gemini',
    shortLabel: 'Gemini',
    defaultModel: 'gemini-helium',
    defaultVisionModel: 'gemini-helium',
    keyHint: 'Free key at aistudio.google.com/apikey.',
    keyPlaceholder: 'AIza…',
    tierLabel: 'free tier',
    pricing:
      'Free tier available with rate limits (free-tier prompts may be used to improve Google products). Paid tier for higher limits and no training on your data.',
    needsKey: true,
  },
  openai: {
    label: 'OpenAI',
    shortLabel: 'OpenAI',
    defaultModel: 'gpt-6-luna',
    defaultVisionModel: 'gpt-6-luna',
    keyHint: 'platform.openai.com/api-keys.',
    keyPlaceholder: 'sk-…',
    tierLabel: 'paid',
    pricing: 'Paid — billed per token to your OpenAI account. No free tier.',
    needsKey: true,
  },
  anthropic: {
    label: 'Anthropic Claude',
    shortLabel: 'Claude',
    defaultModel: 'claude-sonnet-5-6',
    defaultVisionModel: 'claude-sonnet-5-6',
    keyHint: 'console.anthropic.com → API keys.',
    keyPlaceholder: 'sk-ant-…',
    tierLabel: 'paid',
    pricing: 'Paid — requires prepaid credits on your Anthropic account.',
    needsKey: true,
  },
  openrouter: {
    label: 'OpenRouter',
    shortLabel: 'OpenRouter',
    defaultModel: 'google/gemini-helium',
    defaultVisionModel: 'google/gemini-helium',
    keyHint: 'openrouter.ai/keys — one key for many models.',
    keyPlaceholder: 'sk-or-…',
    tierLabel: 'pay-as-you-go',
    pricing: 'Pay-as-you-go credits for most models; a few models with a “:free” suffix are free but heavily rate-limited.',
    needsKey: true,
  },
  custom: {
    label: 'Custom (OpenAI-compatible)',
    shortLabel: 'Custom AI',
    defaultModel: GROQ_TEXT_MODEL,
    defaultVisionModel: '',
    keyHint: 'Any OpenAI-compatible endpoint: Together, Fireworks, Ollama, LM Studio, vLLM …',
    keyPlaceholder: 'API key (optional for local servers)',
    tierLabel: 'varies',
    pricing: 'Depends on the endpoint you enter — local servers are free; hosted providers bill their own rates.',
    needsKey: true,
    needsBaseUrl: true,
  },
};
