import test from 'node:test';
import assert from 'node:assert/strict';
import { generateLaws } from '../tools/laws.mjs';
import { climbWorld, summarize, odds, STAGES } from '../tools/ascent.mjs';

const rows = [];
for (let s = 0; s < 30; s++) rows.push(...climbWorld(generateLaws(s), 4));
const { by, reached } = summarize(rows);
const rate = (b, field, k) => by[b][field][k] / by[b].n;

test('ascent: exact odds are odds', () => {
  const o = odds(0, 'foundation');
  assert.ok(o.advance > 0 && o.advance < 1 && o.death > 0 && o.advance + o.death < 1);
  assert.ok(odds(10, 'refinement').advance > odds(0, 'refinement').advance);
  assert.deepEqual(climbWorld(generateLaws(3), 2), climbWorld(generateLaws(3), 2), 'deterministic');
});

test('ascent: members of a great lineage are right, and sure, far more often than a rogue', () => {
  assert.ok(rate('sect', 'right', 0) >= 0.9 && rate('sect', 'convinced', 0) >= 0.9);
  assert.ok(rate('rogue', 'right', 0) <= 0.5 && rate('rogue', 'convinced', 0) <= 0.3);
  assert.ok(rate('sect', 'reach', 1) > rate('rogue', 'reach', 1), 'and climb higher');
});

test('ascent: a zealous lineage is sure, often wrong, and pays for it higher up', () => {
  assert.ok(rate('zealots', 'convinced', 0) >= 0.9);
  assert.ok(rate('zealots', 'right', 0) <= 0.5);
  assert.ok(rate('zealots', 'reach', 2) < rate('sect', 'reach', 2));
});

test('ascent: the higher the realm, the rarer those who climbed on wrong beliefs', () => {
  const wrong = reached.map((r) => r[1] + r[2]);
  for (let k = 1; k < STAGES.length; k++) assert.ok(wrong[k] < wrong[k - 1], `share on a wrong belief by realm: ${wrong.map((x) => x.toFixed(2))}`);
  assert.ok(wrong[2] <= 0.2, `at Yang Spirit: ${wrong[2].toFixed(2)}`);
  assert.ok(reached[2][2] <= 0.02, 'nobody climbs that high wrong about everything');
});
