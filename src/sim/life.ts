// Lives: deaths, births, root testing, marriages, rogues. Everyone is decided
// by the same rules; the world's true inheritance law decides children's roots
// while each family acts on what it believes about it.

import type { Element, Faction, Person, Realm, World } from './types.ts';
import { cursor, rand, roll, div, clamp } from './util.ts';
import { t, perRealm, knobs, type Tuning } from './tuning.ts';
import { age, alive, setFaction, rootCount, newPerson, marry, isCloseKin, inheritPersonality, rollRootCount, randomElement, rollRoots, fullName, strongest } from './people.ts';
import { record } from './chronicle.ts';
import { grievance, noteMemory } from './grudges.ts';
import { upbringing, observeBirthOf, factionInheritance, raiseBeliefs } from './knowledge.ts';
import { surname, givenName } from './names.ts';
import { undergo } from './temper.ts';
import { forgetBonds } from './bonds.ts';
import { closeTies, forgetTies } from './masters.ts';
import { mintStones } from './actions/index.ts';
import { believed } from './intel.ts';
import { owe } from './debts.ts';
import { getBelief } from './knowing/index.ts';

// The numbers read most here, once per tuning (engine-notes R3).
const DEATH = perRealm('death');
const FERTILE_UNTIL = perRealm('fertileUntil');
const BIRTH = perRealm('birth');
const POWER = perRealm('power');
const knob = knobs([
  'birth.fromAge',
  'birth.femalePercent',
  'marriage.acceptAbove',
  'marriage.namePride',
  'marriage.perFaction',
  'marriage.maxGap',
  'marriage.gapPerAge',
  'marriage.commonerPride',
  'marriage.commonerHunger',
  'marriage.commonerChance',
  'marriage.rogueChance',
  'marriage.perRealm',
  'marriage.ageGapStep',
  'marriage.relationStep',
  'marriage.ambitionStep',
  'marriage.weakerPercent',
  'marriage.prideStep',
  'marriage.commonerPrideStep',
  'marriage.prosperityPull',
  'marriage.noise',
]);

const law = (w: World, id: string) => w.laws.laws.find((l: any) => l.id === id)?.params;

// ------------------------------------------------------------------ death

export function die(w: World, T: Tuning, p: Person, cause: string, extra: { killer?: number; enemy?: number; county?: number; crossing?: string } = {}): void {
  if (!alive(p)) return;
  p.died = w.year;
  p.cause = cause;
  forgetBonds(p);
  // Sworn kin, a master and disciples count among those closest (docs/14 §3.2).
  const closest = [...new Set([p.father, p.mother, p.spouse, ...p.children, ...closeTies(w, p)])];
  forgetTies(w, p);
  if ((extra.killer ?? -1) >= 0) p.killedBy = extra.killer;
  w.stats[`death.${cause}`] = (w.stats[`death.${cause}`] ?? 0) + 1;
  const notable = p.realm >= 3 || (p.faction >= 0 && w.factions[p.faction].leader === p.id);
  const notability = p.realm >= 4 ? 3 : notable ? 2 : 1;
  if (cause === 'age' || cause === 'illness') record(w, `death.${cause}`, { people: [p.id], county: p.county, x: age(w, p), notability });
  else if (cause === 'breakthrough') record(w, 'death.breakthrough', { people: [p.id], county: p.county, x: extra.crossing ?? 'a breakthrough', notability: Math.max(notability, 2) });
  else if (cause === 'executed' || cause === 'coup') {
    /* recorded by the plot itself */
  } else if (cause === 'battle') record(w, 'death.battle', { people: [p.id], factions: [p.faction, extra.enemy ?? -1], county: extra.county ?? p.county, notability });
  // Kin remember who killed them, and grievances pass to the children at half strength.
  if (cause === 'battle' && p.faction >= 0) {
    const f = w.factions[p.faction];
    f.fallen = [...(f.fallen ?? []).filter((y) => y > w.year - t(T, 'council.lossYears')), w.year];
  }
  // Those closest grieve, however it came.
  for (const k of closest) if (k >= 0 && alive(w.people[k])) undergo(w.people[k], 'bereaved');
  // Kin remember whoever killed them: an enemy in battle, a rival in a duel, a leader who had them put to death.
  const killer = extra.killer ?? -1;
  if ((extra.enemy ?? -1) >= 0 || killer >= 0) {
    const faction = extra.enemy ?? (killer >= 0 ? w.people[killer].faction : -1);
    const kin = closest.filter((k) => k >= 0 && k !== killer && alive(w.people[k]));
    for (const k of kin) remember(T, w.people[k], { year: w.year, kind: 'killed_kin', person: killer, faction, weight: -t(T, 'memory.killedKin') });
  }
  for (const c of p.children) {
    const child = w.people[c];
    if (!alive(child)) continue;
    for (const m of p.memories) if (m.weight <= -t(T, 'memory.inheritAbove')) remember(T, child, { ...m, weight: div(m.weight * t(T, 'memory.inheritPercent'), 100) });
  }
}

