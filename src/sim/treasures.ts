// What the heights need (owner's answer 1, docs/05 §6.3). Land does not give it.
//
// Rare treasures: each of one element, appearing now and then in some county, heard of by
// those who know that land. From Spirit Refinement up, every layer and every crossing needs
// one of the cultivator's own element. Experts go for them in person, on a journey
// (journeys.ts); when two go for the same one, they may fight for it, and the land around pays.
// A faction keeps the treasures of its dead and its leader gives them to whom they favour.
//
// Seats: few, by element (the gap filled from The Mirror Legacy, docs/90 §6). To stand at Yang
// Spirit one must hold a seat of one's element: the main seat, open only while no one holds it,
// or one of a few lesser seats, granted by the main holder's leave. Return to the Void needs
// the main seat itself.

import type { Element, Person, SeatHolders, Treasure, World } from './types.ts';
import { REALM_KEYS } from './types.ts';
import { rand } from './util.ts';
import { t, type Tuning } from './tuning.ts';
import { alive, ELEMENTS } from './people.ts';
import { record } from './chronicle.ts';
import { remember } from './life.ts';
import { actingHead, opinion } from './factions.ts';
import { absent } from './seclusion.ts';
import { ensureKnowingSync, forgetSubject, getBelief, recordBelief } from './knowing/index.ts';

/** Lying somewhere, unclaimed: no one holds it, no faction keeps it, and it is not used up. */
export const lying = (tr: Treasure) => !tr.used && tr.holder < 0 && tr.keeper < 0;

/**
 * Fix 1: Does `p` know that `tr` lies unclaimed? Only if `p` personally witnessed/spotted it,
 * or `p`'s faction has a belief about it from witnesses, scouts or news in `w.knowing`.
 */
export function knowsOfTreasure(w: World, p: Person, tr: Treasure): boolean {
  ensureKnowingSync();
  if (getBelief(w, 'person', p.id, 'treasure', tr.id, 'known')) return true;
  if (p.faction >= 0 && getBelief(w, 'faction', p.faction, 'treasure', tr.id, 'known')) return true;
  return false;
}

/** The unused treasure of their own element a cultivator holds, if any. */
export function heldTreasure(w: World, p: Person): Treasure | undefined {
  return (w.treasures ?? []).find((tr) => !tr.used && tr.holder === p.id && tr.element === p.method);
}

/** Use up a treasure of one's element. False if there is none to use. */
export function useTreasure(w: World, p: Person): boolean {
  const tr = heldTreasure(w, p);
  if (!tr) return false;
  tr.used = true;
  tr.holder = -1;
  forgetSubject(w, 'treasure', tr.id);
  w.stats['treasure.used'] = (w.stats['treasure.used'] ?? 0) + 1;
  return true;
}

/** At a wall that only a treasure of their element can open: the next layer, or the next crossing. */
export function needsTreasure(w: World, T: Tuning, p: Person): boolean {
  if (!alive(p) || !p.method || p.realm < t(T, 'treasure.minRealm') || p.realm >= 6 || p.progress < 1000) return false;
  // At the top of a realm, the treasure is for the crossing: no use without the seat it needs.
  const top = p.layer >= t(T, `layers.${REALM_KEYS[p.realm]}`);
  if (top && p.realm + 1 >= t(T, 'seat.mainRealm') && p.seat !== 2) return false;
  return !heldTreasure(w, p);
}

function appear(w: World, county: number, element: Element): void {
  ensureKnowingSync();
  const list = (w.treasures ??= []);
  list.push({ id: list.length, element, county, appeared: w.year, holder: -1, keeper: -1, used: false });
  record(w, 'treasure.omen', { county, x: element, notability: 1 });
}

/**
 * Fix 1: People physically living in a county where an unclaimed treasure lies have a yearly
 * chance (`treasure.spotChance`) to spot signs of it and report it to their faction.
 */
