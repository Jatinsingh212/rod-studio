import type { AIStatus, ChatMessage, ExtractResponseFile, RodDoc } from '../../shared/types';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function readError(res: Response): Promise<string> {
  try {
    const ct = res.headers.get('content-type') || '';
    if (ct.includes('application/json')) {
      const data: any = await res.json();
      return data?.error || data?.message || `Request failed (${res.status})`;
    }
    const text = await res.text();
    return text.slice(0, 240) || `Request failed (${res.status})`;
  } catch {
    return `Request failed (${res.status})`;
  }
}

/** Thin client for the ROD Studio API (Cloudflare Workers). */
export const api = {
  async aiStatus(): Promise<AIStatus> {
    const res = await fetch('/api/ai/status', { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new ApiError(await readError(res), res.status);
    return (await res.json()) as AIStatus;
  },

  /** Extract the text of one file. Files go up one at a time so a large or broken one cannot sink the rest. */
  async extract(file: File): Promise<ExtractResponseFile> {
    const form = new FormData();
    form.append('files', file, file.name);
    const res = await fetch('/api/extract', { method: 'POST', body: form });
    if (!res.ok) throw new ApiError(await readError(res), res.status);
    const data: any = await res.json();
    const first = data?.files?.[0];
    if (!first) throw new ApiError('The server returned no text for this file.', 502);
    return first as ExtractResponseFile;
  },

  async exportDoc(kind: 'docx' | 'pdf', doc: RodDoc): Promise<{ blob: Blob; filename: string }> {
    const res = await fetch(`/api/export/${kind}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ doc }),
    });
    if (!res.ok) throw new ApiError(await readError(res), res.status);
    const cd = res.headers.get('content-disposition') || '';
    let filename = kind === 'pdf' ? 'Record of Discussion.pdf' : 'Record of Discussion.docx';
    const star = /filename\*=UTF-8''([^;]+)/i.exec(cd);
    const plain = /filename="([^"]+)"/i.exec(cd);
    if (star) {
      try {
        filename = decodeURIComponent(star[1]);
      } catch {
        /* keep fallback */
      }
    } else if (plain) {
      filename = plain[1];
    }
    return { blob: await res.blob(), filename };
  },

  async workersChat(req: {
    model?: string;
    messages: ChatMessage[];
    images?: string[];
    maxTokens?: number;
    temperature?: number;
  }, signal?: AbortSignal): Promise<{ text: string; model: string; truncated?: boolean }> {
    const res = await fetch('/api/ai/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
      signal,
    });
    if (!res.ok) throw new ApiError(await readError(res), res.status);
    return (await res.json()) as { text: string; model: string; truncated?: boolean };
  },
};

/** Trigger a browser download for a Blob. */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
