// A world must stay alive (docs/05 §8): no stagnation, no collapse, no hegemon.
// The full experiment is `npm run equilibrium`; this guards the same bounds on fewer seeds.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runSeed } from '../tools/equilibrium.ts';

test('worlds stay alive for two centuries', () => {
  for (const seed of ['Equilibrium 1', 'Equilibrium 2', 'Equilibrium 3']) {
    runSeed(seed, 200).forEach((c, i) => {
      const where = `${seed}, century ${i + 1}`;
      assert.ok(c.wars + c.taken + c.newFactions > 0, `${where} stagnated`);
      assert.ok(c.factions >= 4, `${where} collapsed to ${c.factions} factions`);
      assert.ok(c.alive >= 150 && c.alive <= 4000, `${where} has ${c.alive} people alive`);
      assert.ok(c.largestShare < 60, `${where} fell under a hegemon holding ${c.largestShare}% of the land`);
    });
  }
});
