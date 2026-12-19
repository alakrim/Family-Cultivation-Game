// Acts between people (src/sim/acts.ts, docs/14 §3.3 and §3.5, B4 and B5): each act's answer
// follows from what the one asked feels, owes, is by temper and has; each leaves its trace.
// The year's chance in an answer is set to nothing here, so the answers are exact.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/world.ts';
import { DEFAULT_SIM_TUNING, type Tuning } from '../src/sim/tuning.ts';
import { members } from '../src/sim/people.ts';
import { apologise, askFavour, callIn, gift, proposeMarriage, proposeSworn, purseOf } from '../src/sim/acts.ts';
import { debtsOf, owe, owed, settle } from '../src/sim/debts.ts';
import { regard } from '../src/sim/bonds.ts';
import { grievance } from '../src/sim/grudges.ts';
import { mayWed, relation } from '../src/sim/life.ts';
import { answersCall } from '../src/sim/conflict.ts';
import { balanceOf, checkStoneConservation, ensureAccounting, mintStones } from '../src/sim/actions/index.ts';
import type { Person, World } from '../src/sim/types.ts';

const T: Tuning = { ...DEFAULT_SIM_TUNING, 'act.chance': 0 };

/** Two houses' heads with nothing between them yet, and stones in both treasuries. */
function twoHeads() {
  const w = createWorld('Jade Moon');
  ensureAccounting(w);
  const [f, g] = w.factions.filter((x) => x.leader >= 0);
  const a = w.people[f.leader];
  const b = w.people[g.leader];
  for (const p of [a, b]) {
    p.memories = [];
    delete p.bonds;
    delete p.debts;
    p.personality = { ambition: 50, pride: 50, prudence: 50, ruthlessness: 50, loyalty: 50, greed: 50, guile: 50, zeal: 50 };
  }
  mintStones(w, { kind: 'faction', id: f.id }, 1000 - f.stones, 'test');
  mintStones(w, { kind: 'faction', id: g.id }, 1000 - g.stones, 'test');
  return { w, f, g, a, b };
}

const wrong = (w: World, p: Person, by: Person, weight: number) => p.memories.push({ year: w.year, kind: 'overruled', person: by.id, faction: by.faction, weight: -weight });

test('a gift moves stones, is remembered, and leaves a debt; one too proud to take it from someone resented refuses', () => {
  const { w, a, b } = twoHeads();
  const before = balanceOf(w, purseOf(w, b));
  const r = gift(w, T, a, b, 300);
  assert.equal(r.yes, true, r.why);
  assert.equal(balanceOf(w, purseOf(w, b)), before + 300);
  assert.ok(b.memories.some((m) => m.kind === 'gift' && m.person === a.id));
  assert.ok(owed(T, b, a.id, w.year) > 0, 'they owe the giver now');
  assert.ok(regard(w, b, a, T).gratitude > 0);
  assert.equal(checkStoneConservation(w).balanced, true, 'no stone made or lost');
  // The proud, wronged by the giver, take nothing from them.
  const { w: w2, a: a2, b: b2 } = twoHeads();
  b2.personality.pride = 100;
  wrong(w2, b2, a2, 80);
  const kept = balanceOf(w2, purseOf(w2, b2));
  const no = gift(w2, T, a2, b2, 300);
  assert.equal(no.yes, false);
  assert.equal(balanceOf(w2, purseOf(w2, b2)), kept);
  assert.ok(a2.memories.some((m) => m.kind === 'refused' && m.person === b2.id), 'the giver remembers being refused');
});

test('a favour: a stranger asked for much refuses; one who owes the asker grants it, and the asker owes them in turn', () => {
  const { w, a, b } = twoHeads();
  const no = askFavour(w, T, a, b, 400);
  assert.equal(no.yes, false, no.why);
  assert.ok(b.memories.some((m) => m.kind === 'asked' && m.person === a.id), 'being asked is remembered');
  assert.ok(a.memories.some((m) => m.kind === 'refused'));
  const { w: w2, a: a2, b: b2 } = twoHeads();
  owe(T, b2, { to: a2.id, why: 'helped', weight: 80, since: w2.year });
  const yes = askFavour(w2, T, a2, b2, 400);
  assert.equal(yes.yes, true, yes.why);
  assert.equal(yes.stones, 400);
  assert.ok(owed(T, a2, b2.id, w2.year) > 0, 'the asker owes them now');
});

