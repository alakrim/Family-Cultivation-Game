// Factions are their people (docs/00, docs/02 §6.3). A faction has no will of
// its own: each year its leader and elders score the options from their own
// personality, grudges and situation, and the weighted council chooses. A new
// leader brings new scores, so a faction's course can change overnight.

import type { Decision, DecisionOption, Faction, Person, World } from './types.ts';
import { TRAITS } from './types.ts';
import { cursor, div, clamp, rand } from './util.ts';
import { t, type Tuning } from './tuning.ts';
import { age, alive, newPerson, rollRoots, fullName } from './people.ts';
import { record } from './chronicle.ts';
import { relation, foundFamily, remember } from './life.ts';
import { force, battle } from './conflict.ts';
import { appointArchivist, factionInheritance, raiseBeliefs, upbringing } from './knowledge.ts';
import { surname, sectName } from './names.ts';

const living = (w: World, f: number) => w.people.filter((p) => p.faction === f && alive(p));
const ownCounties = (w: World, f: number) => w.counties.filter((c) => c.owner === f).map((c) => c.id);
const countyValue = (w: World, id: number) => w.geo.counties[id].fertility + w.counties[id].veins.reduce((a, v) => a + v.grade * v.grade * 4, 0);

// ------------------------------------------------------------------ people

/** What one person thinks of another: kinship, likeness of character, and memories. */
export function opinion(w: World, a: Person, b: Person): number {
  let o = 0;
  if (a.spouse === b.id) o += 50;
  if (a.father === b.id || a.mother === b.id || b.father === a.id || b.mother === a.id) o += 40;
  else if ((a.father >= 0 && a.father === b.father) || (a.mother >= 0 && a.mother === b.mother)) o += 25;
  if (a.faction === b.faction && a.faction >= 0) o += 10;
  let diff = 0;
  for (const k of TRAITS) diff += Math.abs(a.personality[k] - b.personality[k]);
  o += 20 - div(diff, 20);
  for (const m of a.memories) if (m.person === b.id) o += m.weight;
  const f = a.faction >= 0 ? w.factions[a.faction] : null;
  if (f && f.leader === b.id) o -= a.dissent;
  return o;
}

/** A councillor's grievance against another faction: what they personally remember. */
function grudge(p: Person, faction: number): number {
  let g = 0;
  for (const m of p.memories) if (m.faction === faction && m.weight < 0) g -= m.weight;
  return Math.min(g, 150);
}

const LEADER_TITLE: Record<string, string> = { family: 'the head', sect: 'the sect master', mercenary: 'the captain' };

// --------------------------------------------------------------- decisions

export function council(w: World, T: Tuning, f: Faction, people: Person[]): { p: Person; weight: number }[] {
  const leader = f.leader >= 0 ? w.people[f.leader] : null;
  const elders = people
    .filter((p) => p.id !== f.leader && p.realm >= 2 && age(w, p) >= 18)
    .sort((a, b) => b.realm - a.realm || b.layer - a.layer || a.born - b.born || a.id - b.id)
    .slice(0, t(T, 'council.size'));
  const out = elders.map((p) => ({ p, weight: 1 }));
  if (leader) out.unshift({ p: leader, weight: t(T, `council.leaderWeight.${f.kind}`) });
  return out;
}

interface Situation {
  own: number; // our power
  losses: number; // our people killed in battle in the last ten years
  shortage: boolean;
  powers: Map<number, number>;
  threat: number; // the worst power edge a hostile neighbour has over us, in tens of percent
}

function neighbours(w: World, f: Faction, people: Person[]): number[] {
  const mine = ownCounties(w, f.id);
  const near = new Set<number>(mine);
  if (!mine.length) for (const p of people) near.add(p.county);
  for (const c of [...near]) for (const nb of w.adjacency[c]) near.add(nb);
  const ids = new Set<number>();
  for (const c of near) {
    const o = w.counties[c].owner;
    if (o >= 0 && o !== f.id && w.factions[o].ended < 0) ids.add(o);
  }
  for (const [k, r] of Object.entries(f.relations)) if (r.war && w.factions[Number(k)].ended < 0) ids.add(Number(k));
  return [...ids].sort((a, b) => a - b);
}