/** How much `p` holds against person `q`, from their own memories. */
export { grievance };

export function remember(T: Tuning, p: Person, m: Person['memories'][number]): void {
  // Betrayed by one's own master, or by a disciple one teaches: the worst of betrayals (docs/14 §3.2).
  if (m.kind === 'betrayed' && m.person >= 0 && (p.master === m.person || (p.disciples && p.disciples.includes(m.person))))
    m = { ...m, weight: div(m.weight * t(T, 'master.betrayal'), 100) };
  p.memories.push(m);
  noteMemory(p, m);
  // Being saved, helped, taken in or given something leaves a debt to the one who did it (acts.ts).
  if (m.weight > 0 && m.person >= 0 && m.person !== p.id && (m.kind === 'saved' || m.kind === 'helped' || m.kind === 'taken_in' || m.kind === 'gift'))
    owe(T, p, { to: m.person, why: m.kind, weight: div(m.weight * t(T, 'debt.percent'), 100), since: m.year });
  const max = t(T, 'memory.max');
  if (p.memories.length > max) {
    p.memories.sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight) || b.year - a.year);
    p.memories.length = max;
  }
}

export function deaths(w: World, T: Tuning): void {
  for (const p of w.living) {
    if (!alive(p)) continue;
    if (age(w, p) >= p.lifespan) die(w, T, p, 'age');
    else if (rand(w.seed, 'DEATH', w.year, p.id) % 1000 < DEATH(T)(p.realm)) die(w, T, p, 'illness');
  }
}

// ----------------------------------------------------------------- births

/** The parent whose roots a child takes after, by the world's TRUE law (docs/03 core law). */
function passingParent(w: World, father: Person, mother: Person, order: number, key: number): Person | null {
  const mode = law(w, 'inheritance')?.mode ?? 'father';
  if (mode === 'father') return father;
  if (mode === 'mother') return mother;
  if (mode === 'stronger') {
    const fc = rootCount(father);
    const mc = rootCount(mother);
    return fc > mc ? father : mc > fc ? mother : rand(w.seed, 'BIRTH/tie', key) % 2 ? father : mother;
  }
  if (mode === 'alternating') return order % 2 ? father : mother;
  // grandparents: a rooted grandparent if any is known, else either parent
  const gps = [father.father, father.mother, mother.father, mother.mother].filter((x) => x >= 0 && w.people[x].rooted);
  if (gps.length) return w.people[gps[rand(w.seed, 'BIRTH/gp', key) % gps.length]];
  return rand(w.seed, 'BIRTH/tie', key) % 2 ? father : mother;
}

function childRoots(w: World, T: Tuning, father: Person, mother: Person, order: number, key: number): Partial<Record<Element, number>> {
  const both = father.rooted && mother.rooted;
  const one = father.rooted || mother.rooted;
  const chance = both ? t(T, 'roots.chance.twoParents') : one ? t(T, 'roots.chance.oneParent') : t(T, 'roots.chance.commoner');
  if (!roll(chance, w.seed, 'BIRTH/rooted', key)) return {};
  const from = passingParent(w, father, mother, order, key);
  const pool: Element[] = from ? (Object.entries(from.roots) as [Element, number][]).flatMap(([e, n]) => new Array(n).fill(e)) : [];
  const n = rollRootCount(w, T, 'child', key);
  const roots: Partial<Record<Element, number>> = {};
  const c = cursor(w.seed, 'BIRTH/roots', key);
  for (let i = 0; i < n; i++) {
    const e = pool.length && c.chance(t(T, 'roots.inherit.sameType')) ? c.pick(pool) : randomElement(w, T, 'child', key, i);
    roots[e] = (roots[e] ?? 0) + 1;
  }
  return roots;
}