function discoverTreasures(w: World, T: Tuning): void {
  const list = (w.treasures ?? []).filter(lying);
  if (!list.length) return;
  const spotChance = t(T, 'treasure.spotChance');
  if (spotChance <= 0) return;
  const grown = t(T, 'life.adultAge');

  // Group lying treasures by county so we scan `w.living` only once.
  const byCounty = new Map<number, Treasure[]>();
  for (let i = 0; i < list.length; i++) {
    const tr = list[i];
    let bucket = byCounty.get(tr.county);
    if (!bucket) byCounty.set(tr.county, (bucket = []));
    bucket.push(tr);
  }

  for (let i = 0; i < w.living.length; i++) {
    const p = w.living[i];
    if (!alive(p) || absent(w, p) || w.year - p.born < grown) continue;
    const here = byCounty.get(p.county);
    if (!here) continue;
    for (let ti = 0; ti < here.length; ti++) {
      const tr = here[ti];
      if (getBelief(w, 'person', p.id, 'treasure', tr.id, 'known')) continue;
      if (rand(w.seed, 'TREASURE/spot', w.year, tr.id, p.id) % 100 >= spotChance) continue;
      recordBelief(w, 'person', p.id, {
        subjectKind: 'treasure',
        subjectId: tr.id,
        aspect: 'known',
        value: 1,
        extra: { county: tr.county, element: tr.element },
        source: 'direct',
        sourceId: p.id,
        confidence: 90,
        year: w.year,
      });
      if (p.faction >= 0 && w.factions[p.faction].ended < 0) {
        recordBelief(w, 'faction', p.faction, {
          subjectKind: 'treasure',
          subjectId: tr.id,
          aspect: 'known',
          value: 1,
          extra: { county: tr.county, element: tr.element },
          source: 'testimony',
          sourceId: p.id,
          confidence: 85,
          year: w.year,
        });
      }
    }
  }
}

/** At the world's start, a few treasures already lie somewhere, unclaimed. */
export function seedTreasures(w: World, T: Tuning): void {
  w.treasures ??= [];
  for (let i = 0; i < t(T, 'treasure.start'); i++) {
    const county = rand(w.seed, 'TREASURE/start', i) % w.counties.length;
    const element = ELEMENTS[rand(w.seed, 'TREASURE/start/element', i) % ELEMENTS.length];
    w.treasures.push({ id: w.treasures.length, element, county, appeared: w.year, holder: -1, keeper: -1, used: false });
  }
}

// ------------------------------------------------------------------ seats

const seatsOf = (w: World, e: Element): SeatHolders => ((w.seats ??= {})[e] ??= { main: -1, lesser: [] });

/** Clear the seats of the dead. Anyone who stands at a seated realm without one takes what is free. */
function tendSeats(w: World, T: Tuning): void {
  for (const e of ELEMENTS) {
    const s = w.seats?.[e];
    if (!s) continue;
    if (s.main >= 0 && !alive(w.people[s.main])) s.main = -1;
    s.lesser = s.lesser.filter((id) => alive(w.people[id]));
  }
  for (const p of w.living) {
    if (!alive(p) || p.seat || !p.method || p.realm < t(T, 'seat.minRealm')) continue;
    const s = seatsOf(w, p.method);
    if (s.main < 0) {
      s.main = p.id;
      p.seat = 2;
    } else {
      s.lesser.push(p.id);
      p.seat = 1;
    }
  }
}

/**
 * May this cultivator attempt a crossing that needs a seat? 'none' if no seat is needed or
 * they already hold the one needed; 'main' or 'lesser' for the seat they would take; null if
 * they cannot: the seats are full, or the main holder will not have them.
 */
export function seatGate(w: World, T: Tuning, p: Person, target: number): 'none' | 'main' | 'lesser' | null {
  if (target < t(T, 'seat.minRealm') || !p.method) return 'none';
  if (target >= t(T, 'seat.mainRealm')) return p.seat === 2 ? 'none' : null;
  const s = seatsOf(w, p.method);
  if (s.main < 0 || !alive(w.people[s.main])) return 'main';
  if (s.lesser.filter((id) => alive(w.people[id])).length >= t(T, 'seat.lesser')) return null;
  const holder = w.people[s.main];
  if (opinion(w, holder, p, T) >= t(T, 'seat.consent')) return 'lesser';
  // Refused. The aspirant remembers it, once.
  if (!p.memories.some((m) => m.kind === 'refused_seat' && m.person === holder.id)) {
    remember(T, p, { year: w.year, kind: 'refused_seat', person: holder.id, faction: holder.faction, weight: -t(T, 'seat.deniedGrudge') });
    record(w, 'seat.denied', { people: [p.id, holder.id], x: p.method, notability: 2 });
  }
  return null;
}

