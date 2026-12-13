// The language-model client (docs/10-ai.md): order, fallback, keys, JSON, and that the
// simulation never reaches it. No test touches the network: a fake fetch stands in.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ask, loadAiConfig, readyProviders, parseJsonReply, AiError } from '../src/ai/client.ts';

const config = loadAiConfig();
const KEYS = { OPENROUTER_API_KEY: 'sk-or-secret-1', NANOGPT_API_KEY: 'sk-nano-secret-2' };
const messages = [{ role: 'user' as const, content: 'Say hello.' }];

type Call = { url: string; body: any; auth: string };
function fakeFetch(replies: ((call: Call) => Response | Promise<Response>)[]) {
  const calls: Call[] = [];
  const f = (async (url: string, init: RequestInit) => {
    const call = { url, body: JSON.parse(String(init.body)), auth: String((init.headers as Record<string, string>).Authorization) };
    calls.push(call);
    const next = replies[calls.length - 1];
    if (!next) throw new Error('no more replies');
    return next(call);
  }) as unknown as typeof fetch;
  return { f, calls };
}
const reply = (content: string | null, extra: object = {}) => () =>
  new Response(JSON.stringify({ choices: [{ message: { content }, finish_reason: 'stop' }], usage: { prompt_tokens: 10, completion_tokens: 7, completion_tokens_details: { reasoning_tokens: 3 } }, ...extra }), { status: 200 });

test('the configured model is GLM 5.3 flash, on OpenRouter first and NanoGPT second', () => {
  assert.equal(config.model, 'z-ai/glm-5.3-flash');
  assert.deepEqual(config.order, ['openrouter', 'nanogpt']);
  assert.match(config.providers.openrouter.url, /^https:\/\/openrouter\.ai\/api\/v1\//);
  assert.match(config.providers.nanogpt.url, /^https:\/\/nano-gpt\.com\/api\/v1\//);
});

test('asks the first provider with a key, with the model, the key and low reasoning', async () => {
  const { f, calls } = fakeFetch([reply('Hello, stranger.')]);
  const r = await ask({ messages, env: KEYS, fetch: f, config });
  assert.equal(r.text, 'Hello, stranger.');
  assert.equal(r.provider, 'openrouter');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, config.providers.openrouter.url);
  assert.equal(calls[0].auth, 'Bearer sk-or-secret-1');
  assert.equal(calls[0].body.model, 'z-ai/glm-5.3-flash');
  assert.deepEqual(calls[0].body.reasoning, { effort: config.reasoningEffort });
  assert.deepEqual(r.usage, { prompt: 10, completion: 7, reasoning: 3 });
});

test('falls back to the next provider when one fails, and says why', async () => {
  const { f, calls } = fakeFetch([() => new Response('overloaded', { status: 503 }), reply('Hello from the second.')]);
  const r = await ask({ messages, env: KEYS, fetch: f, config });
  assert.equal(r.provider, 'nanogpt');
  assert.equal(calls[1].auth, 'Bearer sk-nano-secret-2');
  assert.equal(r.attempts.length, 2);
  assert.equal(r.attempts[0].ok, false);
  assert.equal(r.attempts[0].status, 503);
});

test('an empty reply (every token spent thinking) counts as a failure', async () => {
  const { f } = fakeFetch([() => new Response(JSON.stringify({ choices: [{ message: { content: '' }, finish_reason: 'length' }] }), { status: 200 }), reply('Now I speak.')]);
  const r = await ask({ messages, env: KEYS, fetch: f, config });
  assert.equal(r.provider, 'nanogpt');
  assert.match(r.attempts[0].error!, /used every token/);
});

test('a provider that does not answer in time is left for the next', async () => {
  const quick = { ...config, timeoutSeconds: 0.05 };
  const { f } = fakeFetch([reply('I was waiting.')]);
  const slow = (async (url: string, init: RequestInit) => {
    if (url === config.providers.openrouter.url) return new Promise<Response>((_, reject) => init.signal!.addEventListener('abort', () => reject(new Error('aborted'))));
    return f(url, init);
  }) as unknown as typeof fetch;
  const r = await ask({ messages, env: KEYS, fetch: slow, config: quick });
  assert.equal(r.provider, 'nanogpt');
  assert.match(r.attempts[0].error!, /no answer within/);
});

test('without a key it never touches the network, and names the keys to set', async () => {
  const { f, calls } = fakeFetch([]);
  await assert.rejects(ask({ messages, env: {}, fetch: f, config }), (e: unknown) => e instanceof AiError && /OPENROUTER_API_KEY or NANOGPT_API_KEY/.test((e as Error).message));
  assert.equal(calls.length, 0);
});

test('only the providers with a key are asked; AI_PROVIDER and AI_MODEL override', async () => {
  assert.deepEqual(readyProviders(config, { NANOGPT_API_KEY: 'x' }), ['nanogpt']);
  assert.deepEqual(readyProviders(config, { ...KEYS, AI_PROVIDER: 'nanogpt' }), ['nanogpt']);
  const { f, calls } = fakeFetch([reply('ok')]);
  await ask({ messages, env: { ...KEYS, AI_MODEL: 'z-ai/glm-5.3-flash:other' }, fetch: f, config, provider: 'nanogpt' });
  assert.equal(calls[0].url, config.providers.nanogpt.url);
  assert.equal(calls[0].body.model, 'z-ai/glm-5.3-flash:other');
});

test('a key never appears in an error, even when a server echoes it back', async () => {
  const echo = (c: Call) => new Response(`bad key ${c.auth}`, { status: 401 });
  const { f } = fakeFetch([echo, echo]);
  await assert.rejects(ask({ messages, env: KEYS, fetch: f, config }), (e: unknown) => {
    const all = (e as Error).message + JSON.stringify((e as AiError).attempts);
    return !all.includes('sk-or-secret-1') && !all.includes('sk-nano-secret-2') && all.includes('[key]');
  });
});

test('JSON replies: asked for, parsed through code fences, and refused when unreadable', async () => {
  assert.deepEqual(parseJsonReply('```json\n{"line":"Hello."}\n```'), { line: 'Hello.' });
  assert.deepEqual(parseJsonReply('Here: {"tone":"wary"} done'), { tone: 'wary' });
  const { f, calls } = fakeFetch([reply('not json at all'), reply('{"speaker":"a hermit","line":"Leave.","tone":"curt"}')]);
  const r = await ask({ messages, env: KEYS, fetch: f, config, json: true });
  assert.deepEqual(calls[0].body.response_format, { type: 'json_object' });
  assert.equal(r.provider, 'nanogpt');
  assert.deepEqual(r.json, { speaker: 'a hermit', line: 'Leave.', tone: 'curt' });
});

test('the simulation never imports the language-model client', () => {
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(ts|mjs)$/.test(name)) files.push(p);
    }
  };
  walk(new URL('../src/sim', import.meta.url).pathname);
  const offenders = files.filter((p) => /from ['"][^'"]*\/ai\//.test(readFileSync(p, 'utf8')));
  assert.deepEqual(offenders, []);
});