function options(w: World, T: Tuning, f: Faction, people: Person[], near: number[]): DecisionOption[] {
  const out: DecisionOption[] = [{ kind: 'consolidate', target: -1, label: 'keep to itself' }];
  const mine = ownCounties(w, f.id);
  const base = mine.length ? mine : [...new Set(people.map((p) => p.county))];
  const free = [...new Set(base.flatMap((c) => [c, ...w.adjacency[c]]))].filter((c) => w.counties[c].owner < 0).sort((a, b) => countyValue(w, b) - countyValue(w, a) || a - b);
  const fighters = people.filter((p) => p.realm >= 2).length;
  if (free.length && fighters >= 2 * (mine.length + 1)) out.push({ kind: 'expand', target: free[0], label: `claim ${w.geo.counties[free[0]].name}` });
  for (const g of near) {
    const r = f.relations[g];
    const truce = r && r.truceUntil >= w.year;
    if (r?.war) {
      out.push({ kind: 'war', target: g, label: `press the war on ${w.factions[g].name}` });
      out.push({ kind: 'peace', target: g, label: `seek peace with ${w.factions[g].name}` });
      continue;
    }
    if (r?.alliance || truce) continue;
    out.push({ kind: 'raid', target: g, label: `raid ${w.factions[g].name}` });
    out.push({ kind: 'war', target: g, label: `make war on ${w.factions[g].name}` });
    if ((r?.value ?? 0) >= t(T, 'relation.allyThreshold')) out.push({ kind: 'ally', target: g, label: `seek an alliance with ${w.factions[g].name}` });
  }
  if (f.kind !== 'family') out.push({ kind: 'recruit', target: -1, label: 'take in disciples' });
  return out;
}

/** One councillor's scores: their personality and memories, the faction's situation. */
function score(w: World, T: Tuning, f: Faction, p: Person, o: DecisionOption, s: Situation, key: number): number {
  const q = p.personality;
  const pc = (trait: number, id: string) => div(trait * t(T, id), 100);
  const noise = (rand(w.seed, 'COUNCIL/noise', key, p.id, o.kind, o.target) % (2 * t(T, 'council.noise') + 1)) - t(T, 'council.noise');
  const theirs = o.target >= 0 && o.kind !== 'expand' ? s.powers.get(o.target) ?? 0 : 0;
  const edge = theirs + s.own > 0 ? div(div(s.own * 1000, s.own + theirs) - 500, 100) : 0;
  const share = theirs + s.own > 0 ? div(s.own * 100, s.own + theirs) : 50;
  const rel = o.target >= 0 && o.kind !== 'expand' ? f.relations[o.target]?.value ?? 0 : 0;
  const g = o.target >= 0 && o.kind !== 'expand' ? grudge(p, o.target) : 0;
  let u = 0;
  switch (o.kind) {
    case 'consolidate':
      u = t(T, 'decision.consolidate.base') + pc(q.prudence, 'decision.consolidate.prudence') + s.losses * t(T, 'decision.consolidate.lossPerDeath');
      break;
    case 'expand':
      u = pc(q.ambition, 'decision.expand.ambition') + pc(q.greed, 'decision.expand.greed') + pc(q.prudence, 'decision.expand.prudence') + div(countyValue(w, o.target), 10) * t(T, 'decision.expand.value');
      break;
    case 'raid':
      u = t(T, 'decision.raid.base') + pc(q.greed, 'decision.raid.greed') + pc(q.ruthlessness, 'decision.raid.ruthlessness') + pc(q.prudence, 'decision.raid.prudence') + pc(g, 'decision.raid.grudge') + edge * t(T, 'decision.raid.edge') + pc(rel, 'decision.raid.relation') + (s.shortage ? t(T, 'decision.raid.shortage') : 0);
      if (share < t(T, 'decision.acceptRatio')) u -= 1000;
      break;
    case 'war': {
      const ongoing = f.relations[o.target]?.war ? t(T, 'decision.war.ongoing') : 0;
      u = t(T, 'decision.war.base') + ongoing + pc(q.ambition, 'decision.war.ambition') + pc(q.ruthlessness, 'decision.war.ruthlessness') + pc(q.pride, 'decision.war.pride') + pc(q.prudence, 'decision.war.prudence') + pc(g, 'decision.war.grudge') + edge * t(T, 'decision.war.edge') + pc(rel, 'decision.war.relation');
      if (share < t(T, 'decision.acceptRatio') && !ongoing) u -= 1000;
      break;
    }
    case 'peace':
      u = t(T, 'decision.peace.base') + (s.shortage ? t(T, 'decision.peace.shortage') : 0) + (w.year - (f.relations[o.target]?.warSince ?? w.year)) * t(T, 'decision.peace.perYearAtWar') + pc(q.prudence, 'decision.peace.prudence') + s.losses * t(T, 'decision.peace.lossPerDeath') + pc(q.pride, 'decision.peace.pride') + pc(g, 'decision.peace.grudge') + pc(q.ruthlessness, 'decision.peace.ruthlessness') + edge * t(T, 'decision.peace.edge');
      break;
    case 'ally':
      u = t(T, 'decision.ally.base') + pc(q.prudence, 'decision.ally.prudence') + pc(q.loyalty, 'decision.ally.loyalty') + pc(rel, 'decision.ally.relation') + pc(q.pride, 'decision.ally.pride') + s.threat * t(T, 'decision.ally.threat');
      break;
    case 'recruit': {
      const cultivators = w.people.filter((x) => x.faction === f.id && alive(x) && x.realm >= 2).length;
      u = t(T, 'decision.recruit.base') + pc(q.ambition, 'decision.recruit.ambition') + (cultivators < 8 ? t(T, 'decision.recruit.understaffed') : 0) + (f.stones >= t(T, 'recruit.cost') * t(T, 'recruit.youths') ? 0 : -200);
      break;
    }
  }
  return u + noise;
}

