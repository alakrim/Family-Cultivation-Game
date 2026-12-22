// The simulation's state. Integers only; ids are array indices; everything is
// iterated in id order (docs/02 §5). The world is made of people: factions
// have no will of their own (docs/00-north-star.md).

import type { Geography } from '../contracts/map.ts';
import type { WorldScroll, HouseStory } from '../contracts/screens.ts';
import type { NewsState } from './news/types.ts';
import type { BeliefSource, KnowingState } from './knowing/types.ts';
import type { ActionState, StoneAccounting } from './actions/types.ts';

/** Ticks in a year: one tick is a xun, ten days (docs/02 §4). */
export const XUN_PER_YEAR = 36;

export type Element = 'metal' | 'wood' | 'water' | 'fire' | 'earth' | 'wind' | 'thunder' | 'ice' | 'void' | 'light';

/** 0 mortal · 1 Body Constitution · 2 Qi Condensation · 3 Foundation · 4 Spirit Refinement · 5 Yang Spirit · 6 Return to the Void */
export type Realm = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export const REALM_KEYS = ['mortal', 'body', 'qi', 'foundation', 'refinement', 'yangspirit', 'returnvoid'] as const;
export const REALM_NAMES = ['Mortal', 'Body Constitution', 'Qi Condensation', 'Foundation Establishment', 'Spirit Refinement', 'Yang Spirit', 'Return to the Void'] as const;
/** The crossing into each realm, as named in tools/breakthrough.mjs. */
export const CROSSING_INTO: (string | null)[] = [null, null, 'qicondensation', 'foundation', 'refinement', 'yangspirit', 'returnvoid'];

export interface Personality {
  ambition: number; // 0..100
  pride: number;
  prudence: number;
  ruthlessness: number;
  loyalty: number;
  greed: number;
  guile: number;
  zeal: number;
}
export const TRAITS: (keyof Personality)[] = ['ambition', 'pride', 'prudence', 'ruthlessness', 'loyalty', 'greed', 'guile', 'zeal'];

/** An evidence ledger (tools/knowledge.mjs): integer weights over answers. */
export interface Ledger {
  w: number[];
  window: number;
  from: { taught: number; observed: number; records: number };
}

/** Something a person remembers about someone else. Kept small (docs/02 §7.2). */
export interface Memory {
  year: number;
  kind: 'killed_kin' | 'killed_me_nearly' | 'saved' | 'betrayed' | 'wed_into' | 'overruled' | 'humiliated' | 'helped' | 'taken_in' | 'turned_out' | 'robbed' | 'refused_seat' | 'conspired' | 'taught' | 'rivalled'
    // Acts between people (acts.ts, docs/14 §3.5): a gift taken; a debt kept or broken; an ask refused; an apology taken; being asked at all.
    | 'gift' | 'repaid' | 'broke_faith' | 'refused' | 'apologised' | 'asked'
    // Schemes (schemes.ts, docs/15 §3.4): ill heard of someone; a lie seen through; a scheme uncovered.
    | 'heard_ill' | 'lied_to' | 'schemed';
  person: number; // who it is about (-1 if a faction)
  faction: number; // the faction they belonged to then (-1 if none)
  weight: number; // -100..100, negative is a grievance
}

/**
 * What one owes another (acts.ts, docs/14 §3.3), kept by the one who owes: to whom, for what, how
 * much (1..100) when it was made, and when. It fades with the years; it is paid when called in and
 * answered, and broken when called in and refused.
 */
/**
 * A want with a plan (schemes.ts, docs/15 §3.4): years of acts toward one end, through other
 * people's hands where it must be hidden. Only those under way are kept.
 */
export interface Scheme {
  id: number;
  by: number;
  /** Undermine someone; court a patron; seize the seat of one's own house. */
  kind: 'undermine' | 'court' | 'seize';
  /** Against or toward whom. */
  target: number;
  /** The house whose seat is at stake: the one the target led when it began (undermine), or the schemer's own (seize); -1 if none. */
  seat: number;
  since: number;
  /** The year it is given up, if not done. */
  until: number;
  /** The year of the next step: a patient mind waits. */
  next: number;
  steps: number;
  /** Traces left that others may piece together. */
  clues: number;
  /** Refusals met (court). */
  refused: number;
  /** A favour granted (court): the patron has helped. */
  won?: boolean;
  /** Those spoken to lately, not spoken to again at once. */
  spoken: number[];
}

