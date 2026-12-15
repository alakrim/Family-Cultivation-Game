import test from 'node:test';
import assert from 'node:assert/strict';
import { generateGeography } from '../../src/map/geography.ts';
import { buildLandscape, applyProjection, positionOf, centre, rasterOf } from '../../src/map/landscape.ts';
import { createMapWorld } from '../../src/map/adapter.ts';
import { saveWorld, loadWorld } from '../../src/engine/save.ts';
import { projectFor } from '../../src/sim/projection.ts';
import { createWorld } from '../../src/sim/world.ts';

test('loading a save preserves raster, renderer terrain and crossings, including legacy land', () => {
  for (const w of [createMapWorld('Peony'), createWorld(9)]) {
    const restored = loadWorld(saveWorld(w));
    const l = buildLandscape(restored.geo);
    assert.deepEqual(l.raster, w.geo.raster);
    assert.deepEqual(l.routes, buildLandscape(w.geo).routes);
    assert.ok(l.world.terrain.elevation.every(Number.isFinite));
    assert.ok(l.routes.every((r) => r.points.length >= 2));
    const optional = { ...w.geo, raster: undefined };
    const inferred = rasterOf(optional);
    for (const c of optional.counties) assert.equal(inferred[c.y * optional.width + c.x], c.id);
  }
});

test('families share the geography but switching observers clears stale roads, colours and selection masks', () => {
  const w = createMapWorld(7);
  const l = buildLandscape(w.geo);
  const p = projectFor(w, 0);
  const { a, b } = l.routes[0];
  p.knowledge.fill(0);
  p.knowledge[a] = 3;
  p.knowledge[b] = 2;
  p.owners[a] = p.factions[0].id;
  const { geopolitics: g, fogField } = l.world;
  assert.equal(applyProjection(l, p, null), 'political');
  assert.equal(g.routes.length, 1);
  assert.equal(applyProjection(l, p, null), 'none');
  const i = l.ids.indexOf(a);
  assert.ok(g.realmMap[i]);
  assert.equal(fogField[i], 1);
  const layer = p.layers[0];
  layer.values[a] = 85;
  applyProjection(l, p, layer.id);
  assert.ok(g.realmMap[i]);
  layer.values[a] = null;
  applyProjection(l, p, layer.id);
  assert.equal(g.realmMap[i], 0);
  const other = projectFor(w, 1);
  other.knowledge.fill(0);
  other.knowledge[b] = 1;
  applyProjection(l, other, null);
  assert.equal(g.routes.length, 0);
  assert.equal(g.realms.length, 0);
  assert.equal(fogField[i], 0);
  assert.ok(g.provinceMap.every((x) => x === 0));
  const rumour = fogField[l.ids.indexOf(b)];
  assert.ok(rumour > 0 && rumour < 0.5);
});

test('journey progress follows the same road in either direction and weights legs by days', () => {
  const g = generateGeography(3),
    l = buildLandscape(g);
  const { a, b } = l.routes[0];
  const next = l.routes.find((r) => r.a === b)!;
  const at = (path: number[], progress: number) =>
    positionOf(l, { id: 5, kind: 'cultivator', faction: null, path, progress });
  assert.deepEqual(at([a, b], 0), centre(g, a));
  assert.deepEqual(at([b, a], 0), centre(g, b));
  assert.deepEqual(at([a, b], 500), at([b, a], 500));
  assert.deepEqual(at([a, b], 1000), centre(g, b));
  assert.equal(at([a, 999], 5), null);
  const progress = (1000 * l.routes[0].days) / (l.routes[0].days + next.days);
  assert.deepEqual(at([a, b, next.b], progress), centre(g, b));
});
test('the detailed terrain retains the county centres and never paints a river over the sea', () => {
  for (const seed of [0, 5, 71]) {
    const g = generateGeography(seed);
    const {
      ids,
      world: { terrain: t },
    } = buildLandscape(g);
    for (const c of g.counties) {
      const u = centre(g, c.id);
      assert.equal(ids[Math.floor(u.y * t.height) * t.width + Math.floor(u.x * t.width)], c.id);
    }
    assert.ok(t.riverFlux.some((v) => v > 0.55));
    assert.ok(t.riverFlux.every((v, i) => !v || ids[i] >= 0));
  }
});
