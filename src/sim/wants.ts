// Wants and fears (docs/06 §3.3–3.4). Once a year, every grown person weighs a short
// list of wants and fears and holds the strongest few. A want's weight is how much it
// matters to them (temperament), times how far they are from it (situation), times
// whether they believe it can be had. A fear is a want turned around: a belief that
// something will take what they hold. Every number is in data/tuning/sim.json
// (`want.*`, `fear.*`).
//
// Nothing acts on them yet: this is the first step of docs/06 §7. What a person knows
// of others' strength is, for now, the realm of someone they have dealt with; the news
// agent's impressions (docs/08) will replace it.

import type { Aim, Person, World } from './types.ts';
import { REALM_KEYS } from './types.ts';
import { clamp, div } from './util.ts';
import { t, type Tuning } from './tuning.ts';
import { age, alive } from './people.ts';
import { opinion } from './factions.ts';
import { grievance, grudgesAgainst } from './grudges.ts';
import { legitimacy } from './lineage.ts';
import { speed } from './cultivation.ts';
import { heldTreasure, needsTreasure } from './treasures.ts';

export type WantKind = 'realm' | 'treasure' | 'standing' | 'revenge' | 'heirs' | 'stones' | 'bond' | 'safety';
export type FearKind = 'early_death' | 'enemy' | 'heart' | 'loss';
export const WANTS: readonly WantKind[] = ['realm', 'treasure', 'standing', 'revenge', 'heirs', 'stones', 'bond', 'safety'];
export const FEARS: readonly FearKind[] = ['early_death', 'enemy', 'heart', 'loss'];

type Held<K extends string> = Aim & { kind: K };

const pc = (v: number, percent: number) => div(v * percent, 100);

// Every want.* and fear.* number, read once per tuning (this runs for everyone, every year).
type Knobs = Record<string, number>;
const knobsOf = new WeakMap<Tuning, Knobs>();
function knobs(T: Tuning): Knobs {
  let K = knobsOf.get(T);
  if (!K) {
    K = {};
    for (const id of KNOBS) K[id] = t(T, id);
    K['treasure.minRealm'] = t(T, 'treasure.minRealm');
    for (const key of REALM_KEYS.slice(1, 6)) {
      K[`layers.${key}`] = t(T, `layers.${key}`);
      K[`yearsPerLayer.${key}`] = t(T, `yearsPerLayer.${key}`);
    }
    knobsOf.set(T, K);
  }
  return K;
}
const KNOBS = [
  'cultivation.minSpeed',
  'fear.loss.rivalsCap',
  'fear.base',
  'fear.death.ambition',
  'fear.death.base',
  'fear.enemy.cap',
  'fear.enemy.equal',
  'fear.enemy.far',
  'fear.enemy.weaker',
  'fear.heart.min',
  'fear.heart.percent',
  'fear.held',
  'fear.loss.base',
  'fear.loss.perRival',
  'fear.min',
  'fear.prudence',
  'want.age',
  'want.bond.opinion',
  'want.heirs.age',
  'want.heirs.one',
  'want.heirs.years',
  'want.heirs.zeal',
  'want.held',
  'want.min',
  'want.realm.ambition',
  'want.realm.far',
  'want.realm.late',
  'want.realm.lateShare',
  'want.realm.zeal',
  'want.revenge.farStronger',
  'want.revenge.pride',
  'want.revenge.stronger',
  'want.safety.base',
  'want.standing.ambition',
  'want.standing.base',
  'want.standing.heard',
  'want.standing.loyalty',
  'want.standing.pride',
  'want.stones.base',
  'want.stones.rogue',
  'want.treasure.ambition',
  'want.treasure.base',
];

/** Years until the next realm at the pace they grow now, as they would reckon it. `pace` is a percent of the usual pace. */
export function yearsToNextRealm(w: World, T: Tuning, p: Person, pace = speed(w, T, p, null)): number {
  const key = REALM_KEYS[p.realm];
  const remaining = Math.max(0, (t(T, `layers.${key}`) - p.layer) * 1000 + (1000 - p.progress)); // permille of a layer
  return div(remaining * 100 * t(T, `yearsPerLayer.${key}`), 1000 * Math.max(1, pace));
}

/** How the rest of the world stands toward a person, worked out for those weighed on this xun. */
interface Context {
  grudges: Map<number, [Person, number][]>;
  leaders: Set<number>;
  /** Those alive of each element at or above each realm; counted the first time it is asked. */
  above?: Map<string, number[]>;
}

