// Acts between people (docs/14 §3.3 and §3.5, B4 and B5). The same acts for anyone, the player's
// head included: give a gift, ask a favour, call in a debt, apologise, propose a marriage between
// two houses, propose to swear as kin. Each is answered by the one asked, from what they feel for
// the one asking (bonds.ts `regard`), what they owe them (debts.ts), their temperament and their
// means, with a little of the year's chance. Each leaves a trace: stones moved, a debt made, paid
// or broken, a memory, a marriage, an entry in the chronicle. Asking is never free: the one asked
// remembers being asked, and a refusal is remembered by the one refused.
//
// Heads also act of their own accord, once a year on their house's turn (`houseActs`): a house
// with stones to spare helps a house in hard times whose head its own head is moved toward; a house
// in hard times calls in what other heads owe its head; a humble head makes amends to the member
// who resents them most. Nothing names a kind of person or house: who acts, and how it is
// answered, comes from who they are and what lies between them.

import type { Faction, Memory, Person, World } from './types.ts';
import type { OwnerRef } from './actions/types.ts';
import { t, type Tuning } from './tuning.ts';
import { clamp, div, rand, roll } from './util.ts';
import { alive, rootCount } from './people.ts';
import { regard, weigh, type Use } from './bonds.ts';
import { owed, settle } from './debts.ts';
import { grievance, grudgesAgainst } from './grudges.ts';
import { mayWed, remember, wedAgreed } from './life.ts';
import { hideOf, witOf } from './minds.ts';
import { record } from './chronicle.ts';
import { balanceOf, startAction, transferStones } from './actions/index.ts';
import { believed } from './intel.ts';
import { knowledgeOf } from './projection.ts';

export type ActKind = 'gift' | 'favour' | 'callIn' | 'apologise' | 'marriage' | 'sworn' | 'against';

/** How an act was answered, and the main reason, in plain words. */
export interface ActResult {
  act: ActKind;
  by: number;
  to: number;
  yes: boolean;
  why: string;
  stones?: number; // moved, if any
}

const result = (act: ActKind, by: Person, to: Person, yes: boolean, why: string, stones?: number): ActResult => ({ act, by: by.id, to: to.id, yes, why, ...(stones ? { stones } : {}) });

/** Counts each act asked, for the measurements (tools/acts.ts). */
const tried = (w: World, act: ActKind) => (w.stats[`act.${act}.asked`] = (w.stats[`act.${act}.asked`] ?? 0) + 1);

// ------------------------------------------------------------------ reading

/** Whose stones a person spends and receives: their house's if they lead it, else their own purse. */
export function purseOf(w: World, p: Person): OwnerRef {
  return p.faction >= 0 && w.factions[p.faction]?.ended < 0 && w.factions[p.faction]?.leader === p.id ? { kind: 'faction', id: p.faction } : { kind: 'person', id: p.id };
}

/** What `stones` are worth to `p`, 0..100: much to the poor, little to the rich. */
export function worth(w: World, T: Tuning, p: Person, stones: number): number {
  return clamp(div(stones * 100, balanceOf(w, purseOf(w, p)) + t(T, 'act.stonesFloor')), 0, 100);
}

/** How far `p` is moved toward `asker`: what they feel for them, weighed for `use`, and what they owe them. */
export function movedBy(w: World, T: Tuning, p: Person, asker: Person, use: Use): number {
  return weigh(regard(w, p, asker, T), use, T) + div(owed(T, p, asker.id, w.year) * t(T, 'act.debtPull'), 100);
}

/** The year's chance in an answer: the same ask, asked again at once, is answered the same. */
function chance(w: World, T: Tuning, act: ActKind, a: Person, b: Person): number {
  const j = t(T, 'act.chance');
  return (rand(w.seed, 'ACT', act, w.tick, a.id, b.id) % (2 * j + 1)) - j;
}

/** `p` remembers `m`, made of the act's kind, about `other`. */
function recall(w: World, T: Tuning, p: Person, kind: Memory['kind'], other: Person, weight: number): void {
  if (weight === 0) return;
  remember(T, p, { year: w.year, kind, person: other.id, faction: other.faction, weight: clamp(weight, -100, 100) });
}