function describeRoots(roots: Partial<Record<Element, number>>): string {
  const words = ['', 'a single', 'a double', 'a triple', 'a quadruple', 'a fivefold', 'a sixfold', 'a sevenfold', 'an eightfold', 'a ninefold'];
  const parts = (Object.entries(roots) as [Element, number][]).sort((a, b) => b[1] - a[1]).map(([e, n]) => `${words[Math.min(n, 9)]} ${e[0].toUpperCase()}${e.slice(1)} root`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0];
}

/** Which side's family name a child carries: the parent who belongs to the household by blood. */
function householdSurname(w: World, father: Person, mother: Person, faction: number): string {
  const f = faction >= 0 ? w.factions[faction] : null;
  // A family's name is its surname, told apart by its seat when two share one ("Yao family of Wuping").
  const named = (surname: string) => !!f && (f.name === `${surname} family` || f.name.startsWith(`${surname} family of `));
  if (f && f.kind === 'family' && named(mother.surname) && !named(father.surname)) return mother.surname;
  return father.surname;
}

export function births(w: World, T: Tuning): void {
  const K = knob(T);
  const mothers = w.living.filter((p) => alive(p) && p.female && p.spouse >= 0 && alive(w.people[p.spouse]));
  for (const mother of mothers) {
    const father = w.people[mother.spouse];
    const lower = Math.min(mother.realm, father.realm) as Realm;
    if (age(w, mother) < K['birth.fromAge'] || age(w, mother) > FERTILE_UNTIL(T)(mother.realm)) continue;
    if (rand(w.seed, 'BIRTH', w.year, mother.id) % 1000 >= BIRTH(T)(lower)) continue;
    const key = rand(w.seed, 'BIRTH/key', w.year, mother.id);
    const order = mother.children.length + 1;
    const roots = childRoots(w, T, father, mother, order, key);
    undergo(mother, 'parent');
    undergo(father, 'parent');
    w.stats.births = (w.stats.births ?? 0) + 1;
    const household = mother.faction >= 0 ? w.factions[mother.faction] : null;
    if (!Object.keys(roots).length) {
      w.stats.rootlessBirths = (w.stats.rootlessBirths ?? 0) + 1;
      // A family is a household and keeps its mortal children: they carry the bloodline on.
      // Elsewhere a rootless child grows up among the commoners, counted but not followed.
      if (household?.kind !== 'family') continue;
    }
    const child = newPerson(w, T, {
      surname: householdSurname(w, father, mother, mother.faction),
      female: roll(K['birth.femalePercent'], w.seed, 'BIRTH/sex', key),
      born: w.year,
      faction: mother.faction,
      county: mother.county,
      father: father.id,
      mother: mother.id,
      roots,
      personality: inheritPersonality(w, T, father.personality, mother.personality, 'child', key),
    });
    upbringing(w, T, child);
  }
}

/** At six, roots are tested in front of the family; at twelve or so, a rooted child starts to cultivate. */
export function growUp(w: World, T: Tuning): void {
  for (const p of w.living) {
    if (!alive(p)) continue;
    const a = age(w, p);
    if (a === t(T, 'life.adultAge')) p.raisedIn = p.faction; // the roof they came of age under
    if (!p.rooted) continue;
    if (a === t(T, 'cultivation.bodyFromAge')) {
      const father = p.father >= 0 ? w.people[p.father] : null;
      const mother = p.mother >= 0 ? w.people[p.mother] : null;
      if (father && mother) observeBirthOf(w, T, father, mother, p);
      const n = rootCount(p);
      const deep = Math.max(...Object.values(p.roots).map((v) => v ?? 0));
      if (n >= 4 || deep >= 3) record(w, 'birth.rooted', { people: [p.mother >= 0 ? p.mother : p.id, p.father], county: p.county, x: describeRoots(p.roots), notability: deep >= 4 || n >= 5 ? 2 : 1 });
      if (p.realm === 0) {
        p.realm = 1;
        p.layer = 1;
        p.progress = 0;
      }
    }
  }
}

// -------------------------------------------------------------- marriage

const canMarry = (w: World, T: Tuning, p: Person) => alive(p) && age(w, p) >= t(T, 'marriage.minAge') && (p.spouse < 0 || !alive(w.people[p.spouse]));

