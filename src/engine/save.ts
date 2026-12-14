// E3: Save and load a world (docs/11-engine-brief.md §2 E3).
//
// Browser-safe (zero Node imports). Preserves every part of World state, including
// geography (`w.geo`) and news (`w.news`). Omits `w.living` from the serialized people
// payload and stores only `livingIds` so people are never duplicated and `loadWorld`
// restores exact object references (`loaded.living[i] === loaded.people[id]`), even
// for mid-year saves before xun 0 prunes newly dead people.
// Caches keyed by `w.geo` (src/sim/reach.ts WeakMaps) are never saved and rebuild on demand.

import type { World } from '../sim/types.ts';

export const SAVE_VERSION = 1;

export interface SaveEnvelope {
  version: number;
  livingIds: number[];
  world: Omit<World, 'living'>;
}

/** Serialize a world to a versioned JSON string without mutating `w`. */
export function saveWorld(w: World): string {
  const { living, ...rest } = w;
  const payload: SaveEnvelope = {
    version: SAVE_VERSION,
    livingIds: living.map((p) => p.id),
    world: rest,
  };
  return JSON.stringify(payload);
}

/** Parse a versioned save string and reconstruct a live `World` with intact `w.living` references. */
export function loadWorld(text: string): World {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (err) {
    throw new Error(`Invalid save file: malformed JSON (${err instanceof Error ? err.message : String(err)})`);
  }

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Invalid save file: expected a JSON object');
  }

  const env = raw as Partial<SaveEnvelope>;
  if (typeof env.version !== 'number') {
    throw new Error('Invalid save file: missing numeric version');
  }
  if (env.version !== SAVE_VERSION) {
    throw new Error(`Unsupported save version: got ${env.version}, expected ${SAVE_VERSION}`);
  }
  if (!Array.isArray(env.livingIds)) {
    throw new Error('Invalid save file: missing livingIds array');
  }
  if (!env.world || typeof env.world !== 'object' || Array.isArray(env.world)) {
    throw new Error('Invalid save file: missing world object');
  }

  const world = env.world as World;
  if (!Array.isArray(world.people) || !Array.isArray(world.factions) || !Array.isArray(world.counties)) {
    throw new Error('Invalid save file: world is missing core arrays (people, factions, counties)');
  }
  if (!world.geo || !Array.isArray(world.geo.counties) || !Array.isArray(world.geo.edges)) {
    throw new Error('Invalid save file: world is missing geography (geo)');
  }

  const living = new Array(env.livingIds.length);
  for (let i = 0; i < env.livingIds.length; i++) {
    const id = env.livingIds[i];
    if (typeof id !== 'number' || !Number.isInteger(id) || id < 0 || id >= world.people.length) {
      throw new Error(`Invalid save file: livingIds[${i}] = ${String(id)} is out of range`);
    }
    const person = world.people[id];
    if (!person || person.id !== id) {
      throw new Error(`Invalid save file: people[${id}] does not match id ${id}`);
    }
    living[i] = person;
  }

  world.living = living;
  return world;
}