function situation(w: World, T: Tuning, f: Faction, near: number[]): Situation {
  const powers = new Map<number, number>();
  for (const g of near) powers.set(g, force(w, T, g).total);
  const own = force(w, T, f.id).total;
  let threat = 0;
  for (const g of near) if ((f.relations[g]?.value ?? 0) < 0) threat = Math.max(threat, div(((powers.get(g) ?? 0) - own) * 10, Math.max(1, own)));
  const losses = w.people.filter((p) => p.faction === f.id && p.cause === 'battle' && p.died >= w.year - 10).length;
  return { own, losses, shortage: !!f.shortage, powers, threat: clamp(threat, 0, 10) };
}

/** Run a council: every voice scores every option; the weighted sum decides. */
export function decide(w: World, T: Tuning, f: Faction): Decision | null {
  const people = living(w, f.id);
  if (!people.length) return null;
  const near = neighbours(w, f, people);
  const opts = options(w, T, f, people, near);
  const s = situation(w, T, f, near);
  const key = rand(w.seed, 'COUNCIL', w.year, f.id);
  const seats = council(w, T, f, people);
  const totals = opts.map(() => 0);
  const votes: Decision['votes'] = [];
  for (const { p, weight } of seats) {
    const scores: Record<string, number> = {};
    let top = 0;
    let topScore = -Infinity;
    opts.forEach((o, i) => {
      const u = score(w, T, f, p, o, s, key);
      scores[o.label] = u;
      totals[i] += u * weight;
      if (u > topScore) {
        topScore = u;
        top = i;
      }
    });
    votes.push({ person: p.id, weight, choice: opts[top].label, scores });
  }
  let chosen = 0;
  for (let i = 1; i < opts.length; i++) if (totals[i] > totals[chosen]) chosen = i;
  const d: Decision = { year: w.year, term: div((w.tick % 36) * 2, 3), chosen: opts[chosen], votes };
  // Those overruled by a wide margin hold it against the leader.
  for (const v of votes) {
    if (v.person === f.leader) continue;
    const gap = v.scores[v.choice] - v.scores[opts[chosen].label];
    if (gap >= t(T, 'dissent.minGap')) w.people[v.person].dissent += div(gap * t(T, 'dissent.perGap'), 100);
  }
  f.lastDecision = d;
  return d;
}

/** A short "why", in the chronicle's words. */
function why(w: World, f: Faction, d: Decision): string {
  const leaderVote = d.votes.find((v) => v.person === f.leader);
  const against = d.votes.filter((v) => v.person !== f.leader && v.choice !== d.chosen.label).length;
  const elders = d.votes.length - (leaderVote ? 1 : 0);
  const lead = leaderVote ? `${LEADER_TITLE[f.kind]}, ${fullName(w.people[f.leader])}, ${leaderVote.choice === d.chosen.label ? 'wanted it' : `wanted to ${leaderVote.choice}, but was outvoted`}` : 'no leader';
  return elders ? `${lead}; ${against} of ${elders} elders wanted something else` : lead;
}

