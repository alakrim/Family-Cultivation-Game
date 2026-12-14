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
