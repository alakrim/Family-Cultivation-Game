// Acts between people (docs/14 §3.3, §3.5; B4 and B5): what heads do of their own accord over
// many seeds, and what comes of it. Gifts to houses in hard times, debts called in when a house is
// in them, apologies to the aggrieved, allies called to fight by what their heads owe; debts made,
// kept and broken; how many people owe anything, and how much.
//
//   npm run acts                 (6 seeds, 150 years)
//   npm run acts -- 12 300

import { createWorld } from '../src/sim/world.ts';
import { runYears } from '../src/sim/step.ts';
import { debtsOf } from '../src/sim/debts.ts';
import { DEFAULT_SIM_TUNING as T } from '../src/sim/tuning.ts';

const SEEDS = ['Crimson Winter', 'Jade Moon', 'Ashen Peak', 'Silent Pine', 'Gilded Crane', 'Cold Dew Valley', 'Moon Crane', 'Autumn Lantern', 'Broken Reed Pass', 'Mist of Red Cliff', 'Rain Over North Gorge', 'Iron Lotus'];
const [n = '6', years = '150'] = process.argv.slice(2);
const seeds = SEEDS.slice(0, Math.max(1, Math.min(SEEDS.length, Number(n))));
const Y = Math.max(10, Number(years));

const COLS = ['act.gift.asked', 'act.gift', 'act.callIn.asked', 'act.repaid', 'act.broken', 'act.apologise.asked', 'act.apology'] as const;
const rows: string[] = [];
const totals: Record<string, number> = {};
let owing = 0;
let living = 0;
let weight = 0;
let debts = 0;
const why: Record<string, number> = {};
const t0 = Date.now();
for (const seed of seeds) {
  const w = createWorld(seed);
  runYears(w, Y, T);
  const live = w.people.filter((p) => p.died < 0);
  const ds = live.map((p) => debtsOf(T, p, w.year));
  const has = ds.filter((d) => d.length).length;
  for (const list of ds) for (const d of list) (debts++, (weight += d.weight), (why[d.why] = (why[d.why] ?? 0) + 1));
  owing += has;
  living += live.length;
  for (const c of COLS) totals[c] = (totals[c] ?? 0) + (w.stats[c] ?? 0);
  rows.push(`| ${seed} | ${COLS.map((c) => w.stats[c] ?? 0).join(' | ')} | ${has} of ${live.length} |`);
}
console.log(`# Acts between people: ${seeds.length} seeds, ${Y} years (${Date.now() - t0} ms)\n`);
console.log('Heads acting of their own accord. "Called in": debts called in by a house in hard times, or by an ally\'s call to fight (only where the ally\'s head owed something); each is kept or broken.\n');
console.log(`| Seed | Gifts offered | Taken | Debts called in | Kept | Broken | Apologies made | Taken | Living who owe |\n|---|---|---|---|---|---|---|---|---|`);
for (const r of rows) console.log(r);
console.log(`| **All** | ${COLS.map((c) => totals[c]).join(' | ')} | ${owing} of ${living} |`);
console.log(`\nDebts held at the end: ${debts}, ${debts ? Math.round(weight / debts) : 0} on average (1..100). By what made them: ${Object.entries(why).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ') || 'none'}.`);