test('a debt called in: kept by the loyal, and paid; broken by the greedy and faithless, and remembered and told', () => {
  const { w, a, b } = twoHeads();
  assert.equal(callIn(w, T, a, b, 100).why, 'they owe you nothing');
  owe(T, b, { to: a.id, why: 'helped', weight: 40, since: w.year });
  b.personality.loyalty = 90;
  b.personality.greed = 10;
  const trustBefore = regard(w, a, b, T).trust;
  const kept = callIn(w, T, a, b, 100);
  assert.equal(kept.yes, true, kept.why);
  assert.equal(owed(T, b, a.id, w.year), 0, 'paid');
  assert.ok(regard(w, a, b, T).trust > trustBefore);
  const { w: w2, a: a2, b: b2 } = twoHeads();
  owe(T, b2, { to: a2.id, why: 'helped', weight: 10, since: w2.year });
  b2.personality.loyalty = 0;
  b2.personality.greed = 100;
  const events = w2.chronicle.length;
  const broken = callIn(w2, T, a2, b2, 900);
  assert.equal(broken.yes, false, broken.why);
  assert.equal(owed(T, b2, a2.id, w2.year), 0, 'a broken debt is gone too');
  assert.ok(a2.memories.some((m) => m.kind === 'broke_faith' && m.person === b2.id));
  assert.ok(regard(w2, a2, b2, T).trust < 0);
  assert.equal(w2.chronicle[events].kind, 'debt.broken');
});

test('an apology: the humble forgive in part; the proud, deeply wronged, do not', () => {
  const { w, a, b } = twoHeads();
  assert.equal(apologise(w, T, a, b).why, 'they hold nothing against you');
  wrong(w, b, a, 40);
  b.personality.pride = 0;
  const r = apologise(w, T, a, b);
  assert.equal(r.yes, true, r.why);
  assert.equal(grievance(b, a.id), 20 + Math.floor(T['memory.asked'] / 2), 'half of it lifted, being asked included');
  const { w: w2, a: a2, b: b2 } = twoHeads();
  wrong(w2, b2, a2, 90);
  b2.personality.pride = 100;
  const no = apologise(w2, T, a2, b2);
  assert.equal(no.yes, false);
  assert.equal(grievance(b2, a2.id), 90 + T['memory.asked']);
});

test('a marriage proposed between two houses at peace is agreed by a warm head; never between houses at war', () => {
  const { w, f, g, a, b } = twoHeads();
  const pair = (() => {
    for (const x of members(w, f.id)) for (const y of members(w, g.id)) if (x.id !== a.id && y.id !== b.id && mayWed(w, T, x, y)) return [x, y];
    return null;
  })();
  assert.ok(pair, 'two who may marry');
  const [ours, theirs] = pair!;
  relation(w, g.id, f.id).war = true;
  const no = proposeMarriage(w, T, a, ours, theirs);
  assert.equal(no.yes, false);
  assert.equal(no.why, 'their house is at war with yours');
  relation(w, g.id, f.id).war = false;
  owe(T, b, { to: a.id, why: 'gift', weight: 60, since: w.year });
  const marriages = relation(w, f.id, g.id).marriages;
  const yes = proposeMarriage(w, T, a, ours, theirs);
  assert.equal(yes.yes, true, yes.why);
  assert.equal(ours.spouse, theirs.id);
  assert.equal(relation(w, f.id, g.id).marriages, marriages + 1);
  assert.equal(w.chronicle[w.chronicle.length - 1].kind, 'marriage');
});

test('sworn kin: a warm, trusting friend of loyal temper agrees; a stranger does not', () => {
  const { w, a, b } = twoHeads();
  const stranger = proposeSworn(w, T, a, b);
  assert.equal(stranger.yes, false);
  b.bonds = [{ id: a.id, warmth: 60, trust: 60, since: w.year - 20, seen: w.year }];
  b.personality.loyalty = 80;
  const r = proposeSworn(w, T, a, b);
  assert.equal(r.yes, true, r.why);
  assert.ok(a.sworn?.includes(b.id) && b.sworn?.includes(a.id));
  assert.equal(proposeSworn(w, T, a, b).why, 'you are sworn already');
});

