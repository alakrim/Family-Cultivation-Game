import type { Geography, MapProjection } from '../contracts/map.ts';
import { projectFor } from '../sim/projection.ts';
import type { Tuning } from '../sim/tuning.ts';
import type { World } from '../sim/types.ts';
import { str32 } from '../sim/util.ts';
import { createWorld, type WorldOptions } from '../sim/world.ts';
import { generateGeography } from './geography.ts';

// The sole engine boundary. A save or an explicitly supplied geography wins.
export function createMapWorld(seed: string | number, options: WorldOptions = {}): World {
  const geography =
    options.geography ?? generateGeography(typeof seed === 'number' ? seed >>> 0 : str32(seed));
  return createWorld(seed, { ...options, geography });
}

// Headless hosts can use this directly. GameSession already projects its snapshots.
export function drawFamilyMap(
  view: { setState(state: { geo: Geography; projection: MapProjection }): void },
  world: World,
  viewer: number,
  tuning?: Tuning,
) {
  view.setState({ geo: world.geo, projection: projectFor(world, viewer, tuning) });
}