function factionPower(w: World, T: Tuning, f: number): number {
  let s = 0;
  for (const p of w.living) if (p.faction === f && alive(p) && p.realm >= 1) s += POWER(T)(p.realm);
  return s;
}

/** Every faction's power at once: one pass over the people. */
function powers(w: World, T: Tuning): number[] {
  const s = w.factions.map(() => 0);
  for (const p of w.living) if (p.faction >= 0 && alive(p) && p.realm >= 1) s[p.faction] += POWER(T)(p.realm);
  return s;
}

/** Whose household the couple joins, by what each side's faction believes about inheritance. null: they cannot agree. */
function household(w: World, a: Person, b: Person): number | null {
  const wantsToKeep = (p: Person, other: Person) => {
    if (p.faction < 0) return false;
    const f = w.factions[p.faction];
    if (f.leader === p.id || f.heir === p.id) return true; // a leader, or their named heir, does not leave
    if (p.marryOut) return false; // hard times: they mean to marry into another household
    if (f.kind !== 'family') return p.faction >= 0 && other.faction < 0; // sects keep members; rogues and commoners move in
    const doctrine = factionInheritance(f);
    if (doctrine === 'father') return !p.female;
    if (doctrine === 'mother') return p.female;
    if (doctrine === 'stronger') return rootCount(p) >= rootCount(other);
    return !p.female; // custom: the bride moves
  };
  const ka = wantsToKeep(a, b);
  const kb = wantsToKeep(b, a);
  if (a.faction === b.faction) return a.faction;
  if (ka && !kb) return a.faction;
  if (kb && !ka) return b.faction;
  if (!ka && !kb) return a.faction >= 0 ? (a.female ? b.faction : a.faction) : b.faction;
  return null;
}

/** How the head of `judge`'s faction values a match for their member `own` with `other` (Fix 1: subjective beliefs only). */
export function matchScore(
  w: World,
  T: Tuning,
  own: Person,
  other: Person,
  judge: Person | null,
  keyBase: number,
  ownPower: number,
  doctrine = own.faction >= 0 ? factionInheritance(w.factions[own.faction]) : 'father',
): number {
  const K = knob(T);
  const pers = judge?.personality ?? own.personality;
  const f = own.faction >= 0 ? w.factions[own.faction] : null;
  const passes = doctrine === 'father' ? !other.female : doctrine === 'mother' ? other.female : true;
  let s = rootCount(other) * t(T, passes ? 'marriage.rootPass' : 'marriage.rootOther') + other.realm * K['marriage.perRealm'] - div(Math.abs(age(w, own) - age(w, other)), K['marriage.ageGapStep']);
  if (other.faction >= 0 && other.faction !== own.faction) {
    if (f) {
      const rel = f.relations[other.faction]?.value ?? 0;
      s += div(rel, K['marriage.relationStep']) + div(pers.ambition, K['marriage.ambitionStep']);
      const est = believed(w, T, f, other.faction);
      if (est.known) {
        if (est.power * 100 < ownPower * K['marriage.weakerPercent']) s -= div(pers.pride, K['marriage.prideStep']);
        // Believed prosperity inferred strictly from believed wealth, never reading true `other.provision`.
        const believedProv = clamp(div((est.stones - 200) * 100, 400), -100, 100);
        s += div(believedProv * K['marriage.prosperityPull'], 100);
      } else {
        // Unobserved house: mild pride caution without peeking at true power or provision.
        s -= div(pers.pride, K['marriage.prideStep'] * 2);
      }
    } else {
      const bStones = getBelief(w, 'person', own.id, 'faction', other.faction, 'stones');
      if (bStones) {
        const believedProv = clamp(div((Number(bStones.value) - 200) * 100, 400), -100, 100);
        s += div(believedProv * K['marriage.prosperityPull'], 100);
      }
    }
  }
  if (other.faction < 0 && other.realm < 2) s -= div(pers.pride, K['marriage.commonerPrideStep']); // a commoner
  const noise = K['marriage.noise'];
  return s + (rand(w.seed, 'MATCH/noise', keyBase, other.id) % (2 * noise + 1)) - noise;
}

