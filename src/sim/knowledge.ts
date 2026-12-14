// Beliefs in the living world: the ledgers of tools/knowledge.mjs (docs/03 §6),
// grown from each person's upbringing, access and years of watching, and the
// records a faction keeps once it has someone to keep them.

import type { Element, Faction, Ledger, Person, World } from './types.ts';
import { REALM_KEYS } from './types.ts';
import { DEFAULT_SIM_TUNING, t, type Tuning } from './tuning.ts';
import { strongest } from './people.ts';
// @ts-ignore: plain JavaScript module
import * as K from '../../tools/knowledge.mjs';

export const INHERITANCE: string[] = K.INHERITANCE;
export const VEIN_RELATIONS: string[] = K.VEIN;

/** Veins open to each faction, kept while several people are asked together and no land changes hands. */
export type VeinMemo = Map<number, Element[]>;

/** The elements of the veins in a person's faction's land (or the county a loner is in), in name order. */
const veinsOpenTo = (w: World, p: Person, memo?: VeinMemo): Element[] => {
  const kept = p.faction >= 0 ? memo?.get(p.faction) : undefined;
  if (kept) return kept;
  const has = new Set<Element>();
  if (p.faction >= 0) {
    for (const c of w.counties) if (c.owner === p.faction) for (const v of c.veins) has.add(v.element);
  } else for (const v of w.counties[p.county].veins) has.add(v.element);
  const out = has.size < 2 ? [...has] : [...has].sort();
  if (memo && p.faction >= 0) memo.set(p.faction, out);
  return out;
};

/** What a person's lineage teaches them: their faction's archive, for their element. */
function lineageOf(w: World, p: Person): any {
  if (p.faction < 0) return undefined;
  const f = w.factions[p.faction];
  if (f.kind === 'mercenary' || !f.archive.inheritance) return undefined;
  const el = p.method;
  return {
    tides: el ? f.archive.tides[el] : undefined,
    inheritance: f.archive.inheritance,
    veins: el ? Object.fromEntries(veinsOpenTo(w, p).map((v) => [v, f.archive.veins[`${v}/${el}`]]).filter(([, l]) => l)) : {},
  };
}

/** Inner access: a family's own, a sect's elders and senior disciples. */
function access(w: World, p: Person): 'inner' | 'outer' | undefined {
  if (p.faction < 0) return undefined;
  const f = w.factions[p.faction];
  if (f.kind === 'family') return 'inner';
  if (f.kind === 'sect') return p.realm >= t(DEFAULT_SIM_TUNING, 'archive.innerRealm') || p.layer >= t(DEFAULT_SIM_TUNING, 'archive.innerLayer') || f.leader === p.id ? 'inner' : 'outer';
  return undefined;
}

/** Grow a person's beliefs from their situation and a past (used at creation and when someone joins a faction). */
export function raiseBeliefs(w: World, T: Tuning, p: Person, history: [string, number][]): void {
  const lineage = lineageOf(w, p);
  const el = p.method ?? 'earth';
  const b = K.live(w.laws, {
    id: p.id,
    element: el,
    zeal: p.personality.zeal,
    history: p.realm >= 2 ? history : [],
    lineage: lineage && lineage.tides ? lineage : lineage ? { ...lineage, tides: undefined } : undefined,
    access: lineage ? access(w, p) : undefined,
    veins: p.method ? veinsOpenTo(w, p) : [],
  });
  p.beliefs = { tides: p.method ? b.tides : null, inheritance: b.inheritance, veins: p.method ? b.veins : {} };
}

/** A child raised in a faction grows up on its doctrine (no years of their own yet). */
export function upbringing(w: World, T: Tuning, p: Person): void {
  raiseBeliefs(w, T, p, []);
}

const answer = (l: Ledger | null | undefined): number => (l ? K.answerOf(l) : -1);

export const believedPeak = (p: Person): number => answer(p.beliefs.tides);
export const believedInheritance = (p: Person): string => INHERITANCE[Math.max(0, answer(p.beliefs.inheritance))];
export const factionInheritance = (f: Faction): string => INHERITANCE[Math.max(0, answer(f.archive.inheritance))];

