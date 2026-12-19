// The world scroll and the house's story in the language model's words (docs/17 §2.2, §2.4):
// for each seed's starting house, both written side by side, as the app does. Reports who wrote
// each (the model, or the template and why), its length, the time, and what it cost.
//
// This calls the language model and costs money: about 3 US cents a world (data/ai.json "writing"). Keys come from the environment or the .env file at the top of the repository.
//
//   npm run writing              (3 seeds)
//   npm run writing -- 6 --text  (and the first world's two texts in full)
//   npm run writing -- 2 --story (the house's story only; --from=4 starts at the fifth seed)

import { existsSync } from 'node:fs';
import { createWorld } from '../src/sim/world.ts';
import { houseStory, prehistory, startingHouse } from '../src/sim/start.ts';
import { worldScroll } from '../src/sim/scroll.ts';
import { writeScroll } from '../src/ai/scroll.ts';
import { writeStory } from '../src/ai/story.ts';
import { loadAiConfig, type AskResult } from '../src/ai/client.ts';
import { writingConfig } from '../src/ai/writing.ts';
import { DEFAULT_SIM_TUNING as T } from '../src/sim/tuning.ts';

const envFile = new URL('../.env', import.meta.url);
if (existsSync(envFile)) process.loadEnvFile(envFile);

const SEEDS = ['Crimson Winter', 'Jade Moon', 'Ashen Peak', 'Silent Pine', 'Gilded Crane', 'Cold Dew Valley', 'Moon Crane', 'Autumn Lantern', 'Broken Reed Pass', 'Mist of Red Cliff', 'Rain Over North Gorge', 'Iron Lotus'];
const args = process.argv.slice(2);
const [n = '3'] = args.filter((a) => !a.startsWith('--'));
const from = Math.max(0, Number(args.find((a) => a.startsWith('--from='))?.slice(7) ?? 0));
const seeds = SEEDS.slice(from, from + Math.max(1, Math.min(SEEDS.length, Number(n))));
const storyOnly = args.includes('--story');
const config = loadAiConfig();
const words = (a: string[]) => a.join(' ').split(/\s+/).filter(Boolean).length;
/** Every answer a writer got (more than one when a reply strayed and it asked again). */
type Asked = AskResult[];
const cents = (a: Asked) => (a.some((r) => r.usage?.cost !== undefined) ? (a.reduce((s, r) => s + (r.usage?.cost ?? 0), 0) * 100).toFixed(2) : '?');
const servedBy = (a: Asked) => a.map((r) => r.servedBy ?? r.provider).join(', ') || '-';

const storySettings = writingConfig(config, 'story');
console.log(`# The world scroll and the house's story, written by the model\n\nModel \`${config.writing?.model ?? config.model}\`, routing ${JSON.stringify(config.writing?.openrouterProvider ?? {})}, thinking \`${config.writing?.reasoningEffort ?? config.reasoningEffort}\` for the scroll and \`${storySettings.reasoningEffort}\` for the story. ${seeds.length} seeds, at the start (year ${T['start.years']})${storyOnly ? ', the story only' : ''}.\n`);
console.log('| Seed | Seconds (both) | Scroll | Words | Served by | Cents | Story | Written by | Words | Served by | Cents |\n|---|---|---|---|---|---|---|---|---|---|---|');
let first = '';
let total = 0;
let costed = 0;
let asks = 0;
/** One world's two texts, written side by side as the app writes them. */
async function writeWorld(seed: string) {
  const w = createWorld(seed);
  for (const _ of prehistory(w, T));
  const h = startingHouse(w, T);
  const rs: Asked = [];
  const rt: Asked = [];
  const t0 = Date.now();
  const facts = worldScroll(w, h, T)!;
  const [scroll, story] = await Promise.all([storyOnly ? writeScroll(facts, { env: {} }) : writeScroll(facts, { onAsked: (r) => rs.push(r) }), writeStory(houseStory(w, h, T)!, { onAsked: (r) => rt.push(r) })]);
  return { seed, ms: Date.now() - t0, scroll, story, rs, rt };
}
// One world at a time: OpenRouter holds back credit for every call in flight.
const results: Awaited<ReturnType<typeof writeWorld>>[] = [];
for (const seed of seeds) results.push(await writeWorld(seed));
for (const { seed, ms, scroll, story, rs, rt } of results) {
  const who = (by: string | undefined, why: string | undefined) => (by === 'model' ? 'model' : `template (${why ?? ''})`);
  const writer = story.ledger?.writer ? `${story.ledger.writer.name}, ${story.ledger.writer.role}` : '-';
  console.log(`| ${seed} | ${(ms / 1000).toFixed(1)} | ${storyOnly ? 'not asked' : who(scroll.by, scroll.fallbackReason)} | ${words(scroll.text.paragraphs)} | ${servedBy(rs)} | ${cents(rs)} | ${who(story.by, story.fallbackReason)} | ${writer} | ${words(story.lines)} | ${servedBy(rt)} | ${cents(rt)} |`);
  for (const r of [...rs, ...rt]) if (r.usage?.cost !== undefined) (total += r.usage.cost), costed++;
  asks += rs.length + rt.length;
  if (!first) first = `${storyOnly ? '' : `## ${scroll.text.title} (${seed})\n\n${scroll.text.paragraphs.join('\n\n')}\n\n`}## ${story.title ?? story.name} (${seed}, ${writer})\n\n${story.lines.join('\n\n')}`;
}
const kept = results.reduce((s, r) => s + (r.scroll.by === 'model' ? 1 : 0) + (r.story.by === 'model' ? 1 : 0), 0);
console.log(`\nThe model's words kept: ${kept} of ${results.length * (storyOnly ? 1 : 2)}, in ${asks} asks. Cost: ${costed ? `${(total * 100).toFixed(2)} US cents, ${((total * 100) / results.length).toFixed(2)} a world` : 'not reported'}.`);
if (args.includes('--text')) console.log(`\n${first}`);
