// What one house knows of people and houses, for the screens (src/contracts/screens.ts,
// docs/16-screens-brief.md). Pure: reads the world, changes nothing. The same for the player's
// house and any other, since the player's house is a house like the others.
//
// What a house knows:
// - Its own people: realm, age, wants, ties, what they feel (they live together); their
//   temperament only as someone in the house reads it (minds.ts), which may be wrong.
// - Its people's close kin, wherever they are, and its own dead: whether they live, their age and
//   their house.
// - Anyone else: only what one of its people sees of them now (an impression, which may be
//   wrong or veiled), what it heard (the belief store, `knowing`), and what its people read of
//   their mind. Never their feelings or wants as they are.

import type { Person, World } from './types.ts';
import { TRAITS } from './types.ts';
import type { FeelingAsKnown, Feelings, HouseView, MindRead, PersonCard, PersonView, RealmAsKnown, Role, TieAsKnown, TraitName } from '../contracts/screens.ts';
import { div } from './util.ts';
import { t, type Tuning, DEFAULT_SIM_TUNING } from './tuning.ts';
import { fullName, members } from './people.ts';
import { secluded } from './seclusion.ts';
import { regard, tie, type Regard } from './bonds.ts';
import { taughtNow } from './masters.ts';
import { heardBy, knowledgeOf, relationKind } from './projection.ts';
import { factionKnowsExpert, factionKnownPeople, impressionOf, knowsPerson, marksOf } from './news/index.ts';
import { getBelief } from './knowing/index.ts';
import { glance, witBand } from './minds.ts';
import type { Reading } from './types.ts';

const RUMOURED = 1;
const UNKNOWN_REALM: RealmAsKnown = { realm: null, layer: null, farBeyond: false, certainty: 0, source: 'unknown', year: null };

const parentOf = (a: Person, b: Person) => a.father === b.id || a.mother === b.id;
const siblings = (a: Person, b: Person) => a.id !== b.id && ((a.father >= 0 && a.father === b.father) || (a.mother >= 0 && a.mother === b.mother));

/** One of `viewer`'s close kin (spouse, parent, child, sibling): they know of each other wherever they are. */
function kinOfOurs(w: World, viewer: number, p: Person): boolean {
  for (const id of [p.spouse, p.father, p.mother, ...p.children]) if (id >= 0 && w.people[id].died < 0 && w.people[id].faction === viewer) return true;
  for (const id of [p.father, p.mother]) {
    if (id < 0) continue;
    for (const c of w.people[id].children) if (c !== p.id && w.people[c].died < 0 && w.people[c].faction === viewer) return true;
  }
  return false;
}

/** `p`'s strength as `viewer` knows it: their own exactly; others as one of ours sees them now, or as heard. */
function realmAsKnown(w: World, T: Tuning, viewer: number, p: Person, ours: boolean): RealmAsKnown {
  if (ours) return { realm: p.realm, layer: p.layer, farBeyond: false, certainty: 100, source: 'own', year: w.year };
  if (p.died < 0) {
    // Seen now: the strongest of ours in the same county, free to look, sizes them up.
    let eye: Person | null = null;
    for (const q of members(w, viewer)) if (q.county === p.county && !q.journey && !secluded(w, q) && (!eye || q.realm > eye.realm)) eye = q;
    if (eye) {
      const seen = impressionOf(w, T, eye, p);
      return { realm: seen.farBeyond ? null : seen.apparentRealm, layer: null, farBeyond: seen.farBeyond, certainty: t(T, 'views.seenCertainty'), source: 'seen', year: w.year };
    }
  }
  const b = getBelief(w, 'faction', viewer, 'person', p.id, 'realm');
  if (b) {
    const far = b.value === -1;
    return { realm: far ? null : Number(b.value), layer: null, farBeyond: far, certainty: b.confidence, source: 'heard', year: b.year };
  }
  return UNKNOWN_REALM;
}

function roleIn(w: World, viewer: number, p: Person): Role | null {
  if (p.died >= 0 || p.faction !== viewer) return null;
  const f = w.factions[viewer];
  if (f.leader === p.id) return 'head';
  if (f.standIn === p.id) return 'stand-in';
  if (f.heir === p.id) return 'heir';
  if (f.archivist === p.id) return 'archivist';
  for (const c of w.counties) if (c.owner === viewer && c.steward === p.id) return 'steward';
  return 'member';
}