function outsider(w: World, T: Tuning, own: Person, key: number): Person {
  const rooted = roll(t(T, 'marriage.outsiderRooted'), w.seed, 'OUTSIDER/rooted', key);
  const p = newPerson(w, T, {
    surname: surname(w.seed, 'outsider', key),
    female: !own.female,
    born: own.born + (rand(w.seed, 'OUTSIDER/age', key) % (2 * t(T, 'marriage.outsiderAgeSpread') + 1)) - t(T, 'marriage.outsiderAgeSpread'),
    faction: own.faction,
    county: own.county,
    roots: rooted ? rollRoots(w, T, null, 'outsider', key) : {},
    realm: rooted ? 2 : 0,
  });
  p.lifespan = Math.max(p.lifespan, age(w, p) + t(T, 'marriage.outsiderLifeLeft'));
  upbringing(w, T, p);
  return p;
}

/** May `a` and `b` marry each other: both of age and free, a man and a woman, not close kin. */
export const mayWed = (w: World, T: Tuning, a: Person, b: Person): boolean => a.id !== b.id && a.female !== b.female && canMarry(w, T, a) && canMarry(w, T, b) && !isCloseKin(w, a, b);

/**
 * `a` and `b` marry by agreement between their houses (acts.ts): they live where the two
 * households' customs agree; where they do not, with `yielded`, the side that gave way.
 */
export function wedAgreed(w: World, T: Tuning, a: Person, b: Person, yielded: number): void {
  wed(w, T, a, b, household(w, a, b) ?? yielded);
}

function wed(w: World, T: Tuning, a: Person, b: Person, home: number): void {
  const fa = a.faction;
  const fb = b.faction;
  marry(w, a, b);
  undergo(a, 'wed');
  undergo(b, 'wed');
  delete a.marryOut;
  delete b.marryOut;
  const prominent = [a, b].some((p) => p.realm >= 4 || (p.faction >= 0 && (w.factions[p.faction].leader === p.id || w.people[w.factions[p.faction].leader]?.children.includes(p.id))));
  if (fa >= 0 || fb >= 0) record(w, 'marriage', { people: [a.id, b.id], factions: [fa, fb], notability: fa >= 0 && fb >= 0 && fa !== fb && prominent ? 2 : 1 });
  for (const p of [a, b]) {
    if (p.faction !== home) {
      setFaction(w, p, home);
      p.county = home >= 0 && w.factions[home].seat >= 0 ? w.factions[home].seat : p.county;
      p.dissent = 0;
    }
  }
  if (fa >= 0 && fb >= 0 && fa !== fb) {
    for (const [x, y] of [
      [fa, fb],
      [fb, fa],
    ]) {
      const r = relation(w, x, y);
      r.value = clamp(r.value + t(T, 'relation.marriage'), -100, 100);
      r.marriages++;
    }
  }
}

/**
 * Memories fade: grievances and debts lose a little weight each year, and vanish at zero.
 * Once a year, on each person's own xun, after they have taken in last year. A memory
 * formed this year has not had its year yet and keeps its weight.
 */
export function fadeMemories(w: World, T: Tuning, who: readonly Person[] = w.living): void {
  const fade = t(T, 'memory.fadePerYear');
  for (const p of who) {
    if (!alive(p) || !p.memories.length) continue;
    for (const m of p.memories) if (m.year < w.year) m.weight = m.weight > 0 ? Math.max(0, m.weight - fade) : Math.min(0, m.weight + fade);
    p.memories = p.memories.filter((m) => m.weight !== 0);
  }
}

export function relation(w: World, a: number, b: number) {
  const f = w.factions[a];
  return (f.relations[b] ??= { value: 0, war: false, warSince: -1, truceUntil: -1, alliance: false, marriages: 0 });
}

