// Every number the simulation uses comes from data/tuning/*.json (docs/02 §12).
// T is one flat map: sim.json ids as they are, roots.json ids under "roots.".

import { readFileSync } from 'node:fs';

const load = (name: string) => JSON.parse(readFileSync(new URL(`../../data/tuning/${name}.json`, import.meta.url), 'utf8'));
const flat = (file: any, prefix = '') => Object.fromEntries(Object.entries(file.params).map(([id, p]: [string, any]) => [prefix + id, p.value as number]));

export type Tuning = Record<string, number>;
export const DEFAULT_SIM_TUNING: Tuning = { ...flat(load('sim')), ...flat(load('roots'), 'roots.') };

/** Read a tuning value; a missing id is a bug, so it throws. */
export function t(T: Tuning, id: string): number {
  const v = T[id];
  if (v === undefined) throw new Error(`missing tuning value: ${id}`);
  return v;
}