/** On a successful crossing into a seated realm. */
export function takeSeat(w: World, p: Person, kind: 'main' | 'lesser'): void {
  if (!p.method) return;
  const s = seatsOf(w, p.method);
  if (kind === 'main') {
    s.main = p.id;
    p.seat = 2;
    record(w, 'seat.main', { people: [p.id], x: p.method, notability: 3 });
  } else {
    s.lesser.push(p.id);
    p.seat = 1;
    record(w, 'seat.lesser', { people: [p.id, s.main], x: p.method, notability: 3 });
  }
}

// ------------------------------------------------------------------ the year

/** Once a year: treasures pass on from the dead, wither, appear, are spotted, and are given out. They are sought on journeys (journeys.ts). */
export function treasureYear(w: World, T: Tuning): void {
  const list = (w.treasures ??= []);
  // From the dead: to whoever killed them, else to their faction's store, else where they fell.
  for (const tr of list) {
    if (tr.used) continue;
    if (tr.keeper >= 0 && w.factions[tr.keeper].ended >= 0) tr.keeper = -1;
    if (tr.holder < 0 || alive(w.people[tr.holder])) continue;
    const dead = w.people[tr.holder];
    const killer = dead.killedBy ?? -1;
    tr.county = dead.county;
    tr.appeared = w.year; // lost again: it lies from now
    if (killer >= 0 && alive(w.people[killer])) tr.holder = killer;
    else {
      tr.holder = -1;
      if (dead.faction >= 0 && w.factions[dead.faction].ended < 0) tr.keeper = dead.faction;
    }
  }
  tendSeats(w, T);
  // An unclaimed treasure does not wait forever: in time it withers, or someone from beyond takes it.
  for (const tr of list) {
    if (lying(tr) && w.year - tr.appeared >= t(T, 'treasure.fadeYears')) {
      tr.used = true;
      forgetSubject(w, 'treasure', tr.id);
    }
  }
  // New treasures: anywhere, owned land or not.
  for (const c of w.counties) {
    if (rand(w.seed, 'TREASURE', w.year, c.id) % 1000 >= t(T, 'treasure.perMille')) continue;
    appear(w, c.id, ELEMENTS[rand(w.seed, 'TREASURE/element', w.year, c.id) % ELEMENTS.length]);
  }
  // Local people physically present in a county may spot signs of unclaimed treasures lying there.
  discoverTreasures(w, T);
  // A faction's store: the leader, or whoever acts for one long away, gives each treasure to the
  // member they favour who needs it and is at hand (not away on a journey).
  for (const tr of list) {
    if (tr.used || tr.keeper < 0) continue;
    const f = w.factions[tr.keeper];
    const leader = actingHead(w, T, f) ?? (f.leader >= 0 ? w.people[f.leader] : null);
    const want = w.living.filter((q) => q.faction === f.id && q.method === tr.element && !q.journey && needsTreasure(w, T, q));
    if (!want.length || !leader) continue;
    // The head's own choice, if they made one and are at hand (docs/17 §3); else themself, else the one they favour.
    const chosen = f.policy?.treasureTo !== undefined && leader.id === f.leader ? want.find((q) => q.id === f.policy!.treasureTo) : undefined;
    const to = chosen ?? want.find((q) => q.id === leader.id) ?? want.sort((a, b) => opinion(w, leader, b, T) - opinion(w, leader, a, T) || a.id - b.id)[0];
    if (chosen) delete f.policy!.treasureTo;
    tr.holder = to.id;
    tr.keeper = -1;
    if (to.id !== leader.id) record(w, 'treasure.given', { people: [to.id, leader.id], factions: [f.id], x: tr.element, notability: 1 });
  }
}

export const treasureCounts = (w: World) => {
  const list = w.treasures ?? [];
  return { lying: list.filter(lying).length, held: list.filter((tr) => !tr.used && tr.holder >= 0).length, stored: list.filter((tr) => !tr.used && tr.keeper >= 0).length, used: w.stats['treasure.used'] ?? 0, gone: list.filter((tr) => tr.used).length - (w.stats['treasure.used'] ?? 0) };
};