/** How many alive in `w.living` follow `method` at realm `realm` or above. */
function aboveOf(w: World, cx: Context, method: string, realm: number): number {
  if (!cx.above) {
    cx.above = new Map();
    for (const r of w.living) {
      if (!alive(r) || !r.method) continue;
      let at = cx.above.get(r.method);
      if (!at) cx.above.set(r.method, (at = new Array(REALM_KEYS.length + 1).fill(0)));
      at[r.realm]++;
    }
    for (const at of cx.above.values()) for (let i = at.length - 2; i >= 0; i--) at[i] += at[i + 1];
  }
  const at = cx.above.get(method);
  return at ? at[Math.max(0, Math.min(realm, at.length - 1))] : 0;
}

function fearsOf(w: World, T: Tuning, K: Knobs, p: Person, cx: Context): Held<FearKind>[] {
  const q = p.personality;
  const out: Held<FearKind>[] = [];
  const care = (v: number) => div(v * (K['fear.base'] + pc(q.prudence, K['fear.prudence'])), 100);
  // Dying before the next realm: the years it would take, against the years left.
  if (p.rooted && p.realm >= 1 && p.realm < 6) {
    const left = p.lifespan - age(w, p);
    // At the slowest pace there is (cultivation.minSpeed), would it take longer than the years left? Only then reckon it.
    const key = REALM_KEYS[p.realm];
    const remaining = Math.max(0, (K[`layers.${key}`] - p.layer) * 1000 + (1000 - p.progress));
    const need = div(remaining * 100 * K[`yearsPerLayer.${key}`], 1000 * K['cultivation.minSpeed']) > left ? yearsToNextRealm(w, T, p) : 0;
    if (need > left) {
      const short = clamp(div((need - Math.max(0, left)) * 100, Math.max(1, need)), 0, 100);
      out.push({ kind: 'early_death', weight: div(short * (K['fear.death.base'] + pc(q.ambition, K['fear.death.ambition'])), 100), target: -1 });
    }
  }
  // An enemy: someone who holds a grudge against them, as strong or stronger, and near.
  let enemy: Held<FearKind> | null = null;
  for (const [e, g] of cx.grudges.get(p.id) ?? []) {
    if (e.id === p.id) continue;
    const strength = e.realm > p.realm ? 100 : e.realm === p.realm ? K['fear.enemy.equal'] : K['fear.enemy.weaker'];
    const near = e.county === p.county || w.adjacency[p.county].includes(e.county) ? 100 : K['fear.enemy.far'];
    const weight = care(div(Math.min(g, K['fear.enemy.cap']) * strength * near, 10000));
    if (!enemy || weight > enemy.weight) enemy = { kind: 'enemy', weight, target: e.id };
  }
  if (enemy) out.push(enemy);
  // Heart demons running high: they matter at a breakthrough, so to cultivators.
  if (p.rooted && p.realm >= 1 && p.heartDemons >= K['fear.heart.min']) out.push({ kind: 'heart', weight: care(pc(p.heartDemons, K['fear.heart.percent'])), target: -1 });
  // Losing a treasure or a seat to someone of the same element who is rising.
  if (p.method && (heldTreasure(w, p) || (p.seat ?? 0) > 0)) {
    // Others of the same element alive at no less than a realm below them (and near the treasures' realm).
    const from = Math.max(p.realm - 1, K['treasure.minRealm'] - 1);
    const rivals = aboveOf(w, cx, p.method, from) - (p.realm >= from ? 1 : 0);
    if (rivals) out.push({ kind: 'loss', weight: care(K['fear.loss.base'] + K['fear.loss.perRival'] * Math.min(rivals, K['fear.loss.rivalsCap'])), target: -1 });
  }
  return out;
}