function recruit(w: World, T: Tuning, f: Faction): number {
  const counties = ownCounties(w, f.id);
  const n = t(T, 'recruit.youths') + t(T, 'recruit.perCounty') * counties.length;
  const afford = Math.min(n, div(f.stones, Math.max(1, t(T, 'recruit.cost'))));
  const home = f.seat >= 0 ? f.seat : w.people[f.leader]?.county ?? 0;
  for (let i = 0; i < afford; i++) {
    const c = cursor(w.seed, 'RECRUIT', w.year, f.id, i);
    // A sect tests many and keeps the best roots it finds.
    const a = rollRoots(w, T, null, 'recruit', w.year, f.id, i, 0);
    const b = rollRoots(w, T, null, 'recruit', w.year, f.id, i, 1);
    const roots = Object.values(b).reduce((x, y) => x + (y ?? 0), 0) > Object.values(a).reduce((x, y) => x + (y ?? 0), 0) ? b : a;
    const p = newPerson(w, T, { surname: surname(w.seed, 'recruit', w.year, f.id, i), female: c.chance(45), born: w.year - c.range(10, 16), faction: f.id, county: c.pick(counties.length ? counties : [home]), roots, realm: 1, layer: c.range(1, 5) });
    upbringing(w, T, p);
  }
  f.stones -= afford * t(T, 'recruit.cost');
  return afford;
}

function accepts(w: World, T: Tuning, g: Faction, kind: 'peace' | 'ally', other: number): boolean {
  const people = living(w, g.id);
  if (!people.length) return false;
  const near = neighbours(w, g, people);
  const s = situation(w, T, g, near);
  s.powers.set(other, force(w, T, other).total);
  const key = rand(w.seed, 'ANSWER', w.year, g.id, other, kind);
  let yes = 0;
  let no = 0;
  for (const { p, weight } of council(w, T, g, people)) {
    const u = score(w, T, g, p, { kind, target: other, label: kind }, s, key);
    const alt = kind === 'peace' ? score(w, T, g, p, { kind: 'war', target: other, label: 'war' }, s, key) : 0;
    if (u > alt) yes += weight;
    else no += weight;
  }
  return yes > no;
}

export function act(w: World, T: Tuning, f: Faction, d: Decision): void {
  const o = d.chosen;
  const reason = why(w, f, d);
  w.stats[`decision.${o.kind}`] = (w.stats[`decision.${o.kind}`] ?? 0) + 1;
  const ten = f.tenure;
  if (ten && ten.leader === f.leader) {
    ten.decisions++;
    if (o.kind === 'raid' || o.kind === 'war') ten.aggressive++;
  }
  switch (o.kind) {
    case 'expand':
      if (w.counties[o.target].owner < 0) {
        w.counties[o.target].owner = f.id;
        if (f.seat < 0) {
          f.seat = o.target;
          for (const p of living(w, f.id)) p.county = o.target;
        }
        record(w, 'expand', { factions: [f.id], county: o.target, notability: 1 });
      }
      break;
    case 'recruit': {
      const n = recruit(w, T, f);
      if (n) record(w, 'recruit', { factions: [f.id], x: n, notability: 1 });
      break;
    }
    case 'raid':
    case 'war': {
      const g = w.factions[o.target];
      const theirs = w.counties.filter((c) => c.owner === g.id).map((c) => c.id);
      const mine = new Set(ownCounties(w, f.id));
      const reach = theirs.filter((c) => mine.has(c) || w.adjacency[c].some((nb) => mine.has(nb)));
      let target: number;
      if (theirs.length) target = (reach.length ? reach : theirs).sort((a, b) => countyValue(w, b) - countyValue(w, a) || a - b)[0];
      else {
        // A landless enemy is fought where most of its people are.
        const where = new Map<number, number>();
        for (const p of living(w, g.id)) where.set(p.county, (where.get(p.county) ?? 0) + 1);
        if (!where.size) break;
        target = [...where].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
      }
      if (o.kind === 'war') {
        const r1 = relation(w, f.id, g.id);
        const r2 = relation(w, g.id, f.id);
        if (!r1.war) {
          r1.war = r2.war = true;
          r1.warSince = r2.warSince = w.year;
          r1.value = clamp(r1.value + t(T, 'relation.war'), -100, 100);
          r2.value = clamp(r2.value + t(T, 'relation.war'), -100, 100);
          record(w, 'war.declared', { factions: [f.id, g.id], why: reason, notability: 2 });
        }
      }
      battle(w, T, f, g, target, o.kind, reason);
      break;
    }
    case 'peace': {
      const g = w.factions[o.target];
      if (accepts(w, T, g, 'peace', f.id)) {
        for (const [x, y] of [
          [f.id, g.id],
          [g.id, f.id],
        ]) {
          const r = relation(w, x, y);
          r.war = false;
          r.truceUntil = w.year + t(T, 'relation.truceYears');
          r.value = clamp(r.value + t(T, 'relation.peace'), -100, 100);
        }
        record(w, 'peace', { factions: [f.id, g.id], why: reason, notability: 2 });
      } else record(w, 'peace.refused', { factions: [f.id, g.id], notability: 1 });
      break;
    }
    case 'ally': {
      const g = w.factions[o.target];
      if (accepts(w, T, g, 'ally', f.id)) {
        for (const [x, y] of [
          [f.id, g.id],
          [g.id, f.id],
        ]) {
          const r = relation(w, x, y);
          r.alliance = true;
          r.value = clamp(r.value + t(T, 'relation.alliance'), -100, 100);
        }
        record(w, 'alliance', { factions: [f.id, g.id], why: reason, notability: 2 });
      }
      break;
    }
  }
}

