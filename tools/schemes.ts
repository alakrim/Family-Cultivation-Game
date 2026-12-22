// Schemes (docs/15 §3.4–3.6, M3): over several seeds, how many schemes minds begin, of what kind,
// and how they end (done, failed, given up, found out, or with the schemer's death), how long each
// takes, and by the schemer's wit; the words spoken against others (believed, seen through,
// true); what undermining did to those undermined; and the schemes found out in the chronicle.
//
//   npm run schemes                (6 seeds, 200 years)
//   npm run schemes -- 12 300

import { createWorld } from '../src/sim/world.ts';
import { runYears } from '../src/sim/step.ts';
import { DEFAULT_SIM_TUNING as T } from '../src/sim/tuning.ts';

const SEEDS = ['Crimson Winter', 'Jade Moon', 'Ashen Peak', 'Silent Pine', 'Gilded Crane', 'Cold Dew Valley', 'Moon Crane', 'Autumn Lantern', 'Broken Reed Pass', 'Mist of Red Cliff', 'Rain Over North Gorge', 'Iron Lotus'];
const [n = '6', years = '200'] = process.argv.slice(2);
const seeds = SEEDS.slice(0, Math.max(1, Math.min(SEEDS.length, Number(n))));
const Y = Math.max(10, Number(years));

const KINDS = ['undermine', 'court', 'seize'] as const;
const ENDS = ['done', 'failed', 'abandoned', 'exposed', 'died'] as const;
const BANDS = ['brilliant', 'sharp', 'ordinary', 'dull'] as const;
const s: Record<string, number> = {};
let underway = 0;
let exposedHeads = 0;
let exposed = 0;
const examples: string[] = [];
const t0 = Date.now();
// Do words change history? A house whose member or head was spoken to against someone of another
// house: does it raid or declare war on that house within WINDOW years, more often than houses that know
// each other do anyway?
const WINDOW = 20;
let treated = 0;
let treatedWars = 0;
let base = 0;
let baseWars = 0;
const declared = (w: ReturnType<typeof createWorld>, a: number, b: number, from: number) => w.chronicle.some((e) => (e.kind === 'war.declared' || e.kind.startsWith('raid')) && e.factions[0] === a && e.factions[1] === b && e.year >= from && e.year <= from + WINDOW);
for (const seed of seeds) {
  const w = createWorld(seed);
  const pairs = new Map<string, number>();
  const samples: [number, number, number][] = [];
  for (let y = 0; y < Y; y++) {
    runYears(w, 1, T);
    for (const sc of w.schemes ?? []) {
      const target = w.people[sc.target];
      if (sc.kind !== 'undermine' || target.faction < 0) continue;
      for (const id of sc.spoken) {
        const lf = w.people[id].faction;
        if (lf >= 0 && lf !== target.faction && !pairs.has(`${lf}:${target.faction}`)) pairs.set(`${lf}:${target.faction}`, w.year);
      }
    }
    if (w.year % 10 === 0 && w.year + WINDOW <= Y) for (const f of w.factions) if (f.ended < 0) for (const g of Object.keys(f.relations).map(Number)) if (w.factions[g].ended < 0) samples.push([f.id, g, w.year]);
  }
  for (const [k, from] of pairs) {
    if (from + WINDOW > Y) continue;
    const [a, b] = k.split(':').map(Number);
    treated++;
    if (declared(w, a, b, from)) treatedWars++;
  }
  for (const [a, b, from] of samples) {
    base++;
    if (declared(w, a, b, from)) baseWars++;
  }
  for (const [k, v] of Object.entries(w.stats)) if (k.startsWith('scheme.') || k.startsWith('act.against')) s[k] = (s[k] ?? 0) + v;
  underway += (w.schemes ?? []).length;
  for (const e of w.chronicle.filter((e) => e.kind.startsWith('scheme.exposed'))) {
    exposed++;
    if (e.notability >= 2) exposedHeads++;
    if (examples.length < 4 && e.notability >= 2) examples.push(`- ${seed}, year ${e.year}: ${e.text}`);
  }
}
const v = (k: string) => s[k] ?? 0;
const pct = (a: number, b: number) => (b ? `${Math.round((a * 100) / b)}%` : '-');
console.log(`# Schemes: ${seeds.length} seeds, ${Y} years (${Date.now() - t0} ms)\n`);
console.log(`| Kind | Begun | ${ENDS.join(' | ')} | Under way at the end |\n|---|---|${ENDS.map(() => '---|').join('')}---|`);
for (const k of KINDS) console.log(`| ${k} | ${v(`scheme.started.${k}`)} | ${ENDS.map((e) => v(`scheme.${e}.${k}`)).join(' | ')} | |`);
const ended = ENDS.reduce((a, e) => a + KINDS.reduce((b, k) => b + v(`scheme.${e}.${k}`), 0), 0);
console.log(`| **All** | ${KINDS.reduce((a, k) => a + v(`scheme.started.${k}`), 0)} | ${ENDS.map((e) => KINDS.reduce((a, k) => a + v(`scheme.${e}.${k}`), 0)).join(' | ')} | ${underway} |`);
console.log(`\nYears from beginning to end, on average: ${ENDS.map((e) => { const c = KINDS.reduce((a, k) => a + v(`scheme.${e}.${k}`), 0); return `${e} ${c ? (v(`scheme.${e}.years`) / c).toFixed(1) : '-'}`; }).join(', ')}. ${ended} ended in all.`);
console.log(`\n| Schemer's wit | Begun | Done | Found out | Found out of those ended |\n|---|---|---|---|---|`);
for (const b of BANDS) {
  const end = ENDS.reduce((a, e) => a + v(`scheme.${e}.${b}`), 0);
  if (v(`scheme.started.${b}`) || end) console.log(`| ${b} | ${v(`scheme.started.${b}`)} | ${v(`scheme.done.${b}`)} | ${v(`scheme.exposed.${b}`)} | ${pct(v(`scheme.exposed.${b}`), end)} |`);
}
console.log(`\nUndermining done: ${v('scheme.done.undermine.died')} by the death of the one undermined, ${v('scheme.done.undermine.seat')} by their losing the seat.`);
console.log(`\nA house spoken to against someone of another house raided or declared war on that house within ${WINDOW} years in ${treatedWars} of ${treated} cases (${pct(treatedWars, treated)}); houses that knew each other did so in ${pct(baseWars, base)} of ${base} cases (one sample a decade).`);
console.log(`\nWords spoken against others: ${v('act.against.asked')}. Believed: ${v('act.against')} (${pct(v('act.against'), v('act.against.asked'))}); seen through as lies: ${v('act.against.seen')} (${pct(v('act.against.seen'), v('act.against.asked'))}); true: ${v('act.against.true')} (${pct(v('act.against.true'), v('act.against.asked'))}).`);
console.log(`\nSchemes found out in the chronicle: ${exposed}, ${exposedHeads} touching a head of a house.${examples.length ? `\n\n${examples.join('\n')}` : ''}`);
