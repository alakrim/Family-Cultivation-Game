// Minds (docs/15 §3.1–3.2, step M1): wit, how much thought the world gives each mind, and what
// people read of one another's minds.
//
// Wit is how well a person thinks. It is hidden, and apart from temperament and from talent: a
// brilliant mortal steward is possible, and so is a dull Spirit Refinement elder. It is born, with
// a long tail (most ordinary, a few sharp, very few brilliant, a little from the parents), grows
// with the years lived as a grown person up to a cap, and wanes near the end of a life.
//
// Tiers are level of detail, not kinds of people. Each year the world ranks its grown people by
// wit and by what rides on their choices (leading a house, realm) and gives the first few the most
// thought: they watch more people, more closely. The first tier needs a sharp mind; the others mix
// wit and stake. Most people are in none: they go by what they feel (bonds.ts) and read no one.
//
// Reading: once a year, on their own xun, a mind with a tier watches the people who matter to it
// and updates what it believes of their temperament, their strongest want and fear, and their
// wit. What it sees is the truth blurred: less by its own wit, more by the other's guile and wit,
// more again from afar. A reading can be wrong, and is acted on all the same.

import type { Faction, Person, Reading, World } from './types.ts';
import { TRAITS } from './types.ts';
import { knobs, type Tuning } from './tuning.ts';
import { clamp, div, below, roll } from './util.ts';
import { age, alive } from './people.ts';
import { WANTS, FEARS } from './wants.ts';
import { factionKnownPeople } from './news/index.ts';

const knob = knobs([
  'life.adultAge',
  'wit.brilliantPermille', 'wit.sharpPermille', 'wit.dullPermille', 'wit.brilliant', 'wit.sharp', 'wit.dull', 'wit.inheritPercent',
  'wit.growMax', 'wit.yearsPerPoint', 'wit.waneFromPercent', 'wit.waneYearsPerPoint',
  'mind.tier1.max', 'mind.tier2.max', 'mind.tier2.score', 'mind.tier3.max', 'mind.tier3.score',
  'mind.stake.head', 'mind.stake.perRealm',
  'read.max.1', 'read.max.2', 'read.max.3',
  'read.spread', 'read.spreadMin', 'read.spreadMax', 'read.witPull', 'read.hidePull', 'read.farPercent',
  'read.learn', 'read.learnFar', 'read.sure', 'read.sureFar', 'read.keepYears',
  'read.aim.base', 'read.aim.witPull', 'read.aim.hidePull', 'read.aim.far', 'read.aim.min', 'read.aim.max',
  'read.project', 'read.projectWitPull', 'read.mask', 'read.maskSee',
  'read.face.ambition', 'read.face.pride', 'read.face.prudence', 'read.face.ruthlessness', 'read.face.loyalty', 'read.face.greed', 'read.face.guile', 'read.face.zeal',
  'council.advisorWit',
]);

// ------------------------------------------------------------------ wit

/** Born wit: a long tail by bands, pulled a little toward the parents' (when known). */
function rollWit(w: World, T: Tuning, p: Person, keep: boolean): number {
  const K = knob(T);
  const r = below(1000, w.seed, 'WIT', p.id);
  const band = (lo: number, hi: number) => lo + below(hi - lo + 1, w.seed, 'WIT/band', p.id);
  let v: number;
  if (r < K['wit.brilliantPermille']) v = band(K['wit.brilliant'], 100);
  else if (r < K['wit.brilliantPermille'] + K['wit.sharpPermille']) v = band(K['wit.sharp'], K['wit.brilliant'] - 1);
  else if (r < K['wit.brilliantPermille'] + K['wit.sharpPermille'] + K['wit.dullPermille']) v = band(0, K['wit.dull'] - 1);
  // Ordinary: the mean of two draws, so most sit near the middle of the band.
  else v = div(band(K['wit.dull'], K['wit.sharp'] - 1) + K['wit.dull'] + below(K['wit.sharp'] - K['wit.dull'], w.seed, 'WIT/two', p.id), 2);
  const parents = [p.father, p.mother].filter((id) => id >= 0 && w.people[id]).map((id) => witBornOf(w, T, w.people[id], keep));
  if (parents.length) {
    const mean = div(parents.reduce((a, b) => a + b, 0), parents.length);
    v += div((mean - 50) * K['wit.inheritPercent'], 100);
  }
  return clamp(v, 0, 100);
}