/** A row for `p`, as `viewer` knows them. */
export function card(w: World, T: Tuning, viewer: number, p: Person): PersonCard {
  const ours = p.died < 0 && p.faction === viewer;
  // Close kin of ours, and our own dead, are known as they are.
  const kin = !ours && ((p.died >= 0 && p.faction === viewer) || kinOfOurs(w, viewer, p));
  let alive: boolean | null = null;
  let house: number | null = null;
  let houseKnown = false;
  if (ours || kin) {
    alive = p.died < 0;
    house = p.faction >= 0 ? p.faction : null;
    houseKnown = true;
  } else {
    const dead = getBelief(w, 'faction', viewer, 'person', p.id, 'dead');
    const heard = getBelief(w, 'faction', viewer, 'person', p.id, 'realm');
    if (dead) alive = false;
    else if (heard) alive = true;
    const of = heard?.extra?.faction;
    if (typeof of === 'number' && of >= 0) {
      house = of;
      houseKnown = true;
    }
  }
  return {
    id: p.id,
    name: fullName(p),
    female: p.female,
    ours,
    alive,
    age: ours || kin ? (p.died >= 0 ? p.died : w.year) - p.born : null,
    house,
    houseKnown,
    realm: realmAsKnown(w, T, viewer, p, ours),
    role: roleIn(w, viewer, p),
    away: ours ? (p.journey ? 'journey' : secluded(w, p) ? 'secluded' : null) : null,
  };
}

const ROLE_ORDER: Record<Role, number> = { head: 0, 'stand-in': 1, heir: 2, steward: 3, archivist: 4, member: 5 };

/** `viewer`'s own people: the head first, then by role, realm, layer and age. */
export function rosterOf(w: World, viewer: number, T: Tuning = DEFAULT_SIM_TUNING): PersonCard[] {
  return members(w, viewer)
    .map((p) => ({ p, c: card(w, T, viewer, p) }))
    .sort((a, b) => ROLE_ORDER[a.c.role!] - ROLE_ORDER[b.c.role!] || b.p.realm - a.p.realm || b.p.layer - a.p.layer || a.p.born - b.p.born || a.p.id - b.p.id)
    .map((x) => x.c);
}

/** Everyone else `viewer` knows by name: their people's kin, those they remember, those they heard of. By id. */
export function peopleKnownTo(w: World, viewer: number, T: Tuning = DEFAULT_SIM_TUNING): PersonCard[] {
  return [...factionKnownPeople(w, viewer)]
    .filter((id) => !(w.people[id].died < 0 && w.people[id].faction === viewer))
    .sort((a, b) => a - b)
    .map((id) => card(w, T, viewer, w.people[id]));
}

const band = (T: Tuning, v: number) => Math.max(0, Math.min(4, div(v, t(T, 'views.bandWidth')))) as 0 | 1 | 2 | 3 | 4;
/** True if our house can actually take `p`'s measure at a glance: housemate, close kin, acquaintance of the head, or physically seen in the same county. */
function canGlance(w: World, viewer: number, head: Person, p: Person, ours: Person[]): boolean {
  if (p.died >= 0) return false;
  if (p.faction === viewer || kinOfOurs(w, viewer, p)) return true;
  if (head.bonds?.some((b) => b.id === p.id)) return true;
  if (!p.journey && !secluded(w, p)) {
    for (const q of ours) if (q.county === p.county && !q.journey && !secluded(w, q)) return true;
  }
  return false;
}

/**
 * What our people believe of `p`'s mind (minds.ts): the most sure reading any of ours holds,
 * the freshest on a tie; else our head's impression at one look, if `p` is within sight or met.
 * The head knows their own mind.
 */
function mindRead(w: World, T: Tuning, viewer: number, p: Person, ours: Person[]): MindRead | null {
  const f = w.factions[viewer];
  const head = f && f.leader >= 0 && w.people[f.leader].died < 0 && w.people[f.leader].faction === viewer ? w.people[f.leader] : null;
  const shape = (by: Person, r: Reading, sure: MindRead['sure']): MindRead => ({
    by: by.id,
    byName: fullName(by),
    sure,
    temperament: Object.fromEntries(TRAITS.map((k, i) => [k, band(T, r.traits[i])])) as Record<TraitName, 0 | 1 | 2 | 3 | 4>,
    want: r.want || null,
    fear: r.fear || null,
    wit: witBand(T, r.wit),
    year: r.year,
  });
  if (head && head.id === p.id) return shape(head, { id: p.id, traits: TRAITS.map((k) => p.personality[k]), want: p.wants?.[0]?.kind ?? '', fear: p.fears?.[0]?.kind ?? '', wit: 50, sure: 100, year: w.year }, 'self');
  let best: { by: Person; r: Reading } | null = null;
  for (const q of ours) {
    if (q.id === p.id) continue;
    const r = q.reads?.find((x) => x.id === p.id);
    if (r && (!best || r.sure > best.r.sure || (r.sure === best.r.sure && r.year > best.r.year))) best = { by: q, r };
  }
  if (best) return shape(best.by, best.r, best.r.sure >= 75 ? 'sure' : best.r.sure >= 40 ? 'fairly sure' : 'unsure');
  if (head && canGlance(w, viewer, head, p, ours)) return shape(head, glance(w, T, head, p), 'one look');
  return null;
}

