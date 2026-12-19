// The one door to a language model (docs/10-ai.md).
//
// Owner: "AI keys are for dialogue (and a few cases to be decided)." The simulation decides
// everything; a model only puts what was decided into words. So nothing in src/sim imports
// this file (tests/ai.test.ts checks), and nothing a model says is fed back into the world.
//
// Two providers speak the same OpenAI-style chat API: OpenRouter and NanoGPT. The client tries
// them in the order data/ai.json gives, skips any without a key, and goes on to the next when
// one fails (no answer in time, an error, an empty or unreadable reply). Keys come only from
// the environment and never appear in an error or a log.

import aiConfig from '../../data/ai.json' with { type: 'json' };

export type ProviderId = 'openrouter' | 'nanogpt';

export interface Provider {
  name: string;
  url: string;
  keyEnv: string;
  /** This provider's name for the model, if it differs from the shared one. */
  model?: string;
}

export interface AiConfig {
  model: string;
  order: ProviderId[];
  providers: Record<ProviderId, Provider>;
  /** How hard the model thinks before it answers: GLM 5.3 always thinks, and at the default it can spend every token on it. */
  reasoningEffort: string;
  maxTokens: number;
  temperaturePercent: number;
  timeoutSeconds: number;
  /** Long prose written once per world: the world scroll and the house's story (src/ai/writing.ts). */
  writing?: WritingConfig;
}

/** The model and settings for long prose; any field left out falls back to the dialogue's. */
export interface WritingConfig {
  model?: string;
  /** A provider's own name for that model, if it differs. */
  models?: Partial<Record<ProviderId, string>>;
  /** OpenRouter's provider routing (sort, quantizations, fallbacks), sent as `provider`. */
  openrouterProvider?: Record<string, unknown>;
  reasoningEffort?: string;
  /** A provider's own thinking setting, where it will not take the shared one. */
  reasoningEfforts?: Partial<Record<ProviderId, string>>;
  maxTokens: number;
  temperaturePercent: number;
  timeoutSeconds: number;
  /** How many times to ask when a reply strays from the facts (1: once only). */
  tries?: number;
  /** What the house's story does differently from the world scroll (a longer, dearer text). */
  story?: Partial<Omit<WritingConfig, 'story'>>;
}

