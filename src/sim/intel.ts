// What a faction believes about other factions' strength and wealth (docs/03 §6:
// knowledge comes from evidence). Councils weigh war and raids on these beliefs;
// only the battle itself is decided by the truth.
//
// Evidence, best first:
//   a battle:   both sides see each other's real fighting strength;
//   watching:   counties we hold or where our people are (small error);
//   knowing:    counties next to ours, our allies' lands (larger error);
//   rumour:     anything further (large error), and only if we know nothing fresher.
// An estimate is kept until better evidence comes, so it goes stale: a quiet
// neighbour can grow strong without anyone noticing.
//
// A rival's greatest cultivator is known the same way: from sightings and news
// (`expertOf`), or from having fought them. No one knows it by being told the truth.
// What was learnt of them is remembered longer than gossip (`intel.expertYears`): a
// neighbour's great elder is not forgotten because no one spoke of them this year.

import type { Faction, World } from './types.ts';
import { div, rand } from './util.ts';
import { DEFAULT_SIM_TUNING, t, type Tuning } from './tuning.ts';
import { knowledgeOf } from './projection.ts';
import { personPower } from './power.ts';
import { factionHeardSecluded, factionKnowsExpert, factionNews } from './news/index.ts';

export interface Estimate {
  power: number;
  stones: number;
  year: number; // when it was last formed
  // The greatest of their people we have seen or heard of, and remember:
  best?: number; // their realm; -1 if only known as far beyond us
  bestPerson?: number; // who, if named; -1 if not
  bestSure?: number; // how sure we were, 0..100
  bestYear?: number; // when we last saw them or heard of them
}

const rank = (realm: number, beyond: boolean) => (beyond ? 99 : realm);

/** What a faction believes of a rival's greatest cultivator. */
export interface RivalExpert {
  realm: number; // the realm believed, 0 if none is known
  beyond: boolean; // seen or heard to be far beyond us, realm unknown
  certainty: number; // how sure, 0..100
  withdrawn: number; // how sure we are that they are in seclusion, 0..100
  person: number; // who, if named; -1 if not
}

/** Every faction's true strength, in one pass over the living. */
export function truePowers(w: World, T: Tuning): number[] {
  const s = w.factions.map(() => 0);
  for (const p of w.living) if (p.died < 0 && p.faction >= 0 && p.realm >= 1 && w.year - p.born >= t(T, 'life.adultAge')) s[p.faction] += personPower(w, T, p);
  for (const c of w.counties) if (c.owner >= 0) s[c.owner] += div(c.mortals, t(T, 'combat.levyPerMortals'));
  return s;
}

function blur(w: World, value: number, spread: number, ...key: number[]): number {
  const noise = (rand(w.seed, 'INTEL', w.year, ...key) % (2 * spread + 1)) - spread;
  return Math.max(0, div(value * (100 + noise), 100));
}

/** Every faction's greatest realm among its grown cultivators. */
export function trueBests(w: World, T: Tuning = DEFAULT_SIM_TUNING): number[] {
  const b = w.factions.map(() => 0);
  const grown = t(T, 'life.adultAge');
  for (const p of w.living) if (p.died < 0 && p.faction >= 0 && w.year - p.born >= grown && p.realm > b[p.faction]) b[p.faction] = p.realm;
  return b;
}

/** One faction's true strength: the same as `truePowers(w, T)[g]`, without counting everyone else. */
function truePowerOf(w: World, T: Tuning, g: number): number {
  let s = 0;
  for (const p of w.living) if (p.died < 0 && p.faction === g && p.realm >= 1 && w.year - p.born >= t(T, 'life.adultAge')) s += personPower(w, T, p);
  for (const c of w.counties) if (c.owner === g) s += div(c.mortals, t(T, 'combat.levyPerMortals'));
  return s;
}

/** Once a year: each faction looks at the others as far as its knowledge reaches. */
export function observeOthers(w: World, T: Tuning): void {
  const power = truePowers(w, T);
  const alive = w.factions.filter((f) => f.ended < 0);
  // Where each faction's people are, in one pass over the living.
  const homes = new Map<number, Set<number>>();
  for (const p of w.living) {
    if (p.died >= 0 || p.faction < 0) continue;
    let h = homes.get(p.faction);
    if (!h) homes.set(p.faction, (h = new Set()));
    h.add(p.county);
  }
  for (const f of alive) {
    const k = knowledgeOf(w, f.id, T, homes.get(f.id) ?? []);
    // How well we see each faction: the best knowledge we have of any county it holds or where its people are.
    const sight = new Map<number, number>();
    const see = (g: number, level: number) => sight.set(g, Math.max(sight.get(g) ?? 0, level));
    for (const c of w.counties) if (c.owner >= 0 && c.owner !== f.id) see(c.owner, k[c.id]);
    for (const [g, h] of homes) if (g !== f.id) for (const c of h) see(g, k[c]);
    f.intel ??= {};
    for (const g of alive) {
      if (g.id === f.id) continue;
      const level = sight.get(g.id) ?? 0;
      if (level === 0) continue;
      const old = f.intel[g.id];
      if (level === 1 && old && w.year - old.year < t(T, 'intel.rumourStale')) continue;
      const spread = t(T, level >= 3 ? 'intel.watched' : level === 2 ? 'intel.known' : 'intel.rumoured');
      const e: Estimate = { power: blur(w, power[g.id], spread, f.id, g.id, 0), stones: blur(w, g.stones, spread, f.id, g.id, 1), year: w.year };
      if (old?.best !== undefined) Object.assign(e, { best: old.best, bestPerson: old.bestPerson, bestSure: old.bestSure, bestYear: old.bestYear }); // a great name is not forgotten with a new count
      f.intel[g.id] = e;
    }
    // Forget factions that are gone.
    for (const id of Object.keys(f.intel)) if (w.factions[Number(id)].ended >= 0) delete f.intel[Number(id)];
  }
}

