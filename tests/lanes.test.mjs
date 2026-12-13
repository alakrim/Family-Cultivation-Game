import test from 'node:test';
import assert from 'node:assert/strict';
import { outsideLane } from '../tools/check-lanes.mjs';

test('lanes: the map agent stays in its lane, the simulation agent in its own', () => {
  assert.deepEqual(outsideLane('map', ['src/map/render.ts', 'tests/map/geo.test.mjs', 'vendor/atlas/atlas-sdk.js', 'docs/map-notes.md']), []);
  assert.deepEqual(outsideLane('map', ['src/contracts/map.ts', 'src/sim/world.ts', 'tests/laws.test.mjs', 'docs/04-map-requirements.md']), ['src/contracts/map.ts', 'src/sim/world.ts', 'tests/laws.test.mjs', 'docs/04-map-requirements.md']);
  assert.deepEqual(outsideLane('sim', ['src/map/render.ts', 'tests/map/x.test.mjs', 'docs/map-notes.md']), ['src/map/render.ts', 'tests/map/x.test.mjs', 'docs/map-notes.md']);
  assert.deepEqual(outsideLane('sim', ['src/sim/world.ts', 'src/contracts/map.ts', 'tests/sim.test.ts']), []);
});