/** What one person believes of another's mind, from what they have seen of them (minds.ts, docs/15 §3.2). Can be wrong. */
export interface Reading {
  /** Of whom. */
  id: number;
  /** Their temperament as believed, 0..100 each, in the order of TRAITS. */
  traits: number[];
  /** What they are believed to want and fear most (a want or fear kind, wants.ts), '' if nothing seen. */
  want: string;
  fear: string;
  /** Their wit as believed, 0..100. */
  wit: number;
  /** How sure, 0..100: grows with watching, not with being right. */
  sure: number;
  /** Last watched. */
  year: number;
}

export interface Debt {
  to: number;
  why: 'saved' | 'helped' | 'taken_in' | 'gift';
  weight: number;
  since: number;
}

/** One acquaintance, kept by the one who feels it (bonds.ts, docs/14): whom, how warmly (-100..100), how far trusted (0..100), since and last met (years). */
export interface Bond {
  id: number;
  warmth: number;
  trust: number;
  since: number;
  seen: number;
}

/** A journey under way (journeys.ts, docs/06 §3.5). */
export interface Journey {
  why: 'treasure';
  /** What they went for: a treasure's id. */
  target: number;
  /** The county they are making for: the target's, or home on the way back. */
  to: number;
  /** The county they set out from. */
  home: number;
  /** On the way back. */
  back: boolean;
  /** The tick of their next step: the next xun on the road, or the end of a search. */
  next: number;
  /** Days already walked along the road to the next county. */
  road: number;
  /** Searches made at the place. */
  tries: number;
  /** The year they set out. */
  since: number;
}

export interface Person {
  id: number;
  name: string; // given name
  surname: string;
  female: boolean;
  born: number; // year
  died: number; // year, or -1
  cause: string; // how they died, if they did
  faction: number; // -1: no faction (a rogue, or a mortal relative)
  bornInto: number; // the faction whose household they were born into, -1 if none
  raisedIn: number; // the faction they lived in when they came of age (16), -1 if none or not yet
  county: number;
  father: number; // -1 if unknown or outside the simulation
  mother: number;
  spouse: number;
  children: number[];
  roots: Partial<Record<Element, number>>; // element -> count
  rooted: boolean;
  method: Element | null; // the element of the method they cultivate
  realm: Realm;
  layer: number; // 1-based layer within the realm
  progress: number; // permille toward the next layer
  heartDemons: number;
  daoInjuries: number;
  /** Wounded in a fight between experts: fights at reduced strength until this year. */
  woundedUntil?: number;
  killedBy?: number; // who killed them, if anyone did
  seat?: number; // a seat of their element: 2 the main seat, 1 a lesser one (docs/05 §6.3)
  marryOut?: boolean; // in hard times, means to marry into another household
  working?: boolean; // spent part of last year working for stones
  /** Withdrawn from the world for a while, and why (seclusion.ts, docs/06 §3.6). */
  secluded?: { why: 'wounds' | 'bottleneck' | 'art' | 'gains'; since: number; until: number };
  /** On the road, and why (journeys.ts, docs/06 §3.5). */
  journey?: Journey;
  arts?: number; // percent added to their strength in a fight, from arts honed in seclusion
  lifespan: number; // years
  personality: Personality;
  /** The temperament they were born with: a predisposition. Life moves `personality` from it (temper.ts). */
  nature?: Personality;
  /** What befell them this year, not tied to another person, taken in at the turn of the year (temper.ts). */
  lately?: string[];
  /** How many times each kind of experience has already taught them: the first time teaches most (temper.ts). */
  taught?: Record<string, number>;
  /** What they want most this year, strongest first (wants.ts, docs/06 §3.3). Grown people only. */
  wants?: Aim[];
  /** What they fear most this year, strongest first (wants.ts, docs/06 §3.4). */
  fears?: Aim[];
  comprehension: number; // hidden, -3..3
  fortune: number; // hidden, -3..3
  beliefs: { tides: Ledger | null; inheritance: Ledger | null; veins: Record<string, Ledger> };
  memories: Memory[];
  /** What they owe others, at most `debt.max` (acts.ts). */
  debts?: Debt[];
  /** The wit they were born with, 0..100: hidden (minds.ts, docs/15 §3.1). Set at birth; older saves get it on first use. */
  witBorn?: number;
  /** How much thought the world gives them this year: 1 the most, 3 the least; none for most people (minds.ts). */
  tier?: 1 | 2 | 3;
  /** What they believe of others' minds, from what they have seen (minds.ts, docs/15 §3.2). */
  reads?: Reading[];
  /** Acquaintances: whom they have lived alongside, how warmly and how far trusted (bonds.ts, docs/14). */
  bonds?: Bond[];
  /** Who taught them: their master now, or the last one they had (masters.ts, docs/14 §3.2). */
  master?: number;
  /** Whom they teach now (masters.ts). */
  disciples?: number[];
  /** Those they have sworn to be as kin with (masters.ts). */
  sworn?: number[];
  /** Grievance against the faction's current leader for being overruled; reset when the leader changes. */
  dissent: number;
  nextAttempt: number; // year before which they won't try a breakthrough again
}