/** Each faction thinks once a year, on its own day, so the work is spread out (docs/02 §4). */
export const decisionXun = (f: Faction) => (f.id * 7 + 3) % 36;

export function factionDecisions(w: World, T: Tuning, xun: number): void {
  for (const f of w.factions) {
    if (f.ended >= 0 || decisionXun(f) !== xun || f.isPlayer) continue;
    const d = decide(w, T, f);
    if (d) act(w, T, f, d);
  }
}

// ------------------------------------------------------------ the year

function chooseSuccessor(w: World, f: Faction, people: Person[]): Person | null {
  const pool = people.filter((p) => p.realm >= 1);
  const candidates = pool.length ? pool : people;
  if (!candidates.length) return null;
  const old = f.leader >= 0 ? w.people[f.leader] : null;
  if (f.succession === 'eldest' && old) {
    const kids = candidates.filter((p) => old.children.includes(p.id) && age(w, p) >= 16).sort((a, b) => a.born - b.born || a.id - b.id);
    if (kids.length) return kids[0];
  }
  return candidates.slice().sort((a, b) => b.realm - a.realm || b.layer - a.layer || a.born - b.born || a.id - b.id)[0];
}

function endFaction(w: World, f: Faction, reason: string): void {
  f.ended = w.year;
  f.endReason = reason;
  for (const c of w.counties) if (c.owner === f.id) c.owner = -1;
  for (const p of w.people) if (alive(p) && p.faction === f.id) p.faction = -1;
  for (const other of w.factions) {
    const r = other.relations[f.id];
    if (r) r.war = r.alliance = false;
  }
  record(w, 'ended', { factions: [f.id], x: reason, notability: 2 });
}

function succession(w: World, T: Tuning, f: Faction, people: Person[]): void {
  const old = f.leader;
  const next = chooseSuccessor(w, f, people);
  if (!next) {
    endFaction(w, f, 'no one was left to lead it');
    return;
  }
  const before = f.tenure && f.tenure.decisions >= 3 ? div(f.tenure.aggressive * 100, f.tenure.decisions) : null;
  f.leader = next.id;
  f.tenure = { leader: next.id, since: w.year, aggressive: 0, decisions: 0, before };
  for (const p of people) p.dissent = 0;
  if (old >= 0) record(w, 'succession', { people: [next.id, old], factions: [f.id], notability: f.kind === 'sect' ? 3 : 2 });
}

