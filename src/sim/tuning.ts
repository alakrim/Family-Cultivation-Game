// Every number the simulation uses comes from data/tuning/*.json (docs/02 §12).
// T is one flat map: sim.json ids as they are, roots.json ids under "roots.",
// news.json ids under "news." (the news agent's file, docs/08), voice.json ids under
// "voice." (the voice layer's file, docs/09).

// @ts-ignore: plain JavaScript module
import { withOverrides } from '../../tools/tuning-overrides.mjs';
// JSON imports, not the file system, so the simulation also runs in a browser (docs/11 E2).
import sim from '../../data/tuning/sim.json' with { type: 'json' };
import roots from '../../data/tuning/roots.json' with { type: 'json' };
import news from '../../data/tuning/news.json' with { type: 'json' };
import voice from '../../data/tuning/voice.json' with { type: 'json' };

import { REALM_KEYS } from './types.ts';

const FILES: Record<string, unknown> = { sim, roots, news, voice };

// The saved values, with any overrides for this run (the dashboard: tools/tuning-overrides.mjs).
const load = (name: string) => withOverrides(name, FILES[name]);
const flat = (file: any, prefix = '') => Object.fromEntries(Object.entries(file.params).map(([id, p]: [string, any]) => [prefix + id, p.value as number]));

export type Tuning = Record<string, number>;
export const DEFAULT_SIM_TUNING: Tuning = { ...flat(load('sim')), ...flat(load('roots'), 'roots.'), ...flat(load('news'), 'news.'), ...flat(load('voice'), 'voice.') };

/** Read a tuning value; a missing id is a bug, so it throws. */
export function t(T: Tuning, id: string): number {
  const v = T[id];
  if (v === undefined) throw new Error(`missing tuning value: ${id}`);
  return v;
}

/**
 * The values of `ids`, read once per tuning and kept, for code that reads them often: a small
 * object is several times faster to read than the whole map (docs/11, engine-notes R3). Every
 * id must exist, as with `t`. A tuning is never changed once made: a changed one is a new object.
 */
export function knobs<const K extends string>(ids: readonly K[]): (T: Tuning) => Readonly<Record<K, number>> {
  const kept = new WeakMap<Tuning, Record<K, number>>();
  return (T) => {
    let k = kept.get(T);
    if (!k) {
      k = {} as Record<K, number>;
      for (const id of ids) k[id] = t(T, id);
      kept.set(T, k);
    }
    return k;
  };
}

/**
 * `<prefix>.<realm key>` by realm, read once per tuning: `perRealm('layers')(T)(p.realm)`.
 * A realm with no such value throws, as `t` would.
 */
export function perRealm(prefix: string): (T: Tuning) => (realm: number) => number {
  const kept = new WeakMap<Tuning, (realm: number) => number>();
  return (T) => {
    let get = kept.get(T);
    if (!get) {
      const v = REALM_KEYS.map((key) => T[`${prefix}.${key}`]);
      get = (realm: number) => v[realm] ?? t(T, `${prefix}.${REALM_KEYS[realm]}`);
      kept.set(T, get);
    }
    return get;
  };
}