/**
 * The wit a person was born with. Rolled at birth; for people from older saves, on first use (the
 * same value either way). `keep` false: rolled and not stored, for views, which change nothing.
 */
export function witBornOf(w: World, T: Tuning, p: Person, keep = true): number {
  if (p.witBorn !== undefined) return p.witBorn;
  const v = rollWit(w, T, p, keep);
  if (keep) p.witBorn = v;
  return v;
}

/** Wit now: born, grown by the years lived as a grown person (up to a cap), waning near the end of a life. */
export function witOf(w: World, T: Tuning, p: Person, keep = true): number {
  const K = knob(T);
  const years = age(w, p);
  const grown = Math.min(K['wit.growMax'], div(Math.max(0, years - K['life.adultAge']), Math.max(1, K['wit.yearsPerPoint'])));
  const waneFrom = div(p.lifespan * K['wit.waneFromPercent'], 100);
  const wane = years > waneFrom ? div(years - waneFrom, Math.max(1, K['wit.waneYearsPerPoint'])) : 0;
  return clamp(witBornOf(w, T, p, keep) + grown - wane, 0, 100);
}

/** 'brilliant', 'sharp', 'ordinary' or 'dull': for tools and the developer, never shown to a player as truth. */
export function witBand(T: Tuning, wit: number): 'brilliant' | 'sharp' | 'ordinary' | 'dull' {
  const K = knob(T);
  return wit >= K['wit.brilliant'] ? 'brilliant' : wit >= K['wit.sharp'] ? 'sharp' : wit >= K['wit.dull'] ? 'ordinary' : 'dull';
}

// ------------------------------------------------------------------ tiers

const leads = (w: World, p: Person) => p.faction >= 0 && w.factions[p.faction]?.leader === p.id;

/** What rides on a person's choices: leading a house, and realm. */
export function stakeOf(w: World, T: Tuning, p: Person): number {
  const K = knob(T);
  return (leads(w, p) ? K['mind.stake.head'] : 0) + p.realm * K['mind.stake.perRealm'];
}

/**
 * Once a year: rank the grown by wit and stake, and give the first few a tier. Tier 1 is for
 * sharp minds only, the most at stake first; tiers 2 and 3 for the next, above a score.
 */
export function mindsYear(w: World, T: Tuning): void {
  const K = knob(T);
  for (const p of w.living) delete p.tier; // the dead of this year included
  const ranked = w.living
    .filter((p) => alive(p) && age(w, p) >= K['life.adultAge'])
    .map((p) => {
      const wit = witOf(w, T, p);
      return { p, wit, score: wit + stakeOf(w, T, p) };
    })
    .sort((a, b) => b.score - a.score || a.p.id - b.p.id);
  let n1 = 0;
  let n2 = 0;
  let n3 = 0;
  for (const r of ranked) {
    const p = r.p;
    if (n1 < K['mind.tier1.max'] && r.wit >= K['wit.sharp']) ((p.tier = 1), n1++);
    else if (n2 < K['mind.tier2.max'] && r.score >= K['mind.tier2.score']) ((p.tier = 2), n2++);
    else if (n3 < K['mind.tier3.max'] && r.score >= K['mind.tier3.score']) ((p.tier = 3), n3++);
    // Out of the tiers: old readings are let go once stale.
    if (!p.tier && p.reads) {
      p.reads = p.reads.filter((x) => w.year - x.year <= K['read.keepYears']);
      if (!p.reads.length) delete p.reads;
    }
  }
}

// ------------------------------------------------------------------ reading people

export const readingOf = (p: Person, of: number): Reading | undefined => p.reads?.find((x) => x.id === of);