/** Being asked at all: a small weight on the one asked, which fades. Asking again and again wears thin. */
const asked = (w: World, T: Tuning, target: Person, by: Person) => recall(w, T, target, 'asked', by, -t(T, 'memory.asked'));

/** Both lead a house: what passes between them is a matter between houses, and the chronicle says so. */
const heads = (w: World, a: Person, b: Person) => [a, b].every((p) => p.faction >= 0 && w.factions[p.faction]?.leader === p.id);

const usable = (w: World, a: Person, b: Person) => a.id !== b.id && alive(a) && alive(b);

// ------------------------------------------------------------------ the acts

/**
 * `giver` gives `stones` to `to`. It is refused by one too proud to take a gift from someone they
 * resent. Taken, it is remembered, and it leaves a debt as large as the gift was to them. At most
 * once a year to the same recipient so gifts cannot be stacked on a paused tick.
 */
export function gift(w: World, T: Tuning, giver: Person, to: Person, stones: number): ActResult {
  tried(w, 'gift');
  if (!usable(w, giver, to)) return result('gift', giver, to, false, 'no one to give to');
  const fromPurse = purseOf(w, giver);
  const toPurse = purseOf(w, to);
  if (stones <= 0 || balanceOf(w, fromPurse) < stones) return result('gift', giver, to, false, 'not enough stones');
  if (to.memories.some((m) => m.kind === 'gift' && m.person === giver.id && m.year === w.year)) {
    return result('gift', giver, to, false, 'they have already received a gift from you this year');
  }
  const r = regard(w, to, giver, T);
  if (div(r.resentment * to.personality.pride, 100) >= t(T, 'act.gift.refuseAbove')) {
    recall(w, T, giver, 'refused', to, -t(T, 'memory.refused'));
    return result('gift', giver, to, false, 'they would take nothing from you');
  }
  const felt = Math.min(worth(w, T, to, stones), t(T, 'act.gift.most'));
  const rec = startAction(w, T, {
    kind: 'gift',
    actorKind: fromPurse.kind === 'faction' ? 'faction' : 'person',
    actorId: fromPurse.id,
    targetKind: toPurse.kind === 'faction' ? 'faction' : 'person',
    targetId: toPurse.id,
    durationXun: 0,
    data: { amount: stones, reason: 'gift' },
  });
  if (rec.phase !== 'completed') return result('gift', giver, to, false, 'not enough stones');
  const moved = stones;
  recall(w, T, to, 'gift', giver, felt);
  if (heads(w, giver, to)) record(w, 'gift', { people: [giver.id, to.id], factions: [giver.faction, to.faction], x: moved, notability: 1 });
  w.stats['act.gift'] = (w.stats['act.gift'] ?? 0) + 1;
  return result('gift', giver, to, true, felt > 0 ? 'taken, and remembered' : 'taken, though it was little to them', moved);
}

/**
 * `asker` asks `target` for `stones`. Given if what the target feels for them and owes them
 * outweighs what the stones are worth to the target and how tight-fisted they are. Given, the
 * asker owes them for it. Willingness is weighed before purse size so strangers cannot probe a
 * hidden treasury.
 */
export function askFavour(w: World, T: Tuning, asker: Person, target: Person, stones: number): ActResult {
  tried(w, 'favour');
  if (!usable(w, asker, target)) return result('favour', asker, target, false, 'no one to ask');
  if (stones <= 0) return result('favour', asker, target, false, 'nothing asked');
  const cost = worth(w, T, target, stones);
  const score = movedBy(w, T, target, asker, 'favour') - div(target.personality.greed * t(T, 'act.greedPull'), 100) - cost + chance(w, T, 'favour', asker, target);
  asked(w, T, target, asker);
  const why = whyNot(w, T, target, asker, cost);
  if (score < t(T, 'act.favour.above')) {
    recall(w, T, asker, 'refused', target, -t(T, 'memory.refused'));
    return result('favour', asker, target, false, why);
  }
  if (balanceOf(w, purseOf(w, target)) < stones) {
    recall(w, T, asker, 'refused', target, -t(T, 'memory.refused'));
    return result('favour', asker, target, false, 'they could not spare that much');
  }
  const moved = transferStones(w, purseOf(w, target), purseOf(w, asker), stones, 'favour');
  recall(w, T, asker, 'helped', target, Math.max(1, Math.min(worth(w, T, asker, stones), t(T, 'act.gift.most'))));
  if (heads(w, asker, target)) record(w, 'favour', { people: [target.id, asker.id], factions: [target.faction, asker.faction], x: moved, notability: 1 });
  w.stats['act.favour'] = (w.stats['act.favour'] ?? 0) + 1;
  return result('favour', asker, target, true, 'granted: you owe them now', moved);
}