/** A want or a fear: what, how strongly, and whom it is about (-1: no one in particular). */
export interface Aim {
  kind: string;
  weight: number;
  target: number; // a person (revenge, bond, enemy, safety), a faction (standing), or -1
}

export type FactionKind = 'family' | 'sect' | 'mercenary';
/**
 * Who leads next: the eldest line of the blood (families), the strongest (with challenges),
 * an heir the leader names, or whoever the elders elect. A custom, not a law: it is the
 * faction's own, inherited by those who break away.
 */
export type Succession = 'eldest' | 'strongest' | 'heir' | 'council';

export interface Relation {
  value: number; // -100 (blood feud) .. 100 (sworn allies)
  war: boolean;
  warSince: number; // year the current war began, or -1
  truceUntil: number; // year
  alliance: boolean;
  marriages: number; // marriages between the two, ever
}

export interface Faction {
  id: number;
  name: string;
  kind: FactionKind;
  founded: number;
  ended: number; // year, or -1
  endReason: string;
  parent: number; // faction it split from, or -1
  founder?: number; // person id of its founder, if known (a family's blood descends from them)
  leader: number; // person id, -1 if none
  succession: Succession;
  /** Under the 'heir' custom: whom the leader has named, or -1. */
  heir?: number;
  /** While the leader has been away for years: who acts for them (the heir), or -1 if the elders decide alone. */
  standIn?: number;
  /**
   * Choices of the leader that override their temperament (a player's, or an experiment's): the
   * head's will, given as orders (docs/17 §3). Carried out only while the leader is at hand.
   * - mortalsPerCounty: how many mortal kin the household keeps per county (standing).
   * - course: what the next council does; the head carries it over the elders, and those overruled
   *   remember it. One council only.
   * - heir: whom the head names heir under the 'heir' custom (standing, while they can be named).
   * - treasureTo: who receives the next treasure of the store they can use (until given).
   * - noSchemes: whoever leads starts no scheme of their own (schemes.ts); they act only as ordered.
   */
  policy?: { mortalsPerCounty?: number; course?: { kind: DecisionOption['kind']; target: number }; heir?: number; treasureTo?: number; noSchemes?: boolean };
  seat: number; // county id, -1 if landless
  stones: number; // spirit stones
  grain: number;
  colour: string;
  /** What the faction's records hold (docs/03 §6): per element tide ledgers, inheritance, veins. */
  archive: { tides: Partial<Record<Element, Ledger>>; inheritance: Ledger | null; veins: Record<string, Ledger> };
  archivist: number; // person id or -1
  relations: Record<number, Relation>; // by other faction id
  /** Who the faction believes passes roots to children (its doctrine on inheritance). */
  lastDecision: Decision | null;
  isPlayer: boolean;
  /** Not enough spirit stones for everyone's cultivation this year. */
  shortage?: boolean;
  provision?: number; // how well it has provided for its people of late: -100 hard times .. 100 prosperous
  /** The current leader's record, to notice when a new leader changes the faction's course. */
  tenure?: { leader: number; since: number; aggressive: number; decisions: number; before: number | null; legitimacy?: number; renown?: number; revered?: boolean; regentFor?: number };
  /** Plots against the leader. Hidden: only those in them know, until they come to light or strike. */
  plots?: Plot[];
  /** What its leader has been told by its people, the last `report.years` years (reports.ts). */
  heard?: Report[];
  /** The doctrine on inheritance last announced, to notice when the records change it. */
  doctrine?: string;
  /** The year each of its people fell in battle, the last ten years only. */
  fallen?: number[];
  /** What it believes about other factions' strength and stones, from evidence (intel.ts). */
  intel?: Record<number, { power: number; stones: number; year: number; known?: boolean; confidence?: number; source?: BeliefSource | 'none'; best?: number; bestPerson?: number; bestSure?: number; bestYear?: number }>;
}