function wantsOf(w: World, T: Tuning, K: Knobs, p: Person, fears: Held<FearKind>[], cx: Context): Held<WantKind>[] {
  const q = p.personality;
  const years = age(w, p);
  const out: Held<WantKind>[] = [];
  // The next realm: ambition and zeal, more the nearer they are, more when time runs short.
  if (p.rooted && p.realm >= 1 && p.realm < 6) {
    const layers = K[`layers.${REALM_KEYS[p.realm]}`];
    const near = clamp(div(((p.layer - 1) * 1000 + p.progress) * 100, layers * 1000), 0, 100);
    const far = K['want.realm.far'];
    let weight = div((pc(q.ambition, K['want.realm.ambition']) + pc(q.zeal, K['want.realm.zeal'])) * (far + pc(near, 100 - far)), 100);
    if ((p.lifespan - years) * 100 <= p.lifespan * K['want.realm.lateShare']) weight += K['want.realm.late'];
    out.push({ kind: 'realm', weight, target: -1 });
  }
  // A rare treasure, at a wall only one can open.
  if (p.realm >= K['treasure.minRealm'] && needsTreasure(w, T, p)) out.push({ kind: 'treasure', weight: K['want.treasure.base'] + pc(q.ambition, K['want.treasure.ambition']), target: -1 });
  // Standing: to lead, or at least to be heard.
  const f = p.faction >= 0 ? w.factions[p.faction] : null;
  if (f && f.ended < 0 && !cx.leaders.has(p.id) && p.realm >= 1) {
    let weight = pc(q.ambition, K['want.standing.ambition']) + pc(q.pride, K['want.standing.pride']) - pc(q.loyalty, K['want.standing.loyalty']) + p.dissent - K['want.standing.base'];
    if (legitimacy(w, p, f) < 2) weight = pc(weight, K['want.standing.heard']);
    if (weight > 0) out.push({ kind: 'standing', weight, target: f.id });
  }
  // Revenge on whoever they hold most against and can hope to reach.
  let revenge: Held<WantKind> | null = null;
  const done = new Set<number>();
  for (const m of p.memories) {
    if (m.weight >= 0 || m.person < 0 || m.person === p.id || done.has(m.person)) continue;
    done.add(m.person);
    const e = w.people[m.person];
    if (!alive(e)) continue;
    const reach = e.realm <= p.realm ? 100 : e.realm === p.realm + 1 ? K['want.revenge.stronger'] : K['want.revenge.farStronger'];
    const weight = div(grievance(p, e.id) * (q.ruthlessness + pc(q.pride, K['want.revenge.pride'])) * reach, 10000);
    if (!revenge || weight > revenge.weight) revenge = { kind: 'revenge', weight, target: e.id };
  }
  if (revenge) out.push(revenge);
  // Heirs with roots: zeal for the blood, growing over the years, less with each rooted child.
  const from = K['want.heirs.age'];
  if (years > from) {
    const rooted = p.children.filter((c) => w.people[c].rooted && alive(w.people[c])).length;
    const lack = rooted === 0 ? 100 : rooted === 1 ? K['want.heirs.one'] : 0;
    const grown = Math.min(100, div((years - from) * 100, K['want.heirs.years']));
    const weight = div(pc(q.zeal, K['want.heirs.zeal']) * lack * grown, 10000);
    if (weight > 0) out.push({ kind: 'heirs', weight, target: -1 });
  }
  // Stones and comfort: greed, sharpened by hard times.
  const hard = f ? clamp(-(f.provision ?? 0), 0, 100) : K['want.stones.rogue'];
  out.push({ kind: 'stones', weight: div(q.greed * (K['want.stones.base'] + hard), 100), target: -1 });
  // A bond with the leader they think well of (the loyal only: the weight is loyalty times opinion).
  if (f && f.ended < 0 && f.leader >= 0 && f.leader !== p.id && q.loyalty >= K['want.min']) {
    const o = opinion(w, p, w.people[f.leader]);
    if (o >= K['want.bond.opinion']) out.push({ kind: 'bond', weight: div(q.loyalty * Math.min(100, o), 100), target: f.leader });
  }
  // Safety, from the worst fear.
  const worst = fears.reduce<Held<FearKind> | null>((a, b) => (!a || b.weight > a.weight ? b : a), null);
  if (worst) out.push({ kind: 'safety', weight: div(worst.weight * (K['want.safety.base'] + q.prudence), 150), target: worst.kind === 'enemy' ? worst.target : -1 });
  return out;
}

const strongest = <K extends string>(list: Held<K>[], min: number, n: number): Held<K>[] =>
  list
    .filter((a) => a.weight >= min)
    .sort((a, b) => b.weight - a.weight || a.kind.localeCompare(b.kind) || a.target - b.target)
    .slice(0, n);

/**
 * Once a year, on their own xun: every grown person weighs what they want and what they
 * fear, and holds the strongest few. `who`: those whose own xun it is (docs/02 §4);
 * everyone by default.
 */
export function wantsYear(w: World, T: Tuning, who: readonly Person[] = w.living): void {
  const cx: Context = { grudges: grudgesAgainst(w, who === w.living ? null : who), leaders: new Set(w.factions.filter((f) => f.ended < 0 && f.leader >= 0).map((f) => f.leader)) };
  const K = knobs(T);
  const grown = K['want.age'];
  for (const p of who) {
    if (!alive(p) || age(w, p) < grown) {
      delete p.wants;
      delete p.fears;
      continue;
    }
    const fears = fearsOf(w, T, K, p, cx);
    p.fears = strongest(fears, K['fear.min'], K['fear.held']);
    p.wants = strongest(wantsOf(w, T, K, p, fears, cx), K['want.min'], K['want.held']);
  }
}