function schism(w: World, T: Tuning, f: Faction, people: Person[]): void {
  const leader = w.people[f.leader];
  for (const p of people) {
    if (p.id === f.leader || p.dissent < t(T, 'schism.dissent') || p.personality.ambition < t(T, 'schism.ambition') || p.realm < t(T, 'schism.minRealm')) continue;
    if (rand(w.seed, 'SCHISM', w.year, p.id) % 100 >= t(T, 'schism.chance')) continue;
    // Followers: those who think more of the rebel than of the leader, and the rebel's own household.
    const followers = people.filter((q) => q.id !== p.id && q.id !== f.leader && (opinion(w, q, p) > opinion(w, q, leader) || q.spouse === p.id || q.father === p.id || q.mother === p.id));
    const mine = ownCounties(w, f.id);
    let county = mine.length >= 2 && mine.includes(p.county) && p.county !== f.seat ? p.county : -1;
    if (county < 0) county = [p.county, ...w.adjacency[p.county]].find((c) => w.counties[c].owner < 0) ?? -1;
    let g: Faction;
    if (f.kind === 'family') g = foundFamily(w, T, p, county, f.id, 'schism', followers);
    else {
      g = foundFamily(w, T, p, county, f.id, 'schism', followers);
      g.kind = f.kind;
      g.succession = f.succession;
      g.name = f.kind === 'sect' ? sectName(w.seed, 'schism', g.id) : `${p.surname}'s Company`;
    }
    for (const q of [p, ...followers]) raiseBeliefs(w, T, q, []);
    // The breakaway starts with the parent's records, copied or stolen.
    g.archive = JSON.parse(JSON.stringify(f.archive));
    g.stones = div(f.stones, 4);
    f.stones -= g.stones;
    for (const [x, y] of [
      [f.id, g.id],
      [g.id, f.id],
    ]) relation(w, x, y).value = -50;
    for (const q of [p, ...followers]) remember(q, { year: w.year, kind: 'betrayed', person: f.leader, faction: f.id, weight: -30 });
    remember(leader, { year: w.year, kind: 'betrayed', person: p.id, faction: g.id, weight: -60 });
    record(w, 'schism', { people: [p.id], factions: [g.id, f.id], county, x: followers.length, notability: 3 });
    return; // one schism a year is plenty
  }
}

export function factionYear(w: World, T: Tuning): void {
  for (const f of w.factions) {
    if (f.ended >= 0) continue;
    let people = living(w, f.id);
    if (!people.length) {
      endFaction(w, f, 'its last member died');
      continue;
    }
    if (f.leader < 0 || !alive(w.people[f.leader]) || w.people[f.leader].faction !== f.id) succession(w, T, f, people);
    if (f.ended >= 0) continue;
    f.tenure ??= { leader: f.leader, since: w.year, aggressive: 0, decisions: 0, before: null };
    const keeper = f.archivist;
    appointArchivist(w, T, f, people);
    if (f.archivist >= 0 && f.archivist !== keeper) record(w, 'archivist', { people: [f.archivist], factions: [f.id], notability: 1 });
    // Doctrine follows the records: when the archive's reading changes, the faction teaches it.
    if (f.archive.inheritance) {
      const now = factionInheritance(f);
      if (f.doctrine && f.doctrine !== now) record(w, 'doctrine', { factions: [f.id], x: now === 'stronger' ? 'the parent with more roots' : `the ${now}`, y: f.doctrine === 'stronger' ? 'the parent with more roots' : `the ${f.doctrine}`, notability: 2 });
      f.doctrine = now;
    }
    for (const p of people) p.dissent = Math.max(0, p.dissent - t(T, 'dissent.decay'));
    for (const r of Object.values(f.relations)) {
      if (r.value > t(T, 'relation.feudFloor') && !r.war) r.value += r.value > 0 ? -Math.min(r.value, t(T, 'relation.decay')) : Math.min(-r.value, t(T, 'relation.decay'));
    }
    schism(w, T, f, people);
    // Did a new leader change the faction's course?
    const ten = f.tenure;
    if (ten.before !== null && w.year - ten.since >= 10 && ten.decisions >= 5) {
      const now = div(ten.aggressive * 100, ten.decisions);
      if (ten.before >= 40 && now <= 10) record(w, 'policy', { people: [f.leader], factions: [f.id], x: 'peace', y: 'war', notability: 3 });
      else if (ten.before <= 10 && now >= 40) record(w, 'policy', { people: [f.leader], factions: [f.id], x: 'war', y: 'peace', notability: 3 });
      ten.before = null;
    }
  }
}
