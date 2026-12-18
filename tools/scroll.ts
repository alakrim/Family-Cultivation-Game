// The world scroll (docs/17 §2): what each seed's starting house knows of the world, how much of
// it reaches the scroll, and the template's words. With --text, the first seed's scroll in full.
//
//   npm run scroll              (6 seeds)
//   npm run scroll -- 12 --text

import { createWorld } from '../src/sim/world.ts';
import { prehistory, startingHouse } from '../src/sim/start.ts';
import { worldScroll } from '../src/sim/scroll.ts';
import { members } from '../src/sim/people.ts';
import { DEFAULT_SIM_TUNING as T } from '../src/sim/tuning.ts';

const SEEDS = ['Crimson Winter', 'Jade Moon', 'Ashen Peak', 'Silent Pine', 'Gilded Crane', 'Cold Dew Valley', 'Moon Crane', 'Autumn Lantern', 'Broken Reed Pass', 'Mist of Red Cliff', 'Rain Over North Gorge', 'Iron Lotus'];
const args = process.argv.slice(2);
const [n = '6'] = args.filter((a) => !a.startsWith('--'));
const seeds = SEEDS.slice(0, Math.max(1, Math.min(SEEDS.length, Number(n))));
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

console.log(`# The world scroll\n\n${seeds.length} seeds, at the start (year ${T['start.years']}). Each seed's starting house: what it knows, and what the template writes from it.\n`);
console.log('| Seed | House | People | Counties walked | Heard of | Powers | Wars and alliances seen | Great living | Great dead | Mysteries (kinds) | Paragraphs | Words |\n|---|---|---|---|---|---|---|---|---|---|---|---|');
const sums = { walked: 0, heard: 0, powers: 0, figures: 0, fallen: 0, mysteries: 0, words: 0 };
let first = '';
for (const seed of seeds) {
  const w = createWorld(seed);
  for (const _ of prehistory(w, T));
  const h = startingHouse(w, T);
  const s = worldScroll(w, h, T);
  if (!s) continue;
  const f = s.facts;
  const text = [s.text.title, ...s.text.paragraphs].join('\n\n');
  const kinds = f.mysteries.map((m) => m.kind).join(', ');
  console.log(`| ${seed} | ${f.house} | ${members(w, h).length} | ${f.walked} | ${f.heardOf} | ${f.powers.length} | ${f.strife.length} | ${f.figures.length} | ${f.fallen.length} | ${f.mysteries.length} (${kinds || 'none'}) | ${s.text.paragraphs.length} | ${words(text)} |`);
  sums.walked += f.walked;
  sums.heard += f.heardOf;
  sums.powers += f.powers.length;
  sums.figures += f.figures.length;
  sums.fallen += f.fallen.length;
  sums.mysteries += f.mysteries.length;
  sums.words += words(text);
  if (!first) first = `## ${s.text.title} (${seed})\n\n${s.text.paragraphs.join('\n\n')}`;
}
const per = (x: number) => (x / seeds.length).toFixed(1);
console.log(`| **Mean** | | | ${per(sums.walked)} | ${per(sums.heard)} | ${per(sums.powers)} | | ${per(sums.figures)} | ${per(sums.fallen)} | ${per(sums.mysteries)} | | ${per(sums.words)} |`);
if (args.includes('--text')) console.log(`\n${first}`);
