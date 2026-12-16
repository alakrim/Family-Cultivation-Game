import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../../src/ui/session.ts';
import { buildLandscape, centre, applyProjection } from '../../src/map/landscape.ts';
import { planTown, Places } from '../../src/map/places.ts';
import { dwelling } from '../../src/map/models.ts';
import { MapCamera } from '../../vendor/atlas/src/renderer/camera.js';

function start() {
  const session = new GameSession();
  const { projection: p, ownHouse } = session.newWorld('Peony');
  const l = buildLandscape(session.getGeography()!);
  applyProjection(l, p, null);
  const seat = p.settlements.find((s) => s.county === ownHouse!.seat)!;
  return { l, p, seat };
}

test('Four Seasons places keep their footprint between observations and light only watched windows', () => {
  const { l, seat } = start();
  const known = planTown(l, seat, false),
    watched = planTown(l, seat, true);
  const layout = ({ variant, ...place }: (typeof known)[number]) => place;
  assert.deepEqual(known.map(layout), watched.map(layout));
  assert.ok(known.some((a) => a.model === 'court'));
  assert.ok(
    known
      .filter((a) => ['tower', 'hall', 'gate', 'lime', 'plank', 'reed', 'river'].includes(a.model))
      .every((a) => a.variant === 0),
  );
  assert.deepEqual(planTown(l, { ...seat, population: 0 }, true), []);
  assert.deepEqual(planTown(l, { ...seat, kind: 'ruin' }, true), []);
  const small = planTown(l, { ...seat, population: 1100, kind: 'village' }, true);
  const big = planTown(l, { ...seat, population: 84000, kind: 'city' }, true);
  assert.ok(!small.some((a) => a.model === 'court'));
  assert.ok(big.filter((a) => a.model === 'loft').length > 0);
  for (const detail of [false, true]) {
    const mesh = dwelling('lime', detail);
    assert.ok(mesh.some((v, i) => i % 6 === 3 && v < 0));
    assert.equal(mesh, dwelling('lime', detail));
  }
});

test('Instancing respects the family projection and camera distance', () => {
  const { l, p, seat } = start(),
    places = new Places(l),
    camera = new MapCamera();
  const { x: u, y: v } = centre(l.geo, seat.county);
  camera.resize(410, 800);
  camera.setState({ u, v, distance: 0.2, pitch: 1.2 }, { immediate: true });
  p.knowledge.fill(1);
  assert.deepEqual(places.visible(camera, p), []);
  p.knowledge[seat.county] = 3;
  const batches = places.visible(camera, p);
  assert.ok(batches.some((b) => b.kind === 0));
  for (const b of batches) {
    assert.ok(b.rows.every(Number.isFinite));
    assert.equal(b.rows.length % 8, 0);
    assert.equal(b.mesh.length % 18, 0);
  }
  p.knowledge.fill(0);
  assert.deepEqual(places.visible(camera, p), []);
  p.knowledge.fill(3);
  camera.setState({ distance: 2 }, { immediate: true });
  assert.deepEqual(places.visible(camera, p), []);
});