/** Whom a mind watches, most important first: its leader, spouse, known heads of houses its own deals with, oath and debt, grudges, then friends and kin. Close: seen up close lately. */
function watched(w: World, T: Tuning, p: Person, cap: number): { q: Person; close: boolean }[] {
  const ids: number[] = [];
  const add = (id: number) => {
    if (id >= 0 && id !== p.id && !ids.includes(id)) ids.push(id);
  };
  const f = p.faction >= 0 ? w.factions[p.faction] : null;
  const knownByHouse = f ? factionKnownPeople(w, f.id) : null;
  const knownLeader = (other: number): number => {
    const lid = w.factions[other]?.leader ?? -1;
    if (lid < 0) return -1;
    if (knownByHouse?.has(lid) || p.bonds?.some((b) => b.id === lid) || p.memories.some((m) => m.person === lid)) return lid;
    return -1;
  };
  if (f) add(f.leader);
  add(p.spouse);
  if (f) for (const other of Object.keys(f.relations).map(Number).sort((a, b) => a - b)) if (f.relations[other] && (f.relations[other].war || f.relations[other].alliance)) add(knownLeader(other));
  for (const id of p.sworn ?? []) add(id);
  add(p.master ?? -1);
  for (const d of p.debts ?? []) add(d.to);
  const grudges = new Map<number, number>();
  for (const m of p.memories) if (m.person >= 0 && m.weight < 0) grudges.set(m.person, (grudges.get(m.person) ?? 0) - m.weight);
  for (const [id] of [...grudges].sort((a, b) => b[1] - a[1] || a[0] - b[0])) add(id);
  for (const b of [...(p.bonds ?? [])].sort((a, b) => b.warmth + b.trust - (a.warmth + a.trust) || a.id - b.id)) add(b.id);
  for (const id of [p.father, p.mother, ...p.children, ...(p.disciples ?? [])]) add(id);
  if (f) for (const other of Object.keys(f.relations).map(Number).sort((a, b) => a - b)) add(knownLeader(other));
  const out: { q: Person; close: boolean }[] = [];
  for (const id of ids) {
    const q = w.people[id];
    if (!q || !alive(q)) continue;
    const bond = p.bonds?.find((b) => b.id === id);
    const kin = id === p.spouse || id === p.father || id === p.mother || p.children.includes(id);
    out.push({ q, close: q.faction === p.faction && p.faction >= 0 ? true : kin || (bond !== undefined && w.year - bond.seen <= 2) });
    if (out.length >= cap) break;
  }
  return out;
}

/** How well `q` hides their mind, 0..100: guile and wit. */
export const hideOf = (w: World, T: Tuning, q: Person, keep = true): number => div(q.personality.guile + witOf(w, T, q, keep), 2);