/**
 * After a battle each side knows what the other really fielded, and the greatest who fought.
 * Who did not come out is not seen: a lesser fighter does not replace a greater one remembered.
 */
export function learnFromBattle(w: World, a: Faction, d: Faction, aPower: number, dPower: number, aBest = 0, dBest = 0, T: Tuning = DEFAULT_SIM_TUNING): void {
  for (const [f, g, power, best] of [[a, d, dPower, dBest], [d, a, aPower, aBest]] as const) {
    const old = f.intel?.[g.id];
    const e: Estimate = { power, stones: old?.stones ?? g.stones, year: w.year };
    if (old?.best !== undefined) Object.assign(e, { best: old.best, bestPerson: old.bestPerson, bestSure: old.bestSure, bestYear: old.bestYear });
    if (!remembered(w, T, f, g.id) || best >= rank(e.best ?? 0, e.best === -1)) Object.assign(e, { best, bestPerson: -1, bestSure: 100, bestYear: w.year });
    (f.intel ??= {})[g.id] = e;
  }
}

/** What `f` believes about `g`. With no evidence at all, a rumour is all it has. */
export function believed(w: World, T: Tuning, f: Faction, g: number): Estimate {
  const e = f.intel?.[g];
  if (e) return e;
  const truth = truePowerOf(w, T, g);
  const spread = t(T, 'intel.rumoured');
  return { power: blur(w, truth, spread, f.id, g, 2), stones: blur(w, w.factions[g].stones, spread, f.id, g, 3), year: w.year };
}

/** What a faction has heard, read once for several questions asked together (no news comes between). */
export interface Heard {
  dead?: Set<number>;
}

/** The greatest of `g`'s people `f` remembers, unless it was long ago or `f` has heard they died. */
function remembered(w: World, T: Tuning, f: Faction, g: number, heard: Heard = {}): RivalExpert | null {
  const e = f.intel?.[g];
  if (e?.best === undefined || w.year - (e.bestYear ?? e.year) > t(T, 'intel.expertYears')) return null;
  const person = e.bestPerson ?? -1;
  if (person >= 0) {
    if (!heard.dead) {
      heard.dead = new Set();
      for (const n of factionNews(w, f.id)) if (n.subjectPerson >= 0 && n.kind.startsWith('death.')) heard.dead.add(n.subjectPerson);
    }
    if (heard.dead.has(person)) return null;
  }
  return { realm: Math.max(0, e.best), beyond: e.best === -1, certainty: e.bestSure ?? 100, withdrawn: 0, person };
}

/**
 * What `f` believes of `g`'s greatest cultivator (docs/05 §6.1, docs/08 N4): the greatest its
 * own people see or have heard of (`factionKnowsExpert`), or the greatest it remembers seeing,
 * hearing of or fighting within `intel.expertYears`. Nothing is known otherwise, however famous
 * the truth. If the one believed greatest is heard to be in seclusion, they may not come out.
 * With `remember`, what is seen or heard now is kept in memory (councils do this; a reader
 * such as a measurement script does not). `news`: share it between questions asked together.
 */
export function expertOf(w: World, T: Tuning, f: Faction, g: number, remember = false, news: Heard = {}): RivalExpert {
  const b = factionKnowsExpert(w, T, f.id, g);
  const heard: RivalExpert = { realm: b.known && !b.farBeyond ? b.bestRealm : 0, beyond: b.known && b.farBeyond, certainty: b.known ? b.certainty : 0, withdrawn: 0, person: b.known ? b.personId : -1 };
  const m = remembered(w, T, f, g, news);
  const e = f.intel?.[g];
  if (remember && b.known && e && (!m || (m.person >= 0 && m.person === heard.person) || rank(heard.realm, heard.beyond) >= rank(m.realm, m.beyond))) {
    Object.assign(e, { best: heard.beyond ? -1 : heard.realm, bestPerson: heard.person, bestSure: heard.certainty, bestYear: b.year });
  }
  const out = m && rank(m.realm, m.beyond) > rank(heard.realm, heard.beyond) ? m : heard;
  if (out.person >= 0) {
    const s = factionHeardSecluded(w, T, f.id, out.person);
    if (s.believed) out.withdrawn = s.certainty;
  }
  return out;
}
