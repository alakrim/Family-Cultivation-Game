// The contract between the simulation and the screens (docs/16-screens-brief.md).
//
// Owned by the simulation side. The screens agent codes against it and asks for changes in
// docs/ui-notes.md; it does not edit this file.
//
// Everything here is what ONE house knows: the viewer. The player's house is a viewer like any
// other, so the same functions answer for any house (src/sim/views.ts). A screen never reads the
// world itself: what a house does not know is null, and a screen shows it as unknown. That is
// how the world stays a mystery (docs/00-north-star.md).
//
// Erasable TypeScript only (no enums, namespaces or parameter properties): Node 22.18+ runs it
// directly.

import type { HeardItem, RelationKind, Relief, RiverSize } from './map.ts';

export const SCREENS_VERSION = 3;

/** Where what we know of something came from. */
export type Source = 'own' | 'seen' | 'heard' | 'unknown';

/** A temperament trait, for our own people only. */
export type TraitName = 'ambition' | 'pride' | 'prudence' | 'ruthlessness' | 'loyalty' | 'greed' | 'guile' | 'zeal';

/** How strong a trait is, in five bands: 0 very low, 1 low, 2 middling, 3 high, 4 very high. The screen words it. */
export type Band = 0 | 1 | 2 | 3 | 4;

/** Someone's strength as we know it. Realms are 0 (mortal) .. 6, as in `REALM_NAMES`. */
export interface RealmAsKnown {
  realm: number | null; // null: unknown, or beyond what any of ours could read
  layer: number | null; // only for our own people
  farBeyond: boolean; // seemed far beyond the one of ours who saw them
  certainty: number; // 0..100
  source: Source;
  year: number | null; // when we learned it
}

/** A place in our own house. */
export type Role = 'head' | 'heir' | 'stand-in' | 'steward' | 'archivist' | 'member';

/** One row in a list of people. */
export interface PersonCard {
  id: number;
  name: string;
  female: boolean;
  ours: boolean; // a member of the viewer's house
  alive: boolean | null; // null: we do not know whether they live
  age: number | null; // null: unknown
  house: number | null; // faction id as we know it; null: none, or unknown (see houseKnown)
  houseKnown: boolean;
  realm: RealmAsKnown;
  role: Role | null; // in our house; null for others
  away: 'journey' | 'secluded' | null; // our own only
}

/** What one person feels for another: the six feelings of docs/14 §3.1. */
export interface Feelings {
  affection: number; // -100..100
  trust: number; // -100..100
  respect: number; // -100..100
  fear: number; // 0..100
  resentment: number; // 0..100
  gratitude: number; // 0..100
}

export type TieKind = 'spouse' | 'parent' | 'child' | 'sibling' | 'master' | 'disciple' | 'sworn' | 'friend' | 'rival' | 'enemy';

/** A tie between the person viewed and someone else, as far as we know of it. */
export interface TieAsKnown {
  kind: TieKind; // what the other is to the person viewed: their 'master', their 'child'…
  person: number;
  name: string;
  alive: boolean | null;
  ours: boolean;
}

/**
 * What one of ours feels for someone. We know only our own people's feelings: never what
 * others feel, not even for us.
 */
export interface FeelingAsKnown {
  from: number; // always one of ours
  to: number;
  feelings: Feelings;
}

/**
 * What one of our people believes of someone's mind (docs/15 §3.2): never the truth. The most sure
 * reading any of ours holds of them; failing that, the head's impression at one look.
 */
export interface MindRead {
  by: number; // who among ours holds it
  byName: string;
  sure: 'self' | 'one look' | 'unsure' | 'fairly sure' | 'sure';
  temperament: Record<TraitName, Band>;
  want: string | null; // what they seem to want most (a want kind), if anything was seen
  fear: string | null;
  wit: 'dull' | 'ordinary' | 'sharp' | 'brilliant'; // how sharp they seem
  year: number; // when last watched
}

export interface PersonView extends PersonCard {
  temperament: Record<TraitName, Band> | null; // our own only: as `read` has it, not as they are
  read: MindRead | null; // what our people read of their mind
  marks: { id: string; label: string }[]; // the names people give them, as far as we know them
  ties: TieAsKnown[];
  feelings: FeelingAsKnown[]; // ours: what they feel for others; others: what our people feel for them; strongest first
  wants: { kind: string; weight: number; target: number }[] | null; // our own only, strongest first
  heard: HeardItem[]; // what we heard of them lately, newest first
}

/** A house (faction) as we know it. */
export interface HouseView {
  id: number;
  name: string;
  kind: 'family' | 'sect' | 'mercenary';
  colour: string; // "#rrggbb"
  ours: boolean;
  ended: boolean | null; // null: we do not know
  seat: number | null; // county, if we know it
  head: PersonCard | null; // if we know who leads it
  heir: PersonCard | null; // our own, or a named heir we know of
  succession: 'strongest' | 'heir' | 'council' | 'eldest' | null; // our own only
  members: number | null; // our own only
  counties: number[]; // those we know it holds
  stones: number | null; // our own only
  provision: number | null; // our own only: -100 (hunger) .. 100 (plenty)
  strongest: RealmAsKnown; // its strongest cultivator, as we believe
  relation: RelationKind | null; // with us; null when nothing has a name (no war, feud, alliance, truce or marriage)
  standing: number | null; // how we stand with them, -100..100
}

