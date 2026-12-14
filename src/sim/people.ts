// People: creation, roots, personality and the small facts everything else asks.

import type { Element, Person, Personality, Realm, World } from './types.ts';
import { REALM_KEYS, TRAITS, XUN_PER_YEAR } from './types.ts';
import { cursor, clamp, div } from './util.ts';
import { givenName } from './names.ts';
import { t, type Tuning } from './tuning.ts';

export const ELEMENTS: Element[] = ['metal', 'wood', 'water', 'fire', 'earth', 'wind', 'thunder', 'ice', 'void', 'light'];
const FIVE: Element[] = ['metal', 'wood', 'water', 'fire', 'earth'];
const VARIANTS: Element[] = ['wind', 'thunder', 'ice', 'void', 'light'];

export const age = (w: World, p: Person) => w.year - p.born;
export const alive = (p: Person) => p.died < 0;
/**
 * The xun of the year on which a person does their own yearly reckoning (docs/02 §4):
 * takes in the year, weighs wants and fears, withdraws or comes out, cultivates and
 * tries to cross. Spread by id, so no single tick does everyone's.
 */
export const ownXun = (p: Person) => p.id % XUN_PER_YEAR;

/**
 * Those whose own xun it is, in the order of `w.living`: the same as filtering it by `ownXun`,
 * without looking at everyone on every xun. Kept per `w.living` array, which is only ever
 * appended to (births, newcomers) or replaced (the year's turn, a load), so each person is
 * sorted into their xun once.
 */
const buckets = new WeakMap<Person[], { seen: number; by: Person[][] }>();
export function dueOn(w: World, xun: number): readonly Person[] {
  let b = buckets.get(w.living);
  if (!b) {
    b = { seen: 0, by: Array.from({ length: XUN_PER_YEAR }, () => []) };
    buckets.set(w.living, b);
  }
  for (; b.seen < w.living.length; b.seen++) b.by[ownXun(w.living[b.seen])].push(w.living[b.seen]);
  return b.by[xun];
}
export const realmKey = (r: Realm) => REALM_KEYS[r];
export const rootCount = (p: Person) => Object.values(p.roots).reduce((a, b) => a + (b ?? 0), 0);
export const depthIn = (p: Person, e: Element | null) => (e ? p.roots[e] ?? 0 : 0);
export const fullName = (p: Person) => `${p.surname} ${p.name}`;

/** Personality: each axis is the sum of two draws, so most people sit in the middle. */
export function rollPersonality(w: World, ...key: (string | number)[]): Personality {
  const c = cursor(w.seed, 'PERSONALITY', ...key);
  const out = {} as Personality;
  for (const trait of TRAITS) out[trait] = c.range(0, 50) + c.range(0, 50);
  return out;
}

/** A child's personality leans toward a parent's (upbringing and blood), with its own draw. */
export function inheritPersonality(w: World, T: Tuning, a: Personality | null, b: Personality | null, ...key: (string | number)[]): Personality {
  const own = rollPersonality(w, ...key);
  if (!a && !b) return own;
  const out = {} as Personality;
  for (const trait of TRAITS) {
    const parent = a && b ? div(a[trait] + b[trait], 2) : (a ?? b)![trait];
    out[trait] = clamp(div(own[trait] * t(T, 'temper.inherit.own') + parent * t(T, 'temper.inherit.parents'), Math.max(1, t(T, 'temper.inherit.own') + t(T, 'temper.inherit.parents'))), 0, 100);
  }
  return out;
}

export function randomElement(w: World, T: Tuning, ...key: (string | number)[]): Element {
  const c = cursor(w.seed, 'ELEMENT', ...key);
  return c.chance(t(T, 'roots.variant.share')) ? c.pick(VARIANTS) : c.pick(FIVE);
}

/** How many roots a rooted person has (roots.json count.*). */
export function rollRootCount(w: World, T: Tuning, ...key: (string | number)[]): number {
  const c = cursor(w.seed, 'ROOTCOUNT', ...key);
  return c.weighted([
    [1, t(T, 'roots.count.1')],
    [2, t(T, 'roots.count.2')],
    [3, t(T, 'roots.count.3')],
    [4, t(T, 'roots.count.4')],
    [5, t(T, 'roots.count.5')],
    [6 + c.below(4), t(T, 'roots.count.6plus')],
  ]);
}

/** Roots for someone with no known parents (founders, commoners, outsiders). */
export function rollRoots(w: World, T: Tuning, lean: Element | null, ...key: (string | number)[]): Partial<Record<Element, number>> {
  const n = rollRootCount(w, T, ...key);
  const roots: Partial<Record<Element, number>> = {};
  const c = cursor(w.seed, 'ROOTS', ...key);
  for (let i = 0; i < n; i++) {
    const e = lean && c.chance(t(T, 'roots.inherit.sameType')) ? lean : randomElement(w, T, ...key, i);
    roots[e] = (roots[e] ?? 0) + 1;
  }
  return roots;
}

/** The element with the most roots (ties: the first in ELEMENTS order). */
export function strongest(roots: Partial<Record<Element, number>>): Element | null {
  let best: Element | null = null;
  for (const e of ELEMENTS) if ((roots[e] ?? 0) > 0 && (best === null || roots[e]! > roots[best]!)) best = e;
  return best;
}

export function lifespanFor(w: World, T: Tuning, realm: Realm, ...key: (string | number)[]): number {
  const base = t(T, `lifespan.${REALM_KEYS[realm]}`);
  const spread = div(base * t(T, 'lifespan.spread'), 100);
  return base + cursor(w.seed, 'LIFESPAN', realm, ...key).range(-spread, spread);
}

