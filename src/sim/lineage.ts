// Blood, roof and kin (owner's answer, docs/05 §5.4). A family is its blood:
// those who descend from its founder. Who was raised under its roof matters too.
// Someone who married in may live there all their life and still not be of it.

import type { Faction, Person, World } from './types.ts';
import { DEFAULT_SIM_TUNING, t } from './tuning.ts';

let memo: { world: World | null; year: number; map: Map<number, boolean> } = { world: null, year: -1, map: new Map() };

/** Does `p` descend from the founder of family `f`? (Memoised for the year.) */
export function isBlood(w: World, p: Person, f: Faction): boolean {
  if (memo.world !== w || memo.year !== w.year) memo = { world: w, year: w.year, map: new Map() };
  const key = p.id * 4096 + f.id;
  const hit = memo.map.get(key);
  if (hit !== undefined) return hit;
  let yes = f.founder === p.id;
  if (!yes) {
    const parents = [p.father, p.mother].filter((x) => x >= 0).map((x) => w.people[x]);
    // Starting members whose parents are outside the simulation: born into it means of its blood.
    yes = parents.length ? parents.some((q) => isBlood(w, q, f)) : p.bornInto === f.id;
  }
  memo.map.set(key, yes);
  return yes;
}

/** Raised under the faction's roof: lived there when they came of age, or are still a child there. */
export const raisedUnder = (w: World, p: Person, f: Faction): boolean => p.raisedIn === f.id || (w.year - p.born < t(DEFAULT_SIM_TUNING, 'life.adultAge') && p.faction === f.id);

/** 2: blood raised under the roof · 1: blood raised elsewhere · 0: married in or taken in. Only families care. */
export function legitimacy(w: World, p: Person, f: Faction): number {
  if (f.kind !== 'family') return 2;
  if (!isBlood(w, p, f)) return 0;
  return raisedUnder(w, p, f) ? 2 : 1;
}

/** Parents, children, siblings and spouse, living. */
export function closeKin(w: World, p: Person): Person[] {
  const ids = new Set<number>([p.father, p.mother, p.spouse, ...p.children]);
  for (const parent of [p.father, p.mother]) if (parent >= 0) for (const s of w.people[parent].children) ids.add(s);
  ids.delete(p.id);
  ids.delete(-1);
  return [...ids].map((id) => w.people[id]).filter((q) => q.died < 0);
}

/** How many of `p`'s close kin belong to faction `g`. */
export const kinIn = (w: World, p: Person, g: number): number => closeKin(w, p).filter((q) => q.faction === g).length;
