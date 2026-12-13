// A leader's standing comes from their record and is felt by each member as
// themself (docs/05 §5.6). The same rules hold for every leader.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/world.ts';
import { runYears } from '../src/sim/step.ts';
import { opinion } from '../src/sim/factions.ts';
import { admiration } from '../src/sim/standing.ts';
import { DEFAULT_SIM_TUNING as T } from '../src/sim/tuning.ts';
import { standing } from '../tools/standing.ts';

test('the young feel a leader\'s renown more than the old', () => {
  const w = createWorld('Standing Test A');
  runYears(w, 20);
  const f = w.factions.find((x) => x.ended < 0 && x.kind === 'sect')!;
  const leader = w.people[f.leader];
  const members = w.living.filter((p) => p.faction === f.id && p.died < 0 && p.id !== leader.id && p.realm >= 1);
  const young = members.reduce((a, b) => (b.born > a.born ? b : a));
  const old = members.reduce((a, b) => (b.born < a.born ? b : a));
  young.personality.zeal = old.personality.zeal = 50;
  assert.ok(admiration(w, T, young) > admiration(w, T, old));
  f.tenure!.renown = 0;
  const [y0, o0] = [opinion(w, young, leader), opinion(w, old, leader)];
  f.tenure!.renown = 100;
  assert.ok(opinion(w, young, leader) - y0 > opinion(w, old, leader) - o0);
});

test('defeats breed plots and betrayal; victories breed devotion', () => {
  const sum = (renown: number) => {
    const out: Record<string, number> = {};
    for (const seed of ['Standing 1', 'Standing 2', 'Standing 3', 'Standing 4']) for (const [k, v] of Object.entries(standing(seed, 20, renown))) out[k] = (out[k] ?? 0) + v;
    return out;
  };
  const glory = sum(T['renown.max']);
  const shame = sum(-T['renown.max']);
  assert.ok(glory.devotedPercent > shame.devotedPercent + 100, `devotion ${glory.devotedPercent} vs ${shame.devotedPercent}`);
  const strikes = (r: Record<string, number>) => r.schism + r.coup + r['coup.failed'];
  assert.ok(strikes(shame) > 2 * strikes(glory) + 2, `strikes ${strikes(shame)} after defeats vs ${strikes(glory)} after victories`);
});