export function marriages(w: World, T: Tuning): void {
  const K = knob(T);
  const single = w.living.filter((p) => canMarry(w, T, p));
  const taken = new Set<number>();
  const ownPowers = powers(w, T); // each faction knows only its own strength; others are weighed via `believed()`
  const bar = (h: Faction | null) => K['marriage.acceptAbove'] + (h ? div(Math.max(0, h.provision ?? 0) * K['marriage.namePride'], 100) : 0);
  for (const f of w.factions) {
    if (f.ended >= 0) continue;
    const judge = f.leader >= 0 ? w.people[f.leader] : null;
    const doctrine = factionInheritance(f);
    const mine = single.filter((p) => p.faction === f.id && !taken.has(p.id)).sort((a, b) => a.born - b.born || a.id - b.id);
    for (const own of mine.slice(0, K['marriage.perFaction'])) {
      if (taken.has(own.id)) continue;
      const key = rand(w.seed, 'MATCH', w.year, own.id);
      let best: Person | null = null;
      let bestScore = -1000;
      for (const other of single) {
        if (taken.has(other.id) || other.female === own.female || other.id === own.id) continue;
        if (Math.abs(age(w, own) - age(w, other)) > Math.max(K['marriage.maxGap'], div(age(w, own), K['marriage.gapPerAge']))) continue;
        if (other.faction >= 0 && other.faction !== own.faction) {
          const r = f.relations[other.faction];
          if (r && (r.war || r.value < 0)) continue;
        }
        if (isCloseKin(w, own, other)) continue;
        const s = matchScore(w, T, own, other, judge, key, ownPowers[f.id], doctrine);
        if (s > bestScore) {
          best = other;
          bestScore = s;
        }
      }
      // The other side must want it too, and the two households must agree where the couple lives.
      // A prosperous house asks more of a match: its name is something to keep up.
      if (best && bestScore >= bar(f)) {
        const theirJudge = best.faction >= 0 && w.factions[best.faction].leader >= 0 ? w.people[w.factions[best.faction].leader] : best;
        const home = household(w, own, best);
        const theirOwnPower = best.faction >= 0 ? ownPowers[best.faction] : 0;
        if (home !== null && matchScore(w, T, best, own, theirJudge, key + 1, theirOwnPower) >= bar(best.faction >= 0 ? w.factions[best.faction] : null)) {
          taken.add(own.id);
          taken.add(best.id);
          wed(w, T, own, best, home);
          continue;
        }
      }
      // Otherwise, a match from among the commoners of the county. A prosperous house is slow to
      // allow it; a hungry one has no room for another mouth; one who means to marry out will not.
      const prov = f.provision ?? 0;
      const pride = 100 - div(Math.max(0, prov) * K['marriage.commonerPride'], 100);
      const hunger = 100 - div(Math.max(0, -prov) * K['marriage.commonerHunger'], 100);
      const commoner = div(div(K['marriage.commonerChance'] * pride, 100) * hunger, 100);
      if (!own.marryOut && rand(w.seed, 'MATCH/commoner', key) % 100 < commoner) {
        taken.add(own.id);
        wed(w, T, own, outsider(w, T, own, key), own.faction);
      }
    }
  }
  // Rogues marry rarely, and their children are rogues too.
  for (const p of single) {
    if (p.faction >= 0 || taken.has(p.id) || !roll(K['marriage.rogueChance'], w.seed, 'ROGUE/marry', w.year, p.id)) continue;
    taken.add(p.id);
    const spouse = outsider(w, T, p, rand(w.seed, 'ROGUE/spouse', w.year, p.id));
    marry(w, p, spouse);
    undergo(p, 'wed');
  }
}

// ----------------------------------------------------------------- rogues

export function rogues(w: World, T: Tuning): void {
  // Rooted commoners who found a method somewhere.
  for (const region of w.geo.regions) {
    for (let i = 0; i < t(T, 'rogue.perRegion'); i++) {
      const c = cursor(w.seed, 'ROGUE/new', w.year, region.id, i);
      const county = c.pick(region.counties);
      const p = newPerson(w, T, { surname: surname(w.seed, 'rogue', w.year, region.id, i), female: c.chance(t(T, 'rogue.femalePercent')), born: w.year - c.range(t(T, 'rogue.ageMin'), t(T, 'rogue.ageMax')), faction: -1, county, roots: rollRoots(w, T, null, 'rogue', w.year, region.id, i), realm: 2, layer: 1 });
      if (!p.rooted) {
        p.roots = { [randomElement(w, T, 'rogue', w.year, region.id, i)]: 1 };
        p.rooted = true;
        p.method = strongest(p.roots);
      }
      p.lifespan = Math.max(p.lifespan, age(w, p) + t(T, 'rogue.lifeLeft'));
      upbringing(w, T, p);
    }
  }
  for (const p of w.living) {
    if (!alive(p) || p.faction >= 0 || p.realm < 2) continue;
    // Ambitious Foundation rogues found families on unclaimed land.
    if (p.realm >= t(T, 'rogue.foundRealm') && p.personality.ambition >= t(T, 'rogue.foundAmbition') && roll(t(T, 'rogue.foundChance'), w.seed, 'ROGUE/found', w.year, p.id)) {
      const spots = [p.county, ...w.adjacency[p.county]].filter((c) => w.counties[c].owner < 0);
      if (spots.length) {
        foundFamily(w, T, p, spots[0], -1, 'founded');
        continue;
      }
    }
    // Others look for a faction nearby that will have them.
    if (!roll(t(T, 'rogue.joinChance'), w.seed, 'ROGUE/join', w.year, p.id)) continue;
    const f = takenInBy(w, T, p);
    if (f) enrol(w, T, p, f, 'joined');
  }
}

