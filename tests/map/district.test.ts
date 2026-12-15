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