/** The plainest reason a person would say no to `asker`. */
function whyNot(w: World, T: Tuning, p: Person, asker: Person, cost: number): string {
  const r = regard(w, p, asker, T);
  if (r.resentment >= t(T, 'bond.enemy.resentment')) return 'they resent you';
  if (r.trust < 0) return 'they do not trust you';
  if (cost >= 50) return 'it is too much to ask of them';
  if (p.personality.greed >= 70) return 'they are tight-fisted';
  return 'they owe you nothing and feel little for you';
}

/**
 * `creditor` calls in what `debtor` owes them: `stones`, or, with none, aid (a fight, a vote: the
 * caller decides what it is for). Answered, the debt is paid; refused, it is broken, and the
 * creditor does not forget. A debtor of loyal temper keeps faith more readily.
 */
export function callIn(w: World, T: Tuning, creditor: Person, debtor: Person, stones = 0): ActResult {
  tried(w, 'callIn');
  if (!usable(w, creditor, debtor)) return result('callIn', creditor, debtor, false, 'no one to ask');
  const debt = owed(T, debtor, creditor.id, w.year);
  if (debt <= 0) return result('callIn', creditor, debtor, false, 'they owe you nothing');
  const cost = stones > 0 ? worth(w, T, debtor, stones) : t(T, 'act.callIn.aidCost');
  const has = stones <= 0 || balanceOf(w, purseOf(w, debtor)) >= stones;
  const score =
    movedBy(w, T, debtor, creditor, 'favour') +
    div(debt * t(T, 'act.callIn.debtPull'), 100) +
    div(debtor.personality.loyalty * t(T, 'act.callIn.faith'), 100) -
    div(debtor.personality.greed * t(T, 'act.greedPull'), 100) -
    cost +
    chance(w, T, 'callIn', creditor, debtor);
  const kept = has && score >= t(T, 'act.callIn.above');
  const moved = kept && stones > 0 ? transferStones(w, purseOf(w, debtor), purseOf(w, creditor), stones, 'debt') : 0;
  keepOrBreak(w, T, creditor, debtor, kept);
  if (kept) return result('callIn', creditor, debtor, true, 'they kept faith: the debt is paid', moved);
  return result('callIn', creditor, debtor, false, has ? 'they broke faith: the debt is gone, and so is your trust' : 'they could not pay, and broke faith');
}

/**
 * A debt called in is over either way. Kept, the one owed trusts the debtor the more; broken, they
 * do not forget it, and the chronicle tells of it.
 */
export function keepOrBreak(w: World, T: Tuning, creditor: Person, debtor: Person, kept: boolean): void {
  settle(debtor, creditor.id);
  if (kept) {
    recall(w, T, creditor, 'repaid', debtor, t(T, 'memory.repaid'));
    w.stats['act.repaid'] = (w.stats['act.repaid'] ?? 0) + 1;
    return;
  }
  recall(w, T, creditor, 'broke_faith', debtor, -t(T, 'memory.brokeFaith'));
  record(w, 'debt.broken', { people: [debtor.id, creditor.id], factions: [debtor.faction, creditor.faction], notability: heads(w, creditor, debtor) ? 2 : 1 });
  w.stats['act.broken'] = (w.stats['act.broken'] ?? 0) + 1;
}