/** One year's look at `q` by `p`, against what `p` believed before (`old`): the truth, blurred. Changes nothing. */
function look(w: World, T: Tuning, p: Person, q: Person, close: boolean, old: Reading | undefined, keep = true): Reading {
  const K = knob(T);
  const wit = witOf(w, T, p, keep);
  const hide = hideOf(w, T, q, keep);
  const base = clamp(K['read.spread'] + div(hide * K['read.hidePull'], 100) - div(wit * K['read.witPull'], 100), K['read.spreadMin'], K['read.spreadMax']);
  const spread = close ? base : div(base * K['read.farPercent'], 100);
  const learn = close ? K['read.learn'] : K['read.learnFar'];
  const seen = (truth: number, ...key: (string | number)[]) => clamp(truth + below(2 * spread + 1, w.seed, 'READ', w.year, p.id, q.id, ...key) - spread, 0, 100);
  const take = (was: number | undefined, now: number) => (was === undefined ? now : was + div((now - was) * learn, 100));
  // Two errors that watching longer does not wear away: one reads one's own temperament into
  // others, and sees the face others show (more, the better they hide). Wit cuts through both.
  const project = clamp(K['read.project'] - div(wit * K['read.projectWitPull'], 100), 0, 100);
  const mask = clamp(div(hide * K['read.mask'], 100) - div(wit * K['read.maskSee'], 100), 0, 100);
  const traits = TRAITS.map((k, i) => {
    const truth = q.personality[k];
    const face = K[`read.face.${k}`];
    const shown = truth + div((p.personality[k] - truth) * project, 100) + (face >= 0 ? div((face - truth) * mask, 100) : 0);
    return take(old?.traits[i], seen(shown, i));
  });
  const right = clamp(K['read.aim.base'] + div(wit * K['read.aim.witPull'], 100) - div(hide * K['read.aim.hidePull'], 100) - (close ? 0 : K['read.aim.far']), K['read.aim.min'], K['read.aim.max']);
  // What they want or fear most: seen rightly with a chance; a wrong guess only where nothing was believed before.
  const aim = (truth: string, was: string | undefined, kinds: readonly string[], key: string): string => {
    if (!truth) return was ?? '';
    if (roll(right, w.seed, 'READ/aim', w.year, p.id, q.id, key)) return truth;
    return was || kinds[below(kinds.length, w.seed, 'READ/guess', w.year, p.id, q.id, key)];
  };
  return {
    id: q.id,
    traits,
    want: aim(q.wants?.[0]?.kind ?? '', old?.want, WANTS, 'want'),
    fear: aim(q.fears?.[0]?.kind ?? '', old?.fear, FEARS, 'fear'),
    wit: take(old?.wit, seen(witOf(w, T, q, keep), 'wit')),
    sure: Math.min(100, (old?.sure ?? 0) + (close ? K['read.sure'] : K['read.sureFar'])),
    year: w.year,
  };
}

/** One year's watching of `q` by `p`, taken into what `p` believed. */
export function watch(w: World, T: Tuning, p: Person, q: Person, close: boolean): void {
  const old = readingOf(p, q.id);
  const reading = look(w, T, p, q, close, old);
  if (old) Object.assign(old, reading);
  else (p.reads ??= []).push(reading);
}

/**
 * What `p` makes of `q` at one look this year, up close, with nothing believed before: what
 * someone who has not watched them would say. Changes nothing (for views).
 */
export const glance = (w: World, T: Tuning, p: Person, q: Person): Reading => ({ ...look(w, T, p, q, true, undefined, false), sure: 0 });

/** Once a year, on their own xun: each mind with a tier watches those who matter to it. Readings of the dead are let go. */
export function readYear(w: World, T: Tuning, due: readonly Person[]): void {
  const K = knob(T);
  for (const p of due) {
    if (!alive(p)) continue;
    if (p.reads) {
      p.reads = p.reads.filter((x) => alive(w.people[x.id]));
      if (!p.reads.length) delete p.reads;
    }
    if (!p.tier) continue;
    const cap = K[`read.max.${p.tier}`];
    for (const { q, close } of watched(w, T, p, cap)) watch(w, T, p, q, close);
    // Keep only as many readings as the mind can hold: the freshest.
    if (p.reads && p.reads.length > cap * 2) p.reads = [...p.reads].sort((a, b) => b.year - a.year || b.sure - a.sure || a.id - b.id).slice(0, cap * 2);
  }
}

// ------------------------------------------------------------------ the sharp at the head's side

/**
 * Whom the head would keep at their side for counsel: the grown member they believe sharpest,
 * if they believe them sharp enough. A head who reads no one (no tier) does not see it.
 */
export function advisorOf(w: World, T: Tuning, f: Faction, head: Person, seated: ReadonlySet<number>): Person | null {
  if (!head.reads) return null;
  const min = knob(T)['council.advisorWit'];
  let best: Person | null = null;
  let bestWit = min - 1;
  for (const r of head.reads) {
    const q = w.people[r.id];
    if (!q || !alive(q) || q.faction !== f.id || seated.has(q.id) || age(w, q) < knob(T)['life.adultAge']) continue;
    if (r.wit > bestWit || (r.wit === bestWit && best && q.id < best.id)) ((best = q), (bestWit = r.wit));
  }
  return best;
}

export const tierOf = (p: Person): 1 | 2 | 3 | 4 => p.tier ?? 4;
