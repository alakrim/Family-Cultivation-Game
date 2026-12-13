// News and impressions (docs/08-news-brief.md): who sees what happens, what they
// make of it, and how word of it travels. Owned by the news agent (AGENTS.md).
//
// The simulation calls the two functions below; everything else here is the news
// agent's to design. Until it is built, both do nothing.

import type { World } from '../types.ts';
import type { Tuning } from '../tuning.ts';

/** Once a year, at its end, after everything else that happened in it (src/sim/step.ts). */
export function newsYear(_w: World, _T: Tuning): void {}

/** A compact, stable picture of `w.news`, added to the yearly state hash (src/sim/step.ts). */
export function newsDigest(_w: World): string {
  return '';
}