/**
 * `from` apologises to `to` for what `to` holds against them. Taken, every grievance `to` holds
 * against them is lessened, and they think a little less of `from` for it; refused, nothing changes.
 * The proud forgive least.
 */
export function apologise(w: World, T: Tuning, from: Person, to: Person): ActResult {
  tried(w, 'apologise');
  if (!usable(w, from, to)) return result('apologise', from, to, false, 'no one to make amends to');
  if (grievance(to, from.id) <= 0) return result('apologise', from, to, false, 'they hold nothing against you');
  // To bow is worth something in itself; the proud forgive least.
  const score = movedBy(w, T, to, from, 'forgive') + t(T, 'act.forgive.bow') - div(to.personality.pride * t(T, 'act.forgive.pridePull'), 100) + chance(w, T, 'apologise', from, to);
  asked(w, T, to, from);
  if (score < t(T, 'act.forgive.above')) return result('apologise', from, to, false, to.personality.pride >= 70 ? 'they are too proud to forgive' : 'they will not forgive it yet');
  const keep = 100 - t(T, 'act.forgive.percent');
  for (const m of to.memories) if (m.person === from.id && m.weight < 0) m.weight = -div(-m.weight * keep, 100);
  recall(w, T, to, 'apologised', from, t(T, 'memory.apologised'));
  w.stats['act.apology'] = (w.stats['act.apology'] ?? 0) + 1;
  return result('apologise', from, to, true, 'forgiven, in part');
}

/**
 * The head `proposer` proposes that `ours` marry `theirs`, of another house. The other house's
 * head answers (or `theirs` themself, if they lead it or have no house): by what they feel for the
 * proposer and owe them, how they stand toward the proposer's house, and what the match is worth.
 * Never between houses at war.
 */
export function proposeMarriage(w: World, T: Tuning, proposer: Person, ours: Person, theirs: Person): ActResult {
  tried(w, 'marriage');
  if (!usable(w, proposer, theirs) || !alive(ours)) return result('marriage', proposer, theirs, false, 'no one to marry');
  if (ours.faction === theirs.faction) return result('marriage', proposer, theirs, false, 'they are of the same house');
  if (!mayWed(w, T, ours, theirs)) return result('marriage', proposer, theirs, false, 'they cannot marry each other');
  const g = theirs.faction >= 0 ? w.factions[theirs.faction] : null;
  const judge = g && g.leader >= 0 && alive(w.people[g.leader]) ? w.people[g.leader] : theirs;
  const rel = g && ours.faction >= 0 ? g.relations[ours.faction] : undefined;
  if (rel?.war) return result('marriage', proposer, judge, false, 'their house is at war with yours');
  const match = t(T, 'act.match.realm') * (ours.realm - theirs.realm) + t(T, 'act.match.roots') * (rootCount(ours) - rootCount(theirs));
  const score = (judge.id === proposer.id ? 0 : movedBy(w, T, judge, proposer, 'match')) + div((rel?.value ?? 0) * t(T, 'act.match.relation'), 100) + match + chance(w, T, 'marriage', proposer, judge);
  if (judge.id !== proposer.id) asked(w, T, judge, proposer);
  if (score < t(T, 'act.match.above')) {
    recall(w, T, proposer, 'refused', judge, -t(T, 'memory.refused'));
    return result('marriage', proposer, judge, false, (rel?.value ?? 0) < 0 ? 'their house does not think well of yours' : 'they think the match beneath them');
  }
  wedAgreed(w, T, ours, theirs, theirs.faction);
  w.stats['act.marriage'] = (w.stats['act.marriage'] ?? 0) + 1;
  return result('marriage', proposer, judge, true, 'agreed: they are married');
}

/**
 * `a` asks `b` to swear to be as kin. `b` agrees if they are warm toward `a` and trust them, and
 * are of loyal enough temper to bind themself; each may have only so many sworn kin.
 */
