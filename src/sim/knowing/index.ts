// Unified subjective belief store (docs/13-fixes-brief.md §1 & §5).

export {
  ensureKnowing,
  recordBelief,
  getBelief,
  beliefsOf,
  forgetBelief,
  forgetHolder,
  forgetSubject,
  whoKnows,
  knowingDigest,
} from './store.ts';
export type { BeliefInput } from './store.ts';

export { ensureKnowingSync, forgetGoneTreasure } from './sync.ts';

export type {
  Belief,
  BeliefSource,
  Contradiction,
  HolderBeliefMatch,
  HolderKind,
  KnowingState,
  SubjectKind,
} from './types.ts';
