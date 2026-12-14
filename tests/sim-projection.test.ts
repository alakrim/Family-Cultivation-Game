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

test('the map is told what its faction heard, and nothing more', async () => {
  const { factionNews } = await import('../src/sim/news/index.ts');
  const { DEFAULT_SIM_TUNING: T, t } = await import('../src/sim/tuning.ts');
  let some = 0;
  for (const v of viewers) {
    const m = projectFor(w, v);
    const news = factionNews(w, v);
    const ids = new Set(news.map((n) => n.id));
    assert.ok((m.heard ?? []).length <= t(T, 'projection.heardMax'));
    let last = Infinity;
    for (const h of m.heard ?? []) {
      assert.ok(ids.has(h.id), 'only what this faction heard');
      assert.ok(h.heard >= w.year - t(T, 'projection.heardYears'), 'only lately');
      assert.ok(h.heard <= last, 'newest first');
      last = h.heard;
      assert.ok(h.certainty >= 0 && h.certainty <= 100 && h.hops >= 0);
    }
    some += (m.heard ?? []).length;
  }
  assert.ok(some > 0, 'someone heard something');
});