export interface Message {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface AskOptions {
  messages: Message[];
  /** Ask for one JSON object, and count a reply that does not parse as a failure. */
  json?: boolean;
  maxTokens?: number;
  temperaturePercent?: number;
  /** Only this provider, with no fallback. */
  provider?: ProviderId;
  model?: string;
  /** A provider's own name for the model, over `model`. */
  models?: Partial<Record<ProviderId, string>>;
  reasoningEffort?: string;
  /** Fields added to the request for one provider (OpenRouter's `provider` routing, say). */
  extra?: Partial<Record<ProviderId, Record<string, unknown>>>;
  config?: AiConfig;
  /** Where keys and overrides are read from; the process environment by default. */
  env?: Record<string, string | undefined>;
  /** For tests: a stand-in for the network. */
  fetch?: typeof fetch;
}

export interface Attempt {
  provider: ProviderId;
  ok: boolean;
  ms: number;
  status?: number;
  error?: string;
}

export interface AskResult {
  text: string;
  /** The parsed object, when `json` was asked for. */
  json?: unknown;
  provider: ProviderId;
  model: string;
  ms: number;
  /** Tokens; and what it cost in US dollars, where the provider says (OpenRouter, when asked with `usage: { include: true }`). */
  usage: { prompt: number; completion: number; reasoning: number; cost?: number } | null;
  /** The provider's own provider: who OpenRouter routed the call to. */
  servedBy?: string;
  attempts: Attempt[];
}

export class AiError extends Error {
  attempts: Attempt[];
  constructor(message: string, attempts: Attempt[]) {
    super(message);
    this.name = 'AiError';
    this.attempts = attempts;
  }
}

/** A fresh copy each call, so a caller that changes it changes no one else's. A JSON import, not a file read, so it loads in a browser too. */
export function loadAiConfig(): AiConfig {
  return JSON.parse(JSON.stringify(aiConfig)) as AiConfig;
}

const processEnv = (): Record<string, string | undefined> => (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};

/**
 * The providers that can be asked, in order: those with a key. `AI_PROVIDER` in the
 * environment (or the `only` argument) narrows it to one.
 */
export function readyProviders(config: AiConfig, env: Record<string, string | undefined> = processEnv(), only?: ProviderId): ProviderId[] {
  const pick = only ?? (env.AI_PROVIDER as ProviderId | undefined);
  const order = pick ? config.order.filter((id) => id === pick) : config.order;
  return order.filter((id) => config.providers[id] && !!env[config.providers[id].keyEnv]);
}

/** Take the JSON object out of a reply, even if the model wrapped it in a code fence or a sentence. */
export function parseJsonReply(text: string): unknown {
  const s = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try {
    return JSON.parse(s);
  } catch {
    const a = s.indexOf('{');
    const b = s.lastIndexOf('}');
    if (a < 0 || b <= a) throw new Error('no JSON object in the reply');
    return JSON.parse(s.slice(a, b + 1));
  }
}

/** Never let a key out: replace it wherever it appears. */
const redact = (text: string, key: string) => (key ? text.split(key).join('[key]') : text);

export async function ask(o: AskOptions): Promise<AskResult> {
  const config = o.config ?? loadAiConfig();
  const env = o.env ?? processEnv();
  const doFetch = o.fetch ?? fetch;
  const ids = readyProviders(config, env, o.provider);
  if (!ids.length) {
    const names = (o.provider ? [o.provider] : config.order).map((id) => config.providers[id]?.keyEnv).filter(Boolean);
    throw new AiError(`No key for a language model. Set ${names.join(' or ')} in the environment or in .env.`, []);
  }
  const attempts: Attempt[] = [];
  for (const id of ids) {
    const p = config.providers[id];
    const key = env[p.keyEnv] ?? '';
    const model = o.models?.[id] ?? o.model ?? env.AI_MODEL ?? p.model ?? config.model;
    const body: Record<string, unknown> = {
      model,
      messages: o.messages,
      max_tokens: o.maxTokens ?? config.maxTokens,
      temperature: (o.temperaturePercent ?? config.temperaturePercent) / 100,
      reasoning: { effort: o.reasoningEffort ?? config.reasoningEffort },
      ...o.extra?.[id],
    };
    if (o.json) body.response_format = { type: 'json_object' };
    const started = Date.now();
    const timer = new AbortController();
    const clock = setTimeout(() => timer.abort(), config.timeoutSeconds * 1000);
    const fail = (error: string, status?: number) => attempts.push({ provider: id, ok: false, ms: Date.now() - started, status, error: redact(error, key).slice(0, 300) });
    try {
      const res = await doFetch(p.url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: timer.signal,
      });
      const raw = await res.text();
      if (!res.ok) {
        fail(`${p.name} answered ${res.status}: ${raw}`, res.status);
        continue;
      }
      const data = JSON.parse(raw) as {
        choices?: { message?: { content?: string | null }; finish_reason?: string }[];
        usage?: { prompt_tokens?: number; completion_tokens?: number; reasoning_tokens?: number; completion_tokens_details?: { reasoning_tokens?: number }; cost?: number };
        provider?: string;
      };
      const choice = data.choices?.[0];
      const text = (choice?.message?.content ?? '').trim();
      if (!text) {
        fail(choice?.finish_reason === 'length' ? `${p.name}: the model used every token before it answered (raise maxTokens or lower reasoningEffort in data/ai.json)` : `${p.name}: an empty reply`, res.status);
        continue;
      }
      let json: unknown;
      if (o.json) {
        try {
          json = parseJsonReply(text);
        } catch {
          fail(`${p.name}: the reply was not a JSON object`, res.status);
          continue;
        }
      }
      const u = data.usage;
      const ms = Date.now() - started;
      attempts.push({ provider: id, ok: true, ms, status: res.status });
      return {
        text,
        json,
        provider: id,
        model,
        ms,
        usage: u ? { prompt: u.prompt_tokens ?? 0, completion: u.completion_tokens ?? 0, reasoning: u.reasoning_tokens ?? u.completion_tokens_details?.reasoning_tokens ?? 0, ...(typeof u.cost === 'number' ? { cost: u.cost } : {}) } : null,
        ...(typeof data.provider === 'string' ? { servedBy: data.provider } : {}),
        attempts,
      };
    } catch (e) {
      fail(timer.signal.aborted ? `${p.name}: no answer within ${config.timeoutSeconds} seconds` : `${p.name}: ${(e as Error).message}`);
    } finally {
      clearTimeout(clock);
    }
  }
  throw new AiError(`No language model answered: ${attempts.map((a) => a.error).join('; ')}`, attempts);
}
