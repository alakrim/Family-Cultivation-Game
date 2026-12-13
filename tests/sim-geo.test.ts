import test from 'node:test';
import assert from 'node:assert/strict';
import { generatePlaceholderGeography } from '../src/sim/geo/placeholder.ts';
import type { Geography } from '../src/contracts/map.ts';

const geos = [1, 2, 3, 12345].map((s) => generatePlaceholderGeography(s));

function integersOnly(g: Geography): string[] {
  const bad: string[] = [];
  JSON.stringify({ ...g, raster: undefined }, (k, v) => {
    if (typeof v === 'number' && !Number.isInteger(v)) bad.push(`${k}=${v}`);
    return v;
  });
  return bad;
}

test('placeholder geography honours the map contract (docs/04 §2)', () => {
  for (const g of geos) {
    assert.deepEqual(integersOnly(g), [], 'integers only');
    assert.ok(g.counties.length >= 60 && g.counties.length <= 80, `${g.counties.length} counties`);
    g.counties.forEach((c, i) => assert.equal(c.id, i, 'ids are 0..n-1'));
    for (let i = 1; i < g.edges.length; i++) {
      const p = g.edges[i - 1];
      const e = g.edges[i];
      assert.ok(p.a < e.a || (p.a === e.a && p.b < e.b), 'edges sorted by (a, b)');
    }
    for (const e of g.edges) assert.ok(e.a < e.b && e.days >= 1);
    // connected
    const adj: number[][] = g.counties.map(() => []);
    for (const e of g.edges) {
      adj[e.a].push(e.b);
      adj[e.b].push(e.a);
    }
    const seen = new Set([0]);
    const stack = [0];
    while (stack.length) for (const nb of adj[stack.pop()!]) if (!seen.has(nb)) (seen.add(nb), stack.push(nb));
    assert.equal(seen.size, g.counties.length, 'every county reachable');
    assert.equal(g.regions.reduce((a, r) => a + r.counties.length, 0), g.counties.length, 'every county in one circuit');
    for (const r of g.regions) assert.ok(r.counties.length >= 10, `circuit of ${r.counties.length}`); // crude placeholder: about 25 each
    for (const lm of g.landmarks) assert.ok(g.counties[lm.county].landmarks.includes(lm.id));
  }
});

test('placeholder geography is deterministic and seed-dependent', () => {
  const a = JSON.stringify({ ...generatePlaceholderGeography(7), raster: undefined });
  const b = JSON.stringify({ ...generatePlaceholderGeography(7), raster: undefined });
  const c = JSON.stringify({ ...generatePlaceholderGeography(8), raster: undefined });
  assert.equal(a, b);
  assert.notEqual(a, c);
});
