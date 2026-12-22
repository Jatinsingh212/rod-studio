import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AISettings, ProviderId } from '../shared/types';
import { callModel, TruncatedError } from '../src/lib/providers';
import { DEFAULT_SETTINGS } from '../src/lib/storage';

/** Capture the outgoing request and answer with a canned reply. */
async function send(provider: ProviderId, reply: unknown, over: Partial<AISettings> = {}) {
  let seen: { url: string; headers: Record<string, string>; body: any } | undefined;
  const real = globalThis.fetch;
  globalThis.fetch = (async (url: string, init: any) => {
    seen = { url: String(url), headers: init.headers, body: JSON.parse(init.body) };
    return new Response(JSON.stringify(reply));
  }) as typeof fetch;
  try {
    const result = await callModel({ ...DEFAULT_SETTINGS, provider, apiKey: 'KEY-1', ...over }, null, { system: 's', user: 'u', json: true, maxTokens: 1000, temperature: 0.2 });
    return { ...seen!, result };
  } finally {
    globalThis.fetch = real;
  }
}
const openai = (finish_reason: string) => ({ choices: [{ message: { content: 'OK' }, finish_reason }] });

test('Gemini keys are sent in a header, never in the URL', async () => {
  const r = await send('gemini', { candidates: [{ content: { parts: [{ text: 'OK' }] } }] });
  assert.doesNotMatch(r.url, /KEY-1|key=/);
  assert.equal(r.headers['x-goog-api-key'], 'KEY-1');
});

test('Claude requests omit sampling parameters and leave room for thinking', async () => {
  const r = await send('anthropic', { content: [{ type: 'text', text: 'OK' }], stop_reason: 'end_turn' });
  assert.equal(r.body.model, 'claude-sonnet-5-6');
  assert.ok(!('temperature' in r.body));
  assert.ok(r.body.max_tokens > 1000);
});

test('temperature is omitted for OpenAI reasoning models only', async () => {
  assert.ok(!('temperature' in (await send('openai', openai('stop'))).body));
  assert.equal((await send('openai', openai('stop'), { model: 'gpt-4.1' })).body.temperature, 0.2);
});

test('a cut-off JSON reply raises a clear error', async () => {
  await assert.rejects(send('openrouter', openai('length')), TruncatedError);
  await assert.rejects(send('anthropic', { content: [{ type: 'text', text: '{' }], stop_reason: 'max_tokens' }), TruncatedError);
});
