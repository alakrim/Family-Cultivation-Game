// Unified subjective belief store types (docs/13-fixes-brief.md §1 & §5).
//
// Plain JSON structures only (no Map/Set) so E3 save/load preserves everything verbatim.
// Shared by factions and individuals, and supports factions, people, counties and treasures
// as subjects (ready for Minds §5 person models and Relationships §5 secret queries).

export type HolderKind = 'faction' | 'person';
export type SubjectKind = 'faction' | 'person' | 'county' | 'treasure';
export type BeliefSource =
  | 'own'
  | 'battle'
  | 'direct'
  | 'witness'
  | 'record'
  | 'testimony'
  | 'inference'
  | 'rumour';

export interface Contradiction {
  value: number | string;
  source: BeliefSource;
  sourceId: number;
  confidence: number;
  year: number;
}

export interface Belief {
  subjectKind: SubjectKind;
  subjectId: number;
  aspect: string;
  value: number | string;
  extra?: Record<string, number | string | boolean>;
  source: BeliefSource;
  sourceId: number; // teller person id or source faction id (-1 if none)
  confidence: number; // 0..100
  year: number; // year learned or last updated
  contradictions?: Contradiction[];
}

export interface KnowingState {
  /** Keyed by `${holderKind}:${holderId}` -> `${subjectKind}:${subjectId}:${aspect}` -> Belief. */
  byHolder: Record<string, Record<string, Belief>>;
}

export interface HolderBeliefMatch {
  holderKind: HolderKind;
  holderId: number;
  belief: Belief;
}
