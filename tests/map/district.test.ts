import assert from 'node:assert/strict';
import test from 'node:test';
import { district, footprint } from '../../src/map/district.ts';
import type { ProjectedSettlement } from '../../src/contracts/map.ts';
const town: ProjectedSettlement = {
  id: 4,
  county: 4,
  owner: null,
  name: 'Test',
  population: 47000,
  kind: 'town',
};
const exits = [
  { x: 1, z: 0 },
  { x: 0, z: 1 },
  { x: 0, z: -1 },
];
test('a change of owner does not rebuild the town, a different seed changes its fabric', () => {
  const a = district(19, town, exits);
  assert.deepEqual(a, district(19, { ...town, owner: 3 }, exits));
  assert.notDeepEqual(a, district(9, town, exits));
  assert.equal(a.lots.length, footprint(town));
  assert.equal(a.lots.filter((l) => l.role === 'gate').length, 1);
  for (const l of a.lots) assert.ok(Math.hypot(l.x, l.z) < 117);
});
test('small settlements have no monumental court and ruins have no intact roofs', () => {
  const small = district(5, { ...town, population: 1200, kind: 'village' }, exits);
  assert.equal(small.court, false);
  assert.ok(small.lots.every((l) => l.storeys === 1));
  const ruin = district(5, { ...town, kind: 'ruin' }, exits);
  assert.ok(ruin.lots.every((l) => l.role === 'remnant'));
  assert.equal(ruin.lanes.length, 3);
});

import { architecture, heightAt } from '../../src/map/architecture.ts';
test('courtyard produces day shadows, selected lit windows and a compact mobile mesh', () => {
  const plan = district(19, town, exits);
  const { ground } = heightAt(() => 0.4, 0.36, 0.115, 0.5, 0.5);
  const mesh = architecture(plan, ground, true, true);
  assert.ok(mesh.vertices.byteLength < 2_200_000);
  assert.ok(mesh.mask.some((v, i) => i % 2 === 0 && v > 0));
  assert.ok(mesh.mask.some((v, i) => i % 2 === 1 && v > 0));
  const bytes = new Uint8Array(mesh.vertices.buffer);
  assert.ok(bytes.some((v, i) => i % 16 === 15 && v === 255));
  assert.equal(mesh.vertices.length % 12, 0);
  for (let i = 0; i < mesh.vertices.length; i++)
    if (i % 4 !== 3) assert.ok(Number.isFinite(mesh.vertices[i]));
});
test('individual lots within one town have independent seeds, footprints and finishes', () => {
  const d = district(19, town, exits);
  const homes = d.lots.filter((l) => l.role === 'house');
  assert.equal(new Set(homes.map((l) => l.seed)).size, homes.length);
  assert.ok(new Set(homes.map((l) => Math.floor(l.width))).size >= 3);
  assert.equal(new Set(homes.map((l) => l.thatch)).size, 2);
});
