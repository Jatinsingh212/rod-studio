/** Robustly pull the assistant text out of the various Workers AI response shapes. */
export function extractAiText(res: any): string {
  if (res == null) return '';
  if (typeof res === 'string') return res;
  // Workers AI classic chat shape: { response: "..." }
  if (typeof res.response === 'string' && res.response.trim()) return res.response;
  // OpenAI-compatible chat shape: { choices: [ { message: { content: "..." | [parts] } } ] }
  const choice = res.choices?.[0];
  if (choice) {
    const content = choice.message?.content ?? choice.delta?.content ?? choice.text;
    if (typeof content === 'string' && content.trim()) return content;
    if (Array.isArray(content)) {
      const joined = content
        .map((p: any) => (typeof p === 'string' ? p : p?.text ?? p?.content ?? ''))
        .join('');
      if (joined.trim()) return joined;
    }
  }
  // Responses API shape: { output: [ { content: [ { text } ] } ] }
  if (Array.isArray(res.output)) {
    const joined = res.output
      .flatMap((o: any) => (Array.isArray(o?.content) ? o.content : []))
      .map((c: any) => c?.text ?? c?.content ?? '')
      .join('');
    if (joined.trim()) return joined;
  }
  if (typeof res.result?.response === 'string') return res.result.response;
  if (res.result && res.result !== res) return extractAiText(res.result);
  if (typeof res.text === 'string') return res.text;
  return '';
}

/** True when the model stopped because it hit the output limit. */
export function isTruncated(res: any): boolean {
  const r = res?.result ?? res;
  return r?.choices?.[0]?.finish_reason === 'length';
}

/** Total characters of prompt text accepted per request (the client budgets well below this). */
export const MAX_PROMPT_CHARS = 400_000;
export const MAX_IMAGES = 4;

/** Reject anything the app itself would never send. Returns a message, or null when the request is fine. */
export function validateChat(body: AiChatRequest | null): string | null {
  if (!Array.isArray(body?.messages) || !body.messages.length) return 'messages[] is required.';
  if (body.messages.length > 20) return 'Too many messages.';
  let chars = 0;
  for (const m of body.messages) {
    if (!m || !['system', 'user', 'assistant'].includes(m.role) || typeof m.content !== 'string') return 'Each message needs a role and text content.';
    chars += m.content.length;
  }
  if (chars > MAX_PROMPT_CHARS) return 'The sources are too long for one request. Remove or trim a source and try again.';
  if (body.images !== undefined && (!Array.isArray(body.images) || body.images.length > MAX_IMAGES)) return `Send at most ${MAX_IMAGES} images per request.`;
  if (body.model !== undefined && !/^@cf\/[\w.-]+\/[\w.-]+$/.test(body.model)) return 'Only Workers AI models (@cf/…) can be used here. Pick another provider in Settings for other models.';
  return null;
}

export interface AiChatRequest {
  model?: string;
  messages: { role: 'system' | 'user' | 'assistant'; content: string }[];
  /** Optional images (data URLs) attached to the last user message for vision models. */
  images?: string[];
  maxTokens?: number;
  temperature?: number;
}

/** Build the Workers AI chat payload. Vision images use OpenAI-style content parts. */
export function buildWorkersAiInput(req: AiChatRequest): { model: string; input: any } {
  const model = req.model || '@cf/openai/gpt-oss-120b';
  const messages: any[] = req.messages.map((m) => ({ role: m.role, content: m.content }));
  const images = (req.images || []).filter((u) => typeof u === 'string' && u.startsWith('data:image/'));
  if (images.length) {
    // attach to the last user message
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'user') {
        const parts: any[] = [{ type: 'text', text: String(messages[i].content || '') }];
        for (const url of images) parts.push({ type: 'image_url', image_url: { url } });
        messages[i] = { role: 'user', content: parts };
        break;
      }
    }
  }
  const input: any = {
    messages,
    max_tokens: Math.min(Math.max(req.maxTokens ?? 4096, 256), 16384),
    temperature: req.temperature ?? 0.2,
  };
  return { model, input };
}
