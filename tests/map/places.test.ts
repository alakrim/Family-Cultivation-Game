import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../../src/ui/session.ts';
import { buildLandscape, centre, applyProjection } from '../../src/map/landscape.ts';
import { designTown, planTown, Places } from '../../src/map/places.ts';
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

test('county roads reach the south gate, and market doors face a matching lane', async () => {
  const { district, unit } = await import('../../src/map/streets.ts');
  const { l, p } = start();
  const city = p.settlements.find((s) => s.id === 13)!;
  const at = centre(l.geo, city.county);
  const { local } = district(l.geo.seed, city.county);
  for (const r of l.routes.filter((r) => r.a === city.county || r.b === city.county)) {
    const approach = local(r.a === city.county ? r.points[1] : r.points.at(-2)!, at);
    assert.ok(Math.hypot(approach.x, approach.y - 23) < 0.001);
  }
  const { plan, streets } = designTown(l, city, true);
  const shops = plan.filter((a) => a.model === 'awning' || a.model === 'indigo');
  assert.ok(shops.length >= 3);
  for (const a of shops) {
    const x = (a.x - at.x * 2 + 1) / unit,
      y = (a.z - at.y * 2 + 1) / unit;
    assert.ok(
      streets.some(({ points: [door, foot] }) => {
        if (Math.hypot(door.x - x, door.y - y) > 0.001) return false;
        const dx = foot.x - x,
          dy = foot.y - y;
        return (dy * Math.cos(a.yaw) - dx * Math.sin(a.yaw)) / Math.hypot(dx, dy) > 0.999;
      }),
    );
  }
  p.knowledge.fill(0);
  p.knowledge[city.county] = 3;
  applyProjection(l, p, null);
  const hidden = designTown(l, city, true);
  assert.deepEqual(hidden.plan, plan);
  assert.ok(hidden.streets.length < streets.length);
});

test('trestles require an observed crossing and disappear with the approach road', () => {
  const { l, p, seat } = start();
  const deck = designTown(l, seat, true).plan.filter((a) => a.model === 'span');
  assert.ok(deck.length > 6);
  assert.ok(deck.some((a) => l.world.terrain.sampleRiver(0.5 + a.x * 0.5, 0.5 + a.z * 0.5) > 0.7));
  p.knowledge.fill(0);
  p.knowledge[seat.county] = 3;
  applyProjection(l, p, null);
  assert.equal(designTown(l, seat, true).plan.filter((a) => a.model === 'span').length, 0);
});

test('stepped gables sit on lime houses and workyards join existing plots', () => {
  const { l, p } = start();
  const city = p.settlements.find((s) => s.id === 13)!;
  const plan = planTown(l, city, true);
  for (const detail of ['firewall', 'workyard']) {
    const parts = plan.filter((a) => a.model === detail);
    assert.ok(parts.length > 0);
    for (const a of parts)
      assert.ok(
        plan.some(
          (b) =>
            (detail === 'firewall'
              ? b.model === 'lime'
              : ['plank', 'reed', 'river', 'lime', 'loft'].includes(b.model)) &&
            a.x === b.x &&
            a.z === b.z &&
            a.size === b.size &&
            a.yaw === b.yaw,
        ),
      );
  }
});
