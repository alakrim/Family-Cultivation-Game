// The map sees only what a faction's people know (docs/04 §3).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/world.ts';
import { runYears } from '../src/sim/step.ts';
import { projectFor, knowledgeOf } from '../src/sim/projection.ts';

const w = createWorld('Projection Test');
runYears(w, 50);
const viewers = w.factions.filter((f) => f.ended < 0).map((f) => f.id);

test('a projection hides what its faction does not know', () => {
  for (const v of viewers) {
    const m = projectFor(w, v);
    assert.equal(m.owners.length, w.counties.length);
    assert.equal(m.knowledge.length, w.counties.length);
    for (const c of w.counties) {
      if (c.owner === v) assert.equal(m.knowledge[c.id], 3, 'our own land is watched');
      if (m.knowledge[c.id] === 0) {
        assert.equal(m.owners[c.id], null, 'an unknown county shows no owner');
        for (const layer of m.layers) assert.equal(layer.values[c.id], null, `layer ${layer.id} leaks an unknown county`);
        assert.ok(!m.settlements.some((s) => s.county === c.id), 'an unknown county shows no settlement');
      }
    }
    for (const r of m.relations) {
      assert.ok(r.a < r.b);
      assert.ok(m.factions.some((f) => f.id === r.a) && m.factions.some((f) => f.id === r.b));
    }
    for (const f of m.factions) assert.equal(w.factions[f.id].ended, -1);
  }
});

test('a projection is plain data and the same every time', () => {
  const v = viewers[0];
  const a = JSON.stringify(projectFor(w, v));
  assert.equal(a, JSON.stringify(projectFor(w, v)));
  assert.deepEqual(JSON.parse(a).knowledge, knowledgeOf(w, v));
});