const strength = (f: Feelings) => Math.abs(f.affection) + Math.abs(f.trust) + Math.abs(f.respect) + f.fear + f.resentment + f.gratitude;

/** Everyone `p` has something with: kin, acquaintances, those they remember, master, disciples, sworn kin, their leader. */
function around(w: World, p: Person): number[] {
  const out = new Set<number>();
  for (const id of [p.spouse, p.father, p.mother, ...p.children]) if (id >= 0) out.add(id);
  for (const id of [p.father, p.mother]) if (id >= 0) for (const c of w.people[id].children) out.add(c);
  if (p.bonds) for (const b of p.bonds) out.add(b.id);
  for (const m of p.memories) if (m.person >= 0) out.add(m.person);
  if (p.master !== undefined) out.add(p.master);
  if (p.disciples) for (const id of p.disciples) out.add(id);
  if (p.sworn) for (const id of p.sworn) out.add(id);
  if (p.faction >= 0 && w.factions[p.faction].leader >= 0) out.add(w.factions[p.faction].leader);
  out.delete(p.id);
  return [...out].sort((a, b) => a - b);
}

/** Friend, rival or enemy as one person sees it, from their own feelings alone (bonds.ts thresholds). */
function oneSided(T: Tuning, r: Regard): 'friend' | 'rival' | 'enemy' | null {
  if (r.respect >= t(T, 'bond.rival.respect') && r.resentment >= t(T, 'bond.rival.resentment')) return 'rival';
  if (r.resentment >= t(T, 'bond.enemy.resentment')) return 'enemy';
  if (r.affection >= t(T, 'bond.friend.affection') && r.trust >= t(T, 'bond.friend.trust')) return 'friend';
  return null;
}

/**
 * What `other` is to `of`: their 'master', 'child'…; null if nothing that has a name. Between two
 * of ours, read from both sides (`tie`); with an outsider, as our own one sees it, since what the
 * outsider feels is hidden.
 */
function tieKind(w: World, T: Tuning, viewer: number, of: Person, other: Person): TieAsKnown['kind'] | null {
  if (of.spouse === other.id) return 'spouse';
  if (parentOf(of, other)) return 'parent';
  if (parentOf(other, of)) return 'child';
  if (siblings(of, other)) return 'sibling';
  if (of.master === other.id && taughtNow(w, of)) return 'master';
  if (other.master === of.id && taughtNow(w, other)) return 'disciple';
  if (of.sworn && of.sworn.includes(other.id)) return 'sworn';
  const ofOurs = of.died < 0 && of.faction === viewer;
  const otherOurs = other.died < 0 && other.faction === viewer;
  if (ofOurs && otherOurs) {
    const k = tie(w, of, other, T);
    return k === 'friend' || k === 'rival' || k === 'enemy' ? k : null;
  }
  if (ofOurs && other.died < 0) return oneSided(T, regard(w, of, other, T));
  if (otherOurs && of.died < 0) return oneSided(T, regard(w, other, of, T));
  return null;
}