test('debts fade with the years, keep only the largest, and end when settled', () => {
  const { w, a } = twoHeads();
  owe(T, a, { to: 1, why: 'helped', weight: 30, since: 10 });
  assert.equal(owed(T, a, 1, 10), 30);
  assert.equal(owed(T, a, 1, 20), 30 - 10 * T['debt.fadePerYear']);
  assert.equal(owed(T, a, 1, 10 + 30 / T['debt.fadePerYear']), 0, 'faded away');
  owe(T, a, { to: 1, why: 'gift', weight: 20, since: 15 });
  assert.equal(owed(T, a, 1, 15), 30 - 5 * T['debt.fadePerYear'] + 20, 'a new debt to the same one adds to what is left');
  for (let i = 0; i < T['debt.max'] + 3; i++) owe(T, a, { to: 100 + i, why: 'helped', weight: 5 + i, since: 15 });
  assert.equal(debtsOf(T, a, 15).length, T['debt.max']);
  assert.ok(debtsOf(T, a, 15).some((d) => d.to === 1), 'the largest are kept');
  settle(a, 1);
  assert.equal(owed(T, a, 1, 15), 0);
  void w;
});

test('an ally whose head owes the caller\'s head comes to a fight it would not otherwise; the debt is paid', () => {
  const { w, f, g, a, b } = twoHeads();
  const third = w.factions.find((x) => x.id !== f.id && x.id !== g.id && x.leader >= 0)!;
  relation(w, g.id, f.id).alliance = true;
  relation(w, f.id, g.id).alliance = true;
  relation(w, g.id, f.id).value = T['combat.allyMinRelation'] - 30;
  g.shortage = false;
  b.personality.loyalty = 50;
  assert.equal(answersCall(w, T, g, f, third.id), false, 'lukewarm, and owing nothing');
  owe(T, b, { to: a.id, why: 'helped', weight: 60, since: w.year });
  assert.equal(answersCall(w, T, g, f, third.id), true, 'the debt brings them');
  assert.equal(owed(T, b, a.id, w.year), 0, 'and is paid');
  assert.ok(a.memories.some((m) => m.kind === 'repaid' && m.person === b.id));
});

test('anyone can act: not only heads, and the same rules answer them', () => {
  const { w, f, g } = twoHeads();
  const x = members(w, f.id).find((p) => p.id !== f.leader)!;
  const y = members(w, g.id).find((p) => p.id !== g.leader)!;
  mintStones(w, purseOf(w, x), 100, 'test');
  assert.deepEqual(purseOf(w, x), { kind: 'person', id: x.id }, 'one who does not lead spends their own purse');
  const r = gift(w, T, x, y, 50);
  assert.equal(r.yes, true, r.why);
  assert.equal(balanceOf(w, purseOf(w, y)), 50);
});

test('the head acts through the same rules: what is open, and what a gift or a marriage does', async () => {
  const { actsView, headAct } = await import('../src/sim/head.ts');
  const { w, f, g, a, b } = twoHeads();
  const v = actsView(w, f.id, b.id, T)!;
  assert.ok(v.open.includes('gift') && v.open.includes('favour') && v.open.includes('apologise'));
  assert.ok(!v.open.includes('callIn'), 'nothing to call in: they owe the head nothing');
  assert.equal(actsView(w, f.id, a.id, T), null, 'the head does not act toward themself');
  assert.equal(headAct(w, f.id, 'callIn', b.id, { stones: 10 }, T), null);
  const r = headAct(w, f.id, 'gift', b.id, { stones: 200 }, T)!;
  assert.equal(r.yes, true, r.text);
  assert.match(r.text, /^A gift to /);
  assert.equal(r.stones, 200);
  assert.ok(actsView(w, f.id, b.id, T)!.theyOwe > 0, 'the head knows whom they helped');
  const theirs = members(w, g.id).find((y) => y.id !== b.id && actsView(w, f.id, y.id, T)?.open.includes('marriage'));
  if (theirs) {
    const m = actsView(w, f.id, theirs.id, T)!.matches[0];
    assert.equal(headAct(w, f.id, 'marriage', theirs.id, { ours: b.id }, T), null, 'only one of our own may be offered');
    const out = headAct(w, f.id, 'marriage', theirs.id, { ours: m.id }, T)!;
    assert.match(out.text, /^A marriage proposed to /);
  }
});
