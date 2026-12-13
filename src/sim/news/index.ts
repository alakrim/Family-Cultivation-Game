// News and impressions (docs/08-news-brief.md): who sees what happens, what they
// make of it, how word of it travels, impressions of strength and hiding it, and
// marks for what people have become. Owned by the news agent (AGENTS.md).
//
// The simulation calls `newsYear` once a year at its end and adds `newsDigest` to
// the yearly state hash (`src/sim/step.ts`). All state lives strictly under `w.news`.

import type { World } from '../types.ts';
import type { Tuning } from '../tuning.ts';
import { buildNewsDigest, ensureNewsState, newsStepYear } from './witness.ts';

/** Once a year, at its end, after everything else that happened in it (src/sim/step.ts). */
export function newsYear(w: World, T: Tuning): void {
  newsStepYear(w, T);
}

/** A compact, stable picture of `w.news`, added to the yearly state hash (src/sim/step.ts). */
export function newsDigest(w: World): string {
  return buildNewsDigest(w);
}

export { ensureNewsState };
export {
  PERCEPTION_TIERS,
  perceptionOf,
  perceptionLearningBonus,
  hidesStrength,
  veiledRealm,
  knowsPerson,
  glimpseChance,
  impressionOf,
} from './perception.ts';
export { factionNews, factionKnownPeople, factionKnowsExpert, factionHeardSecluded } from './beliefs.ts';
export { marksOf, knownMarks } from './marks.ts';
export type {
  DistortionKind,
  ExpertBelief,
  Impression,
  Mark,
  NewsItem,
  NewsState,
  NewsStats,
  PerceptionLearningBonus,
  SeclusionBelief,
  WitnessRecord,
} from './types.ts';