/** All `viewer` knows of one person, or null if they do not know them at all. */
export function personView(w: World, viewer: number, id: number, T: Tuning = DEFAULT_SIM_TUNING): PersonView | null {
  const p = w.people[id];
  if (!p) return null;
  const c = card(w, T, viewer, p);
  const ourPeople = members(w, viewer);
  if (!c.ours && !(p.died >= 0 && p.faction === viewer) && !factionKnownPeople(w, viewer).has(id)) return null;
  const max = t(T, 'views.maxListed');

  // Ties: all of our own people's; for others, their kin we know of and their ties with ours.
  const known = c.ours ? null : factionKnownPeople(w, viewer);
  const ties: TieAsKnown[] = [];
  for (const oid of around(w, p)) {
    const o = w.people[oid];
    const oOurs = o.died < 0 && o.faction === viewer;
    if (!c.ours && !oOurs) {
      const kin = o.spouse === p.id || parentOf(o, p) || parentOf(p, o) || siblings(o, p);
      if (!kin || !known!.has(oid)) continue;
    }
    const kind = tieKind(w, T, viewer, p, o);
    if (kind) ties.push({ kind, person: oid, name: fullName(o), alive: card(w, T, viewer, o).alive, ours: oOurs });
  }

  // Feelings: our own people's only. For ours, what they feel for others; for others, what ours feel for them.
  let feelings: FeelingAsKnown[] = [];
  if (c.ours) {
    for (const oid of around(w, p)) if (w.people[oid].died < 0) feelings.push({ from: p.id, to: oid, feelings: regard(w, p, w.people[oid], T) });
  } else if (p.died < 0) {
    for (const q of ourPeople) if (around(w, q).includes(p.id)) feelings.push({ from: q.id, to: p.id, feelings: regard(w, q, p, T) });
  }
  feelings = feelings.sort((a, b) => strength(b.feelings) - strength(a.feelings) || a.to - b.to || a.from - b.from).slice(0, max);

  // Marks: only if one of ours knows them.
  const marks = c.ours || ourPeople.some((q) => knowsPerson(w, q, p)) ? marksOf(w, T, p).map((m) => ({ id: m.id, label: m.label })) : [];

  // Temperament: as our people read it, never as it is (docs/15 §3.2), for ours as for others.
  const read = mindRead(w, T, viewer, p, ourPeople);
  const temperament: PersonView['temperament'] = c.ours && read ? read.temperament : null;
  return {
    ...c,
    temperament,
    read,
    marks,
    ties,
    feelings,
    wants: c.ours ? (p.wants ?? []).map((a) => ({ kind: a.kind, weight: a.weight, target: a.target })) : null,
    heard: heardBy(w, viewer, T).filter((h) => h.person === id),
  };
}

/** A house as `viewer` knows it, or null if they have never heard of it. */
export function houseView(w: World, viewer: number, id: number, T: Tuning = DEFAULT_SIM_TUNING, counties?: number[]): HouseView | null {
  const f = w.factions[id];
  if (!f || !w.factions[viewer]) return null;
  const knowledge = counties ?? knowledgeOf(w, viewer, T);
  const ours = id === viewer;
  const dealt = !!w.factions[viewer].relations[id];
  const holds = w.counties.filter((c) => c.owner === id && knowledge[c.id] >= RUMOURED).map((c) => c.id);
  if (!ours && !dealt && !holds.length) return null;
  const known = ours ? null : factionKnownPeople(w, viewer);
  const person = (pid: number | undefined) => (pid !== undefined && pid >= 0 && (ours || known!.has(pid)) ? card(w, T, viewer, w.people[pid]) : null);
  const expert = factionKnowsExpert(w, T, viewer, id);
  const strongest: RealmAsKnown = expert.known
    ? { realm: expert.farBeyond || expert.bestRealm < 0 ? null : expert.bestRealm, layer: null, farBeyond: expert.farBeyond, certainty: expert.certainty, source: expert.source === 'own' ? 'own' : expert.source === 'direct' ? 'seen' : 'heard', year: expert.year >= 0 ? expert.year : null }
    : UNKNOWN_REALM;
  return {
    id,
    name: f.name,
    kind: f.kind,
    colour: f.colour,
    ours,
    ended: ours || dealt ? f.ended >= 0 : null,
    seat: f.seat >= 0 && (ours || knowledge[f.seat] >= RUMOURED) ? f.seat : null,
    head: person(f.leader),
    heir: f.succession === 'heir' ? person(f.heir) : null,
    succession: ours ? f.succession : null,
    members: ours ? members(w, id).length : null,
    counties: holds,
    stones: ours ? f.stones : null,
    provision: ours ? f.provision ?? 0 : null,
    strongest,
    relation: ours ? null : relationKind(w, viewer, id, T),
    standing: ours ? null : w.factions[viewer].relations[id]?.value ?? null,
  };
}

/** Every house `viewer` knows of: their own first, then by id. */
export function housesKnownTo(w: World, viewer: number, T: Tuning = DEFAULT_SIM_TUNING): HouseView[] {
  const knowledge = knowledgeOf(w, viewer, T);
  const out: HouseView[] = [];
  const own = houseView(w, viewer, viewer, T, knowledge);
  if (own) out.push(own);
  for (const f of w.factions) {
    if (f.id === viewer) continue;
    const v = houseView(w, viewer, f.id, T, knowledge);
    if (v) out.push(v);
  }
  return out;
}