/** A house's story as it knows it, told at the start of a game (src/sim/start.ts). Version 2. */
export interface HouseStory {
  house: number;
  name: string;
  year: number; // the year it is told
  lines: string[]; // a few plain sentences, in order; or, written by a model, its paragraphs
  title?: string; // a model's title for it
  by?: 'model' | 'template'; // who wrote the lines (template if left out)
  facts?: string[]; // the template's lines a model wrote from, kept when it wrote
  ledger?: LedgerFacts; // the house's record as its own keeper of records knew it (docs/17 §2.4)
  fallbackReason?: string; // why the template was kept when a model was asked
}

/**
 * The house's record as one of its own kept it (src/sim/ledger.ts, docs/17 §2.4): what a model
 * may tell, in the voice of `writer`, slanted by what the writer felt. Every name, place, year and
 * number a telling may use is here.
 */
export interface LedgerFacts {
  house: string;
  kind: 'family' | 'sect' | 'mercenary';
  year: number;
  seat: string | null; // null: no seat of its own
  people: number;
  counties: number;
  founded: { year: number; by: string; splitFrom: string | null } | null; // null: before the record
  heads: LedgerHead[]; // in order; the last is the present head
  wars: LedgerWar[]; // by foe, the most fought first
  marriedInto: { house: string; marriages: number }[]; // other houses its people married into
  allies: string[];
  splits: { year: number; by: string; founded: string }[]; // those who broke away from it
  moments: { year: number; text: string }[]; // its great moments, as the chronicle tells them
  strongest: { name: string; sex: 'man' | 'woman'; realm: string } | null;
  now: { war: string[]; feud: string[] };
  writer: LedgerWriter | null; // null: no one of the house to write it
}

export interface LedgerHead {
  name: string;
  sex: 'man' | 'woman';
  from: number | null; // the year they took the seat; null: before the record
  to: number | null; // the year they left it; null: they hold it now
  came: string; // how they came to it: 'founded the house', 'named heir', 'chosen by the elders', 'seized it', ...
  ended: string | null; // how it ended: 'died (illness)', 'overthrown', 'gave up the seat', 'beaten in a challenge', 'left the seat'; null: still head
  realm: string | null;
  marks: string[]; // what the house called them
}

export interface LedgerWar {
  foe: string;
  first: number; // year of the first declaration
  last: number;
  times: number; // declarations
  won: number; // battles
  lost: number;
  fell: number; // of the house's people
  took: number; // counties
  gave: number;
}

/** Who kept the house's ledgers, and what slants their telling: a living person, real feelings. */
export interface LedgerWriter {
  name: string;
  role: 'keeper of the records' | 'former head' | 'elder';
  sex: 'man' | 'woman';
  age: number;
  bornInto: string | null; // the house they were born into; null: none (a mortal or wandering household)
  married: { year: number; to: string; sex: 'man' | 'woman' } | null; // their marriage, if the record holds it
  since: number | null; // the year they began keeping the record
  realm: string | null;
  marks: string[];
  blood: boolean; // of the house's own blood (families), or married or taken in
  admired: string[]; // people they held dear or in awe
  resented: string[]; // people and houses they hold grudges against
}

// ------------------------------------------------------------ the world scroll (version 3)

/** Someone great, as the house has heard of them. Strength is a realm's name as believed. */
export interface ScrollFigure {
  name: string | null; // null: the report named no one
  house: string | null; // as heard; null: unknown
  realm: string | null; // as believed; null: unknown or too far beyond to read
  farBeyond: boolean; // seemed far beyond the one who saw them
  certainty: number; // 0..100
  year: number | null; // when it was heard, or when they are said to have died
  place: string | null; // county, as heard
  marks: string[]; // the names people give them, as far as the house knows them
}

/** A power the house has heard of, as it knows it. */
export interface ScrollPower {
  name: string;
  kind: 'family' | 'sect' | 'mercenary';
  seat: string | null; // county, if known
  head: string | null; // if known
  strongest: string | null; // realm name, as believed
  farBeyond: boolean;
  certainty: number; // of the strongest, 0..100
  holds: number; // counties the house knows are theirs
  relation: RelationKind | null; // with the house
}

/**
 * What the house cannot settle. `kind` says which: 'contested' (reports disagree: `claims` holds
 * them), 'farBeyond' (no one of theirs could read them), 'treasure' (a rare treasure is rumoured),
 * 'unread' (a house whose strength they do not know), 'gone' (a house of which only the name is
 * left), 'unnamed' (someone great died, and the report named no one), 'diedFar' (someone named
 * died, and no one of theirs could tell how strong they were), 'summit' (the highest realm they
 * have heard named).
 */