/** The vein a person believes feeds them best among those open to them, or null. */
export function chosenVein(w: World, p: Person, memo?: VeinMemo): Element | null {
  if (!p.method) return null;
  const open = veinsOpenTo(w, p, memo);
  for (const v of open) if (!p.beliefs.veins[v]) p.beliefs.veins[v] = K.folkVeinLedger(v, p.method);
  return open.length ? K.chooseVein(p.beliefs.veins, open) : null;
}

/** Believed relation of a vein: 'matching' | 'neutral' | 'opposed'. */
export const believedVein = (p: Person, v: Element): string => VEIN_RELATIONS[answer(p.beliefs.veins[v])] ?? 'neutral';

/** One year of watching: a cultivator notes the season their cultivation went best and how their vein treated them. */
export function observeYear(w: World, T: Tuning, p: Person, vein: Element | null): void {
  if (!p.method || p.realm < 2) return;
  if (!p.beliefs.tides) p.beliefs.tides = K.folkTides(p.method);
  const who = { id: p.id, realm: REALM_KEYS[p.realm], zeal: p.personality.zeal };
  K.observeTide(p.beliefs.tides, w.laws, who, p.method, w.year);
  if (vein) K.observeVein(p.beliefs.veins[vein], w.laws, who, vein, p.method, w.year);
  // Recorded by the faction's archivist, if it has one.
  const f = p.faction >= 0 ? w.factions[p.faction] : null;
  if (f && f.archivist >= 0) {
    const fz = w.people[f.leader]?.personality.zeal ?? 50;
    const rec = { ...who, zeal: fz };
    f.archive.tides[p.method] ??= K.folkTides(p.method);
    K.observeTide(f.archive.tides[p.method], w.laws, rec, p.method, w.year);
    if (vein) {
      const key = `${vein}/${p.method}`;
      f.archive.veins[key] ??= K.folkVeinLedger(vein, p.method);
      K.observeVein(f.archive.veins[key], w.laws, rec, vein, p.method, w.year);
    }
  }
}

/** A birth, as an observer can describe it (for the inheritance ledgers). */
export function birthRecord(w: World, father: Person, mother: Person, child: Person) {
  const el = (p: Person) => strongest(p.roots) ?? 'none';
  const gp = [father.father, father.mother, mother.father, mother.mother].filter((x) => x >= 0).map((x) => el(w.people[x]));
  const order = (father.female ? mother : father).children.length; // birth order in the family
  return {
    father: el(father),
    mother: el(mother),
    fatherRoots: Object.values(father.roots).reduce((a, b) => a + (b ?? 0), 0),
    motherRoots: Object.values(mother.roots).reduce((a, b) => a + (b ?? 0), 0),
    order,
    grandparents: gp.length ? gp : ['none', 'none'],
    child: el(child),
  };
}

/** Parents see their child's roots tested; the family registrar writes it down. */
export function observeBirthOf(w: World, T: Tuning, father: Person, mother: Person, child: Person): void {
  const b = birthRecord(w, father, mother, child);
  for (const parent of [father, mother]) {
    if (!parent.beliefs.inheritance) parent.beliefs.inheritance = K.folkInheritance();
    K.observeBirth(parent.beliefs.inheritance, b, parent.personality.zeal);
  }
  const f = child.faction >= 0 ? w.factions[child.faction] : null;
  if (f && f.archivist >= 0) {
    f.archive.inheritance ??= K.folkInheritance();
    K.observeBirth(f.archive.inheritance, b, w.people[f.leader]?.personality.zeal ?? 50, 'records');
  }
}

/** Appoint an archivist once a faction is big enough: the most prudent member who is not the leader. */
export function appointArchivist(w: World, T: Tuning, f: Faction, living: Person[]): void {
  if (f.kind === 'mercenary') return;
  if (f.archivist >= 0 && w.people[f.archivist].died < 0 && w.people[f.archivist].faction === f.id) return;
  f.archivist = -1;
  if (living.length < t(T, 'archive.minMembers')) return;
  let best: Person | null = null;
  for (const p of living) if (p.id !== f.leader && p.realm >= 2 && (!best || p.personality.prudence > best.personality.prudence)) best = p;
  if (best) f.archivist = best.id;
}