/** A plot against a leader: who leads it, whom they have won over, and what they mean to do. */
export interface Plot {
  by: number;
  against: number; // the leader it targets; it lapses if they no longer lead
  since: number;
  members: number[]; // the plotter first
  aim: 'coup' | 'breakaway';
  heard?: number; // whispers of it that have reached the leader
}

/** Something a faction's leader was told: what, about whom, and by whom. Not proof. */
export interface Report {
  year: number;
  kind: string; // a template in data/content/chronicle.json, as "report.<kind>"
  people: number[]; // whom it names, then the teller last
  faction: number; // whose people it is about
}

export interface Vein {
  county: number;
  element: Element;
  grade: number; // 1..9
}

export interface CountyState {
  id: number;
  owner: number; // faction id, -1 unclaimed
  mortals: number; // people
  unrest: number; // 0..100
  veins: Vein[];
  lastRaided: number; // year
  steward: number; // the member who holds it for its owner, or -1
  /** Spirit stones circulating in this county's mortal economy (Fix 3 accounting). */
  mortalStones?: number;
}

export interface DecisionOption {
  kind: 'consolidate' | 'expand' | 'raid' | 'war' | 'peace' | 'ally' | 'recruit';
  target: number; // county or faction id, -1 if none
  label: string;
}

/** A council's choice, with every voice kept: the "why" breakdown (docs/02 §6.3). */
export interface Decision {
  year: number;
  term: number;
  chosen: DecisionOption;
  votes: { person: number; weight: number; choice: string; scores: Record<string, number> }[];
  /** Who sat in the head's seat: the leader, one acting for them, or -1 if the elders decided alone. */
  head?: number;
  /** The head carried their own order (policy.course) over the council. */
  ordered?: boolean;
}

export interface ChronicleEvent {
  year: number;
  term: number;
  kind: string;
  people: number[];
  factions: number[];
  county: number;
  text: string; // rendered from a template
  why?: string; // short reason, when a decision caused it
  notability: number; // 1 local · 2 regional · 3 great
}

export interface World {
  seed: number;
  seedText: string;
  year: number;
  tick: number; // xun since the start: 36 per year
  laws: any; // tools/laws.mjs world: { seed, laws, teaching }
  geo: Geography;
  adjacency: number[][]; // county -> neighbouring counties, sorted
  counties: CountyState[];
  people: Person[]; // everyone who ever lived, by id
  /** Derived, never saved: everyone not long dead, in id order. Pruned once a year; still check alive(). */
  living: Person[];
  factions: Faction[];
  chronicle: ChronicleEvent[];
  hashes: string[]; // one per completed year
  stats: Record<string, number>;
  treasures?: Treasure[]; // rare treasures the heights need (docs/05 §6.3)
  news?: NewsState; // who saw what, what has been heard, impressions: the news agent's (docs/08)
  seats?: Partial<Record<Element, SeatHolders>>;
  /** Unified subjective belief store for factions and individuals (Fix 1, docs/13 §1). */
  knowing?: KnowingState;
  /** Active and recent actions under the universal action lifecycle (Fix 3, docs/13 §3). */
  actions?: ActionState;
  /** Conserved spirit-stone accounting and escrow reservations (Fix 3, docs/13 §3). */
  ledger?: StoneAccounting;
  /** Words written once and kept with the world: the world scroll told at the start (docs/17 §2). Not state: no rule reads it. */
  writings?: { scroll?: WorldScroll; story?: HouseStory };
  /** Schemes under way (schemes.ts, docs/15 §3.4), and the next scheme's id. */
  schemes?: Scheme[];
  schemeIds?: number;
}

/** A rare treasure of one element: lying somewhere, held by someone, kept in a faction's store, or used up. */
export interface Treasure {
  id: number;
  element: Element;
  county: number; // where it lies, or was last seen
  appeared: number;
  holder: number; // person, or -1
  keeper: number; // faction whose store holds it, or -1
  used: boolean;
}

/** The seats of one element: one main seat, a few lesser ones held by the main holder's leave. */
export interface SeatHolders {
  main: number; // person, or -1
  lesser: number[];
}