export interface ScrollMystery {
  kind: 'contested' | 'farBeyond' | 'treasure' | 'unread' | 'gone' | 'unnamed' | 'diedFar' | 'summit';
  subject: string; // a person, a house, an element, or a realm's name
  place: string | null;
  year: number | null;
  certainty: number | null;
  claims: string[];
}

/** The world as one house knows it, at the start of a game (src/sim/scroll.ts). Only what it knows. */
export interface ScrollFacts {
  house: string;
  kind: 'family' | 'sect' | 'mercenary';
  year: number;
  home: { county: string; circuit: string; seated: boolean; land: string; relief: Relief; river: RiverSize; coastal: boolean; landmarks: string[] } | null; // seated: their seat; else where their people are
  circuits: string[]; // circuits where they have walked, home first
  walked: number; // counties their people have seen or know well
  heardOf: number; // counties they know only by report
  powers: ScrollPower[]; // others, strongest first as believed
  strife: { a: string; b: string; kind: 'war' | 'alliance' }[]; // between others, as far as they can see
  figures: ScrollFigure[]; // the greatest living they have heard of, strongest first
  fallen: ScrollFigure[]; // the great they have heard died
  mysteries: ScrollMystery[];
}

/** The scroll's words: a title and paragraphs. */
export interface ScrollText {
  title: string;
  paragraphs: string[];
}

/** The scroll as kept with the world: written once, by the template or by a language model from the same facts. */
export interface WorldScroll {
  house: number;
  year: number;
  facts: ScrollFacts;
  text: ScrollText;
  by: 'model' | 'template';
  fallbackReason?: string; // why the template was used when a model was asked
}

// ------------------------------------------------------------ the head's seat (version 3)

/** One course the council may take, and how the elders stand on it. */
export interface CouncilOption {
  kind: 'consolidate' | 'expand' | 'raid' | 'war' | 'peace' | 'ally' | 'recruit';
  target: number; // county (expand) or house id; -1 if none
  label: string;
  favour: number[]; // elders whose first choice it is
  resent: number[]; // elders who would hold it against the head if they ordered it over them
}

/**
 * Our own council as its head sees it before it meets (docs/17 §3): the courses open to it, where
 * each elder leans, what it would do left to itself, and the head's order if they gave one.
 */
export interface CouncilView {
  house: number;
  meets: { year: number; xun: number; inXuns: number }; // when it next meets
  head: PersonCard | null; // who sits in the head's seat
  canOrder: boolean; // the leader sits there and is at hand: they may order the course
  elders: { person: PersonCard; weight: number; choice: number }[]; // choice: index into options
  options: CouncilOption[];
  wouldChoose: number; // what the council does left to itself, the head voting by temperament
  ordered: number | null; // the head's order, if it is one of the options
}

/** The head's standing orders (docs/17 §3). Null: the head follows their own temperament. */
export interface HeadOrders {
  course: { kind: CouncilOption['kind']; target: number } | null;
  heir: number | null;
  treasureTo: number | null;
  storedTreasures?: string[]; // elements of unused treasures currently held in our store
  mortalsPerCounty: number | null;
  mortalsByTemperament: number; // what the head would keep, left to themself
}

// ------------------------------------------------------------ acts (docs/14 §3.5)

export type ActKind = 'gift' | 'favour' | 'callIn' | 'apologise' | 'marriage' | 'sworn' | 'against';

/** What our head may do toward someone (src/sim/head.ts `actsView`). Null where the head cannot act. */
export interface ActsView {
  person: number;
  stones: number; // in our treasury, to give from
  theyOwe: number; // what they owe our head (a head knows whom they helped)
  weOwe: number; // what our head owes them
  matches: PersonCard[]; // our members who may marry them, if they are of another house
  about: PersonCard[]; // those our head could speak against to them (people our head knows of)
  open: ActKind[]; // the acts open now
}

/** How an act was answered, in a plain sentence. */
export interface ActOutcome {
  act: ActKind;
  yes: boolean;
  text: string;
  stones?: number; // moved, if any
}

// ------------------------------------------------------------ moments (version 3)

export type MomentKind =
  | 'council' | 'death' | 'death.mortal' | 'death.head' | 'succession' | 'birth' | 'breakthrough' | 'breakthrough.great'
  | 'war' | 'battle' | 'land' | 'plot' | 'peace' | 'refused' | 'bond' | 'faith' | 'schism' | 'expert' | 'house' | 'scheme';

/**
 * Something that concerns the house, for its head (docs/17 §4): its own events, which it knows
 * as they happen, and what it hears. `pause`: whether it stops the clock by default.
 */
export interface Moment {
  id: string; // stable: kind, tick and source
  kind: MomentKind;
  title: string;
  text: string; // as the house knows it
  year: number;
  people: number[];
  houses: number[];
  county: number | null;
  weight: 1 | 2 | 3;
  pause: boolean;
}