export interface NewPerson {
  name?: string;
  surname: string;
  female: boolean;
  born: number;
  faction: number;
  county: number;
  father?: number;
  mother?: number;
  roots?: Partial<Record<Element, number>>;
  realm?: Realm;
  layer?: number;
  personality?: Personality;
  bornInto?: number;
}

export function newPerson(w: World, T: Tuning, f: NewPerson): Person {
  const id = w.people.length;
  const roots = f.roots ?? {};
  const rooted = Object.values(roots).some((v) => (v ?? 0) > 0);
  const realm: Realm = f.realm ?? 0;
  const c = cursor(w.seed, 'HIDDEN', id);
  const p: Person = {
    id,
    name: f.name ?? givenName(w.seed, id),
    surname: f.surname,
    female: f.female,
    born: f.born,
    died: -1,
    cause: '',
    faction: f.faction,
    // Born to known parents: born into their household. Otherwise, from outside.
    bornInto: f.bornInto ?? ((f.father ?? -1) >= 0 || (f.mother ?? -1) >= 0 ? f.faction : -1),
    raisedIn: -1,
    county: f.county,
    father: f.father ?? -1,
    mother: f.mother ?? -1,
    spouse: -1,
    children: [],
    roots,
    rooted,
    method: rooted ? strongest(roots) : null,
    realm,
    layer: f.layer ?? (realm > 0 ? 1 : 0),
    progress: 0,
    heartDemons: c.range(0, t(T, 'birth.heartDemonsMax')),
    daoInjuries: 0,
    lifespan: lifespanFor(w, T, realm, id),
    personality: f.personality ?? rollPersonality(w, id),
    comprehension: c.range(-3, 3),
    fortune: c.range(-3, 3),
    beliefs: { tides: null, inheritance: null, veins: {} },
    memories: [],
    dissent: 0,
    nextAttempt: 0,
  };
  if (w.year - p.born >= t(T, 'life.adultAge')) p.raisedIn = p.bornInto;
  p.nature = { ...p.personality }; // the predisposition they were born with; life moves the rest (temper.ts)
  w.people.push(p);
  w.living.push(p);
  if (p.father >= 0) w.people[p.father].children.push(id);
  if (p.mother >= 0) w.people[p.mother].children.push(id);
  return p;
}

export function marry(w: World, a: Person, b: Person): void {
  a.spouse = b.id;
  b.spouse = a.id;
}

/** Kin within two steps: parents, children, siblings, grandparents, grandchildren, spouse. */
export function isCloseKin(w: World, a: Person, b: Person): boolean {
  if (a.id === b.id || a.spouse === b.id) return true;
  const parents = (p: Person) => [p.father, p.mother].filter((x) => x >= 0);
  const pa = parents(a);
  const pb = parents(b);
  if (pa.includes(b.id) || pb.includes(a.id)) return true;
  if (pa.some((x) => pb.includes(x))) return true;
  const gpa = pa.flatMap((x) => parents(w.people[x]));
  const gpb = pb.flatMap((x) => parents(w.people[x]));
  if (gpa.includes(b.id) || gpb.includes(a.id)) return true;
  return gpa.some((x) => gpb.includes(x)); // first cousins
}

/** Put `p` in `list` (kept in id order) unless already there. */
export function insertById(list: Person[], p: Person): void {
  if (!list.length || list[list.length - 1].id < p.id) {
    list.push(p);
    return;
  }
  let lo = 0;
  let hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid].id < p.id) lo = mid + 1;
    else hi = mid;
  }
  if (list[lo] !== p) list.splice(lo, 0, p);
}

/**
 * Who may be in each faction, so finding its members need not look at everyone. Kept per
 * `w.living` array (built when it is new, extended as people are added to it); a person
 * joins a faction only through `setFaction`, which keeps it whole. Leaving or dying needs
 * nothing: every answer is checked against `faction` and `died` as they are now.
 * (tests/sim-speed.test.ts fails if `faction` is set to a faction anywhere else.)
 */
interface Rolls {
  living: Person[];
  seen: number;
  by: Map<number, Person[]>;
}
const rollsOf = new WeakMap<World, Rolls>();
function rolls(w: World): Rolls {
  let r = rollsOf.get(w);
  if (!r || r.living !== w.living) {
    r = { living: w.living, seen: 0, by: new Map() };
    rollsOf.set(w, r);
  }
  for (; r.seen < w.living.length; r.seen++) {
    const p = w.living[r.seen];
    if (p.faction < 0) continue;
    let list = r.by.get(p.faction);
    if (!list) r.by.set(p.faction, (list = []));
    insertById(list, p);
  }
  return r;
}

/** `p` joins faction `f` (or none, -1). The one way to put someone in a faction. */
export function setFaction(w: World, p: Person, f: number): void {
  p.faction = f;
  if (f < 0) return;
  const r = rollsOf.get(w);
  if (!r || r.living !== w.living) return; // built afresh at the next look
  let list = r.by.get(f);
  if (!list) r.by.set(f, (list = []));
  insertById(list, p);
}

/** Living members of a faction, in id order (the order of `w.living`). A new list each time. */
export function members(w: World, faction: number): Person[] {
  if (faction < 0) return w.living.filter((p) => p.faction === faction && p.died < 0);
  const r = rolls(w);
  const list = r.by.get(faction);
  if (!list) return [];
  const out = list.filter((p) => p.faction === faction && p.died < 0);
  if (out.length !== list.length) r.by.set(faction, out.slice());
  return out;
}

export function cultivators(w: World, faction: number): Person[] {
  return members(w, faction).filter((p) => p.realm >= 2);
}