export function proposeSworn(w: World, T: Tuning, a: Person, b: Person): ActResult {
  tried(w, 'sworn');
  if (!usable(w, a, b)) return result('sworn', a, b, false, 'no one to swear with');
  if (a.sworn?.includes(b.id)) return result('sworn', a, b, false, 'you are sworn already');
  const most = t(T, 'sworn.max');
  if ((a.sworn?.length ?? 0) >= most || (b.sworn?.length ?? 0) >= most) return result('sworn', a, b, false, 'one of you is bound to as many as they can be');
  const r = regard(w, b, a, T);
  const willing = r.affection + chance(w, T, 'sworn', a, b) >= t(T, 'bond.friend.affection') && r.trust >= t(T, 'bond.friend.trust') && b.personality.loyalty >= t(T, 'act.sworn.loyalty');
  asked(w, T, b, a);
  if (!willing) {
    recall(w, T, a, 'refused', b, -t(T, 'memory.refused'));
    return result('sworn', a, b, false, r.trust < t(T, 'bond.friend.trust') ? 'they do not trust you enough' : r.affection < t(T, 'bond.friend.affection') ? 'they are not close enough to you' : 'they will not bind themself');
  }
  (a.sworn ??= []).push(b.id);
  (b.sworn ??= []).push(a.id);
  w.stats['sworn'] = (w.stats['sworn'] ?? 0) + 1;
  record(w, 'sworn', { people: [a.id, b.id], county: a.county, notability: 1 });
  return result('sworn', a, b, true, 'sworn: they count you as kin');
}

// ------------------------------------------------------------------ heads acting of their own accord

/**
 * `speaker` speaks against `about` to `listener` (docs/15 §3.3): words meant to plant a
 * grievance. They are true if `about` truly bears the listener ill. A lie may be seen through, the
 * likelier the sharper the listener, the worse the speaker hides, and the more the listener trusts
 * the one spoken of; seen through, it is held against the speaker. Believed, it is remembered as
 * ill heard of `about`, as much as the listener trusts the speaker; of their own leader, it adds
 * to their grievance against them. Once a year is enough: the same thing heard again adds nothing.
 */
export function speakAgainst(w: World, T: Tuning, speaker: Person, listener: Person, about: Person): ActResult & { true?: boolean; seen?: boolean } {
  tried(w, 'against');
  const done = (yes: boolean, why: string, more: { true?: boolean; seen?: boolean } = {}) => ({ ...result('against', speaker, listener, yes, why), ...more });
  if (!usable(w, speaker, listener) || !alive(about) || about.id === listener.id || about.id === speaker.id) return done(false, 'no one to speak of');
  if (listener.memories.some((m) => m.kind === 'heard_ill' && m.person === about.id && m.year === w.year)) return done(false, 'they have heard enough of it this year');
  const truth = regard(w, about, listener, T);
  const isTrue = truth.resentment >= t(T, 'against.trueResentment') || truth.affection <= -t(T, 'against.trueResentment');
  if (isTrue) w.stats['act.against.true'] = (w.stats['act.against.true'] ?? 0) + 1;
  if (!isTrue) {
    const see = clamp(
      t(T, 'against.see.base') + div((witOf(w, T, listener) - hideOf(w, T, speaker)) * t(T, 'against.see.witPull'), 100) + div(regard(w, listener, about, T).trust * t(T, 'against.see.trustPull'), 100),
      t(T, 'against.see.min'),
      t(T, 'against.see.max'),
    );
    if (roll(see, w.seed, 'AGAINST', w.year, speaker.id, listener.id, about.id)) {
      recall(w, T, listener, 'lied_to', speaker, -t(T, 'memory.liedTo'));
      w.stats['act.against.seen'] = (w.stats['act.against.seen'] ?? 0) + 1;
      return done(false, 'they saw through it, and hold it against you', { true: false, seen: true });
    }
  }
  const believe = clamp(t(T, 'against.believe.base') + div(regard(w, listener, speaker, T).trust * t(T, 'against.believe.trustPull'), 100), 0, 100);
  const weight = div(t(T, 'against.weight') * believe * (isTrue ? t(T, 'against.truePercent') : 100), 10000);
  if (weight <= 0) return done(false, 'they gave it no weight', { true: isTrue });
  recall(w, T, listener, 'heard_ill', about, -weight);
  if (listener.faction >= 0 && w.factions[listener.faction]?.leader === about.id) listener.dissent += div(weight * t(T, 'against.dissent'), 100);
  w.stats['act.against'] = (w.stats['act.against'] ?? 0) + 1;
  // Never reveal hidden third-party feelings (`isTrue`) in the spoken reply.
  return done(true, 'they listened', { true: isTrue });
}

