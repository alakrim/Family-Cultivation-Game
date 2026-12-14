// Journeys (docs/06 §3.5): who sets out, how long they are away, what they find, who they
// meet at the place, and who does not come back. Compared with the same worlds where people
// are half as likely, and twice as likely, to set out (`journey.goPercent`).
//
//   npm run journeys               (6 seeds, 200 years)
//   npm run journeys -- 4 300

import { createWorld } from '../src/sim/world.ts';
import { runYears } from '../src/sim/step.ts';
import { alive } from '../src/sim/people.ts';
import { needsTreasure, treasureCounts } from '../src/sim/treasures.ts';
import { DEFAULT_SIM_TUNING, t, type Tuning } from '../src/sim/tuning.ts';

export function journeyRun(seed: string, years: number, T: Tuning) {
  const w = createWorld(seed, { tuning: T });
  const out = { expertXun: 0, waitingYears: 0, expertYears: 0, ms: 0 };
  const start = Date.now();
  for (let y = 0; y < years; y++) {
    runYears(w, 1, T);
    for (const p of w.living) {
      if (!alive(p) || p.realm < t(T, 'treasure.minRealm')) continue;
      out.expertYears++;
      if (needsTreasure(w, T, p) && !p.journey) out.waitingYears++;
    }
  }
  out.ms = Date.now() - start;
  out.expertXun = out.expertYears * 36;
  const s = (k: string) => w.stats[k] ?? 0;
  let diedOnRoad = 0;
  let onRoad = 0;
  for (const p of w.people) if (p.journey) (alive(p) ? onRoad++ : diedOnRoad++);
  const refinement = w.living.filter((p) => alive(p) && p.realm === 4);
  return {
    ...out,
    left: s('journey.left'),
    leader: s('journey.leftLeader'),
    alone: s('journey.leftAlone'),
    xun: s('journey.xun'),
    counties: s('journey.counties'),
    found: s('journey.found'),
    gone: s('journey.gone'),
    gaveUp: s('journey.gaveUp'),
    fought: s('journey.fought'),
    yielded: s('journey.yielded'),
    home: s('journey.home'),
    diedOnRoad,
    onRoad,
    passed: w.chronicle.filter((e) => e.kind === 'journey.passed').length,
    chronicle: w.chronicle.length,
    used: treasureCounts(w).used,
    refinement: refinement.length,
    layers: refinement.reduce((a, p) => a + p.layer, 0),
    yang: w.living.filter((p) => alive(p) && p.realm >= 5).length,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const n = Number(process.argv[2] ?? 6);
  const years = Number(process.argv[3] ?? 200);
  const seeds = Array.from({ length: n }, (_, i) => `Equilibrium ${i + 1}`);
  const go = t(DEFAULT_SIM_TUNING, 'journey.goPercent');
  const runs = [
    ['As tuned', DEFAULT_SIM_TUNING],
    ['Half as likely to set out', { ...DEFAULT_SIM_TUNING, 'journey.goPercent': Math.floor(go / 2) }],
    ['Twice as likely', { ...DEFAULT_SIM_TUNING, 'journey.goPercent': go * 2 }],
  ] as const;
  const out = runs.map(([label, T]) => {
    const rs = seeds.map((s) => journeyRun(s, years, T as Tuning));
    const sum = (f: (r: (typeof rs)[number]) => number) => rs.reduce((a, r) => a + f(r), 0);
    return { label, sum };
  });
  const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : '–');
  const one = (a: number, b: number) => (b ? (a / b).toFixed(1) : '–');
  const rows: [string, (s: (typeof out)[number]['sum']) => string][] = [
    ['Journeys set out', (s) => `${s((r) => r.left)}`],
    ['…by a faction\'s leader', (s) => pct(s((r) => r.leader), s((r) => r.left))],
    ['…by one with no faction', (s) => pct(s((r) => r.alone), s((r) => r.left))],
    ['Xun on the road, per journey', (s) => one(s((r) => r.xun), s((r) => r.left))],
    ['Counties entered, per journey (there and back)', (s) => one(s((r) => r.counties), s((r) => r.left))],
    ['Found what they went for', (s) => pct(s((r) => r.found), s((r) => r.left))],
    ['Found it gone', (s) => pct(s((r) => r.gone), s((r) => r.left))],
    ['Gave up the search', (s) => pct(s((r) => r.gaveUp), s((r) => r.left))],
    ['Fights at the place', (s) => `${s((r) => r.fought)}`],
    ['Let a stronger rival have it', (s) => `${s((r) => r.yielded)}`],
    ['Died before coming home', (s) => pct(s((r) => r.diedOnRoad), s((r) => r.left))],
    ['Still on the road at the end', (s) => `${s((r) => r.onRoad)}`],
    ['Expert time spent on the road', (s) => pct(s((r) => r.xun), s((r) => r.expertXun))],
    ['Expert-years waiting for a treasure, at home', (s) => pct(s((r) => r.waitingYears), s((r) => r.expertYears))],
    ['Treasures used', (s) => `${s((r) => r.used)}`],
    ['Spirit Refinement alive at the end', (s) => `${s((r) => r.refinement)}`],
    ['…their average layer', (s) => one(s((r) => r.layers), s((r) => r.refinement))],
    ['Yang Spirit and above alive at the end', (s) => `${s((r) => r.yang)}`],
    ['"Passed through" lines in the chronicle', (s) => pct(s((r) => r.passed), s((r) => r.chronicle))],
    ['Seconds per world', (s) => (s((r) => r.ms) / 1000 / n).toFixed(1)],
  ];
  console.log(`${n} seeds, ${years} years.\n`);
  console.log(`| | ${out.map((o) => o.label).join(' | ')} |`);
  console.log(`|---|${out.map(() => '---').join('|')}|`);
  for (const [label, f] of rows) console.log(`| ${label} | ${out.map((o) => f(o.sum)).join(' | ')} |`);
}
