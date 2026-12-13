// Is a language model reachable? Asks each provider that has a key for one short line,
// and says which answered, how fast, and at what cost in tokens (docs/10-ai.md).
//
//   npm run ai:check                          every provider with a key
//   npm run ai:check -- --provider nanogpt    only one
//   npm run ai:check -- --say "Greet a stranger at the gate."
//
// Keys come from the environment, or from a .env file at the top of the repository.

import { existsSync } from 'node:fs';
import { ask, loadAiConfig, readyProviders, AiError, type ProviderId } from './client.ts';

const envFile = new URL('../../.env', import.meta.url);
if (existsSync(envFile)) process.loadEnvFile(envFile);

const args = process.argv.slice(2);
const value = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const config = loadAiConfig();
const only = value('provider') as ProviderId | undefined;
const say = value('say') ?? 'An old hermit greets a stranger at the door of his hut.';

const ready = readyProviders(config, process.env, only);
console.log(`\n## Language model check\n\nModel: \`${process.env.AI_MODEL ?? config.model}\`. Order: ${config.order.map((id) => config.providers[id].name).join(', then ')}.\n`);
if (!ready.length) {
  const names = (only ? [only] : config.order).map((id) => config.providers[id].keyEnv);
  console.log(`No key found. Set ${names.join(' or ')} in the environment or in a .env file at the top of the repository, then run this again.\n`);
  process.exit(1);
}

const messages = [
  { role: 'system' as const, content: 'You voice one person in a story. Reply with one JSON object only: {"speaker": string, "line": string, "tone": one word}. The line is one short sentence.' },
  { role: 'user' as const, content: say },
];
let worked = 0;
console.log('| Provider | Result | Time | Tokens (prompt / reply / thinking) | Line |');
console.log('|---|---|---|---|---|');
for (const id of ready) {
  try {
    const r = await ask({ messages, json: true, provider: id, config });
    const j = r.json as { line?: string; tone?: string };
    worked++;
    const u = r.usage ? `${r.usage.prompt} / ${r.usage.completion} / ${r.usage.reasoning}` : '?';
    console.log(`| ${config.providers[id].name} | answered | ${(r.ms / 1000).toFixed(1)} s | ${u} | ${j.line ?? r.text} (${j.tone ?? '?'}) |`);
  } catch (e) {
    const why = e instanceof AiError ? e.attempts.map((a) => a.error).join('; ') : (e as Error).message;
    console.log(`| ${config.providers[id].name} | failed | | | ${why.replace(/\|/g, '/')} |`);
  }
}
console.log(`\n${worked} of ${ready.length} answered.\n`);
process.exit(worked ? 0 : 1);
