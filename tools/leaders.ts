// The north-star experiment (docs/00, docs/05 §9): take the same worlds at the
// same moment, give every faction's leader one temperament, and see what the
// factions do. Nothing else changes; the rules never name a kind of faction.
//
//   npm run leaders            (8 seeds, 30 years after year 30)
//   npm run leaders -- 20 50   (20 seeds, 50 years)

import { createWorld } from '../src/sim/world.ts';
import { runYears } from '../src/sim/step.ts';
import type { Personality, World } from '../src/sim/types.ts';

export const HAWK: Partial<Personality> = { ambition: 90, ruthlessness: 90, greed: 80, pride: 80, prudence: 10 };
export const DOVE: Partial<Personality> = { ambition: 15, ruthlessness: 10, greed: 20, pride: 20, prudence: 90 };

export function counterfactual(seed: string, warmup: number, years: number, temper: Partial<Personality> | null): Record<string, number> {
  const w = createWorld(seed);
  runYears(w, warmup);
  const from = w.year;
  if (temper) for (const f of w.factions) if (f.ended < 0 && f.leader >= 0) Object.assign(w.people[f.leader].personality, temper);
  runYears(w, years);
  const out: Record<string, number> = {};
  for (const e of w.chronicle) if (e.year >= from) out[e.kind] = (out[e.kind] ?? 0) + 1;
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const seeds = Number(process.argv[2] ?? 8);
  const years = Number(process.argv[3] ?? 30);
  const totals: Record<string, Record<string, number>> = { hawk: {}, asRolled: {}, dove: {} };
  for (let i = 1; i <= seeds; i++)
    for (const [name, temper] of [['hawk', HAWK], ['asRolled', null], ['dove', DOVE]] as const)
      for (const [k, v] of Object.entries(counterfactual(`Leader Test ${i}`, 30, years, temper))) totals[name][k] = (totals[name][k] ?? 0) + v;
  const rows: [string, string][] = [
    ['war.declared', 'Wars declared'],
    ['county.taken', 'Counties taken in war'],
    ['expand', 'Empty counties claimed'],
    ['raid', 'Raids that succeeded'],
    ['peace.county', 'Peace bought with a county'],
    ['peace.tribute', 'Peace bought with tribute'],
    ['alliance', 'Alliances'],
    ['revolt', 'Revolts'],
    ['schism', 'Schisms'],
    ['death.battle', 'Deaths in battle'],
  ];
  console.log(`${seeds} seeds; every leader given one temperament at year 30; counts over the next ${years} years.\n`);
  console.log('| Event | Hawkish leaders | As rolled | Dovish leaders |');
  console.log('|---|---|---|---|');
  for (const [k, label] of rows) console.log(`| ${label} | ${totals.hawk[k] ?? 0} | ${totals.asRolled[k] ?? 0} | ${totals.dove[k] ?? 0} |`);
}
