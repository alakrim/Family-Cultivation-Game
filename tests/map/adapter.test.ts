import test from 'node:test';
import assert from 'node:assert/strict';
import { generateGeography } from '../../src/map/geography.ts';
import { createMapWorld, drawFamilyMap } from '../../src/map/adapter.ts';
import { projectFor } from '../../src/sim/projection.ts';
import { saveWorld, loadWorld } from '../../src/engine/save.ts';

test('seeded watersheds give stable connected counties, circuits and integer facts', () => {
  for (const seed of [0, 1, 7, 98765, 0xffffffff]) {
    const g = generateGeography(seed);
    assert.deepEqual(g, generateGeography(seed));
    assert.equal(g.counties.length, 75);
    assert.equal(g.regions.length, 3);
    assert.equal(new Set(g.regions.flatMap((r) => r.counties)).size, 75);
    let last = -1;
    const adj = g.counties.map(() => [] as number[]);
    for (const e of g.edges) {
      assert.ok(e.a < e.b && e.days >= 1 && e.border > 0);
      assert.ok(e.a * 75 + e.b > last);
      last = e.a * 75 + e.b;
      adj[e.a].push(e.b);
      adj[e.b].push(e.a);
    }
    for (const ids of [g.counties.map((c) => c.id), ...g.regions.map((r) => r.counties)]) {
      const seen = new Set([ids[0]]);
      for (const i of seen) for (const j of adj[i]) if (ids.includes(j)) seen.add(j);
      assert.equal(seen.size, ids.length);
    }
    for (const [id, c] of g.counties.entries()) {
      assert.equal(c.id, id);
      assert.equal(
        Object.values(c.biomeMix).reduce((a, b) => a + b, 0),
        100,
      );
      const start = c.y * g.width + c.x;
      assert.equal(g.raster![start], id);
      const visited = new Set([start]);
      for (const i of visited)
        for (const d of [1, -1, g.width, -g.width]) if (g.raster![i + d] === id) visited.add(i + d);
      assert.equal(visited.size, c.area);
    }
    for (const lm of g.landmarks) assert.ok(g.counties[lm.county].landmarks.includes(lm.id));
    JSON.stringify({ ...g, raster: undefined }, (_, v) => {
      if (typeof v === 'number') assert.ok(Number.isInteger(v));
      return v;
    });
  }
  assert.notDeepEqual(generateGeography(3).raster, generateGeography(4).raster);
  const big = generateGeography(2, { countyCount: 300, regionCount: 10 });
  assert.equal(Math.max(...big.raster!), 299);
});

test('world creation, projection and save round trip use the same geography and viewer', () => {
  const w = createMapWorld('Peony');
  assert.equal(w.seed, w.geo.seed);
  assert.equal(createMapWorld('Peony', { geography: w.geo }).geo, w.geo);
  const save = saveWorld(w);
  const restored = loadWorld(save);
  for (const viewer of [0, 1]) {
    const expected = projectFor(w, viewer);
    let calls = 0;
    drawFamilyMap(
      {
        setState(state) {
          calls++;
          assert.deepEqual(Object.keys(state).sort(), ['geo', 'projection']);
          assert.equal(state.geo, restored.geo);
          assert.deepEqual(state.projection, expected);
        },
      },
      restored,
      viewer,
    );
    assert.equal(calls, 1);
  }
  assert.equal(saveWorld(restored), save);
});
