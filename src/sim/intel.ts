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

import type { Faction, World } from './types.ts';
import { div, rand } from './util.ts';
import { DEFAULT_SIM_TUNING, t, type Tuning } from './tuning.ts';
import { knowledgeOf } from './projection.ts';
import { personPower } from './power.ts';

export interface Estimate {
  power: number;
  stones: number;
  year: number; // when it was last formed
  best?: number; // the realm of its greatest cultivator: famous, so known to anyone who knows of the faction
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

/** One faction's greatest realm among its grown cultivators: `trueBests(w)[g]`. */
function trueBestOf(w: World, T: Tuning, g: number): number {
  let b = 0;
  const grown = t(T, 'life.adultAge');
  for (const p of w.living) if (p.died < 0 && p.faction === g && w.year - p.born >= grown && p.realm > b) b = p.realm;
  return b;
}

/** Once a year: each faction looks at the others as far as its knowledge reaches. */
export function observeOthers(w: World, T: Tuning): void {
  const power = truePowers(w, T);
  const best = trueBests(w, T);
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
      if (level === 1 && old && w.year - old.year < t(T, 'intel.rumourStale')) {
        old.best = best[g.id]; // a great cultivator's name travels further than any count of swords
        continue;
      }
      const spread = t(T, level >= 3 ? 'intel.watched' : level === 2 ? 'intel.known' : 'intel.rumoured');
      f.intel[g.id] = { power: blur(w, power[g.id], spread, f.id, g.id, 0), stones: blur(w, g.stones, spread, f.id, g.id, 1), year: w.year, best: best[g.id] };
    }
    // Forget factions that are gone.
    for (const id of Object.keys(f.intel)) if (w.factions[Number(id)].ended >= 0) delete f.intel[Number(id)];
  }
}

/** After a battle each side knows what the other really fielded. */
export function learnFromBattle(w: World, a: Faction, d: Faction, aPower: number, dPower: number, aBest = 0, dBest = 0): void {
  (a.intel ??= {})[d.id] = { power: dPower, stones: a.intel[d.id]?.stones ?? d.stones, year: w.year, best: dBest };
  (d.intel ??= {})[a.id] = { power: aPower, stones: d.intel[a.id]?.stones ?? a.stones, year: w.year, best: aBest };
}

/** What `f` believes about `g`. With no evidence at all, a rumour is all it has. */
export function believed(w: World, T: Tuning, f: Faction, g: number): Estimate {
  const e = f.intel?.[g];
  if (e) return e;
  const truth = truePowerOf(w, T, g);
  const spread = t(T, 'intel.rumoured');
  return { power: blur(w, truth, spread, f.id, g, 2), stones: blur(w, w.factions[g].stones, spread, f.id, g, 3), year: w.year, best: trueBestOf(w, T, g) };
}