/**
 * The first sect or company near a cultivator that would take them in: one with stones to spare,
 * whose leader thinks them worth it, with no grudge either way. Families take in only by marriage.
 */
export function takenInBy(w: World, T: Tuning, p: Person): Faction | null {
  const near = [p.county, ...w.adjacency[p.county]];
  const candidates = w.factions.filter((f) => (f.ended < 0 && f.kind !== 'family' && w.counties.some((c) => c.owner === f.id && near.includes(c.id))) || (f.ended < 0 && f.kind === 'mercenary'));
  for (const f of candidates) {
    if (f.shortage || f.id === p.faction) continue; // no stones to spare for another mouth
    const leader = f.leader >= 0 ? w.people[f.leader] : null;
    const want = f.kind === 'mercenary' ? t(T, 'join.companyWant') : rootCount(p) * t(T, 'join.perRoot') + p.realm * t(T, 'join.perRealm');
    const bar = leader ? div(leader.personality.pride, 2) + t(T, 'join.bar') : t(T, 'join.barLeaderless');
    // Neither takes in, nor goes to, someone they hold a grudge against.
    if (leader && (grievance(leader, p.id) > 0 || grievance(p, leader.id) > t(T, 'join.grudge'))) continue;
    if (want >= bar) return f;
  }
  return null;
}

export function enrol(w: World, T: Tuning, p: Person, f: Faction, kind: 'joined' | 'enrolled'): void {
  const from = p.faction;
  setFaction(w, p, f.id);
  p.dissent = 0;
  if (f.seat >= 0) p.county = f.seat;
  // Taken in: remembered of the head who took them, with gratitude (docs/14 §4).
  if (f.leader >= 0 && f.leader !== p.id) remember(T, p, { year: w.year, kind: 'taken_in', person: f.leader, faction: f.id, weight: t(T, 'memory.takenIn') });
  raiseBeliefs(w, T, p, []);
  record(w, kind, { people: [p.id], factions: [f.id, from], notability: p.realm >= 3 ? 2 : 1 });
}

export function foundFamily(w: World, T: Tuning, head: Person, county: number, parent: number, how: 'founded' | 'schism', followers: Person[] = []): Faction {
  const id = w.factions.length;
  const f: Faction = {
    id,
    name: `${head.surname} family`,
    kind: 'family',
    founded: w.year,
    ended: -1,
    endReason: '',
    parent,
    leader: head.id,
    succession: 'eldest',
    seat: county,
    stones: 0,
    grain: 0,
    colour: ['#b0413e', '#3e6db0', '#4f8f4a', '#c08a2e', '#7a4fa0', '#2e9c9c', '#a05a2c', '#5c6b7a', '#c25b8a', '#6f8f2e'][id % 10],
    archive: { tides: {}, inheritance: null, veins: {} },
    archivist: -1,
    relations: {},
    lastDecision: null,
    isPlayer: false,
  };
  f.founder = head.id;
  if (w.factions.some((x) => x.name === f.name && x.ended < 0)) f.name = county >= 0 ? `${head.surname} family of ${w.geo.counties[county].name}` : `${head.surname} family of ${fullName(head).split(' ')[1]}`;
  w.factions.push(f);
  if (how === 'founded') mintStones(w, { kind: 'faction', id }, t(T, 'family.startStones'), 'family_founded');
  if (county >= 0) w.counties[county].owner = id;
  const household = [head, ...[head.spouse, ...head.children].filter((x) => x >= 0).map((x) => w.people[x]).filter((p) => alive(p) && (p.faction === head.faction || p.faction < 0)), ...followers];
  const seen = new Set<number>();
  for (const p of household) {
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    setFaction(w, p, id);
    p.county = county >= 0 ? county : p.county;
    p.dissent = 0;
  }
  if (how === 'founded') record(w, 'founded', { people: [head.id], factions: [id], county, notability: 2 });
  return f;
}

export { describeRoots, factionPower, givenName, fullName };
