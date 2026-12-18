// The head's seat (docs/17 §3–4): how often the clock stops for the player's house, for what; and
// what it costs a head to overrule the council. The same starting houses, four ways: the council
// decides; the head always orders the course the council leans to least; always orders war when
// it can; always orders the house to keep to itself.
//
//   npm run head              (6 seeds, 30 years after the start)
//   npm run head -- 12 50     (12 seeds, 50 years)

import { createWorld } from '../src/sim/world.ts';
import { step } from '../src/sim/step.ts';
import { prehistory, startingHouse } from '../src/sim/start.ts';
import { councilView, orderCourse } from '../src/sim/head.ts';
import { councilMoment, markNow, momentsSince } from '../src/sim/moments.ts';
import { members } from '../src/sim/people.ts';
import { DEFAULT_SIM_TUNING as T } from '../src/sim/tuning.ts';

const SEEDS = ['Crimson Winter', 'Jade Moon', 'Ashen Peak', 'Silent Pine', 'Gilded Crane', 'Cold Dew Valley', 'Moon Crane', 'Autumn Lantern', 'Broken Reed Pass', 'Mist of Red Cliff', 'Rain Over North Gorge', 'Iron Lotus'];
type Way = 'council' | 'against' | 'war' | 'quiet';

function play(seed: string, years: number, way: Way, Tn: typeof T) {
  const w = createWorld(seed);
  for (const _ of prehistory(w, Tn));
  const h = startingHouse(w, Tn);
  const f = w.factions[h];
  const start = { members: members(w, h).length, land: w.counties.filter((c) => c.owner === h).length, chronicle: w.chronicle.length };
  let mark = markNow(w);
  const stops: Record<string, number> = {};
  let ordered = 0;
  let overruled = 0;
  for (let i = 0; i < years * 36 && f.ended < 0; i++) {
    if (councilMoment(w, h, Tn)) {
      stops.council = (stops.council ?? 0) + 1;
      const v = councilView(w, h, Tn);
      if (v?.canOrder && way !== 'council') {
        let pick = -1;
        if (way === 'against') pick = v.options.map((o, j) => ({ j, n: o.resent.length })).sort((a, b) => b.n - a.n || a.j - b.j)[0].j;
        if (way === 'war') pick = v.options.findIndex((o) => o.kind === 'war');
        if (way === 'quiet') pick = v.options.findIndex((o) => o.kind === 'consolidate');
        if (pick >= 0 && orderCourse(w, h, v.options[pick], Tn)) {
          ordered++;
          if (pick !== v.wouldChoose) overruled++;
        }
      }
    }
    step(w, Tn);
    for (const m of momentsSince(w, h, mark, Tn)) if (m.pause) stops[m.kind] = (stops[m.kind] ?? 0) + 1;
    mark = markNow(w);
  }
  const ev = w.chronicle.slice(start.chronicle).filter((e) => e.factions[0] === h);
  const count = (re: RegExp) => ev.filter((e) => re.test(e.kind)).length;
  const own = members(w, h);
  return {
    stops,
    ordered,
    overruled,
    dissent: own.length ? Math.round(own.reduce((s, p) => s + p.dissent, 0) / own.length) : 0,
    plots: count(/^plot\./),
    coups: count(/^coup$/),
    heads: count(/^(succession|coup)$/),
    wars: w.chronicle.slice(start.chronicle).filter((e) => e.kind === 'war.declared' && e.factions[0] === h).length,
    members: own.length - start.members,
    land: w.counties.filter((c) => c.owner === h).length - start.land,
    ended: f.ended >= 0 ? 1 : 0,
  };
}

const [n = '6', y = '30'] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const seeds = SEEDS.slice(0, Math.max(1, Math.min(SEEDS.length, Number(n))));
const years = Math.max(1, Number(y));
const Tn = T; // unsaved values reach it through tools/tuning-overrides.mjs, as for every tool

console.log(`# The head's seat\n\n${seeds.length} seeds, ${years} years after the start (year ${Tn['start.years']}). Each seed's starting house, played four ways.\n`);
const ways: [Way, string][] = [
  ['council', 'The council decides'],
  ['against', 'The head orders what the elders like least'],
  ['war', 'The head orders war when it can'],
  ['quiet', 'The head orders the house to keep to itself'],
];
const rows: string[] = [];
const stops: Record<string, number> = {};
for (const [way, label] of ways) {
  const sum = { ordered: 0, overruled: 0, dissent: 0, plots: 0, coups: 0, heads: 0, wars: 0, members: 0, land: 0, ended: 0 };
  for (const seed of seeds) {
    const r = play(seed, years, way, Tn);
    for (const k of Object.keys(sum) as (keyof typeof sum)[]) sum[k] += r[k];
    if (way === 'council') for (const [k, v] of Object.entries(r.stops)) stops[k] = (stops[k] ?? 0) + v;
  }
  const per = (x: number) => (x / seeds.length).toFixed(1);
  rows.push(`| ${label} | ${per(sum.ordered)} | ${per(sum.overruled)} | ${per(sum.dissent)} | ${per(sum.plots)} | ${per(sum.coups)} | ${per(sum.heads)} | ${per(sum.wars)} | ${per(sum.members)} | ${per(sum.land)} | ${sum.ended} |`);
}
const total = Object.values(stops).reduce((s, v) => s + v, 0);
console.log(`## When the clock stops (the council deciding)\n\nAbout ${(total / seeds.length / years).toFixed(1)} stops a year for the player's house, one every ${((years * 36 * seeds.length) / Math.max(1, total)).toFixed(0)} xuns.\n`);
console.log('| Moment | Stops per house in the run |\n|---|---|');
for (const [k, v] of Object.entries(stops).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))) console.log(`| ${k} | ${(v / seeds.length).toFixed(1)} |`);
console.log(`\n## What overruling the council costs\n\nPer house over the run. Dissent: the mean dissent of the house's people at the end. Plots and coups: brought to light or struck. Heads: changes of head.\n`);
console.log('| Way | Orders | Overruled the council | Dissent | Plots | Coups | Heads | Wars declared | Members ± | Counties ± | Houses ended |\n|---|---|---|---|---|---|---|---|---|---|---|');
for (const r of rows) console.log(r);