const headOf = (w: World, f: Faction): Person | null => (f.leader >= 0 && alive(w.people[f.leader]) && w.people[f.leader].faction === f.id ? w.people[f.leader] : null);

/**
 * What `f`'s head does of their own accord this year, on the house's turn: help a house in hard
 * times, call in what is owed when their own house is in them, make amends to an aggrieved member.
 */
export function houseActs(w: World, T: Tuning, f: Faction): void {
  const head = headOf(w, f);
  if (!head) return;
  if (f.shortage) callInForStones(w, T, f, head);
  else helpInHardTimes(w, T, f, head);
  makeAmends(w, T, f, head);
}

/**
 * A house with stones to spare gives to the one house in hard times that it knows well enough to
 * hear of its plight (allied, tied by marriage, or within sight of its seat) and whose head its
 * head is most moved toward.
 */
function helpInHardTimes(w: World, T: Tuning, f: Faction, head: Person): void {
  if (f.stones < t(T, 'act.help.spareAbove')) return;
  const k = knowledgeOf(w, f.id, T);
  let best: Person | null = null;
  let bestScore = t(T, 'act.help.above') - 1;
  for (const g of w.factions) {
    if (g.id === f.id || g.ended >= 0 || !g.shortage) continue;
    const rel = f.relations[g.id];
    if (!rel || rel.war) continue;
    const other = headOf(w, g);
    if (!other) continue;
    // Must have real contact to know of their shortage (ally, in-law, or known seat/home county).
    const seatCounty = g.seat >= 0 ? g.seat : other.county;
    if (!rel.alliance && rel.marriages <= 0 && (k[seatCounty] ?? 0) < 2) continue;
    const s = movedBy(w, T, head, other, 'favour') + div((rel.value ?? 0) * t(T, 'act.help.relation'), 100) - div(head.personality.greed * t(T, 'act.greedPull'), 100);
    if (s > bestScore) {
      best = other;
      bestScore = s;
    }
  }
  if (best) gift(w, T, head, best, div(f.stones * t(T, 'act.help.percent'), 100));
}

/**
 * A house in hard times calls in what another head owes its head: stones, from the one who owes
 * the most, sized from what `f` believes they hold (never peeking at their true treasury).
 */
function callInForStones(w: World, T: Tuning, f: Faction, head: Person): void {
  let best: Person | null = null;
  let most = 0;
  for (const g of w.factions) {
    if (g.id === f.id || g.ended >= 0) continue;
    const other = headOf(w, g);
    if (!other) continue;
    const d = owed(T, other, head.id, w.year);
    if (d > most) {
      best = other;
      most = d;
    }
  }
  if (best) {
    const est = believed(w, T, f, best.faction);
    const base = est.known && est.stones > 0 ? est.stones : t(T, 'act.stonesFloor');
    callIn(w, T, head, best, Math.max(1, div(base * t(T, 'act.help.percent'), 100)));
  }
}

/**
 * A head of humble enough temper makes amends to the member who resents them most, if that
 * resentment runs high, and not again to the same one for so many years, taken or not. A proud
 * head does not.
 */
function makeAmends(w: World, T: Tuning, f: Faction, head: Person): void {
  if (head.personality.pride > t(T, 'act.amends.pride')) return;
  let worst: Person | null = null;
  let most = t(T, 'act.amends.above') - 1;
  for (const [p, g] of grudgesAgainst(w, [head]).get(head.id) ?? []) {
    if (p.faction !== f.id || !alive(p) || g <= most) continue;
    // Not again so soon, whether it was taken or not.
    if (p.memories.some((m) => (m.kind === 'apologised' || m.kind === 'asked') && m.person === head.id && w.year - m.year < t(T, 'act.amends.every'))) continue;
    worst = p;
    most = g;
  }
  if (worst) apologise(w, T, head, worst);
}
