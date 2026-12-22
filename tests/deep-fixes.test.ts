// Regression tests for the deep analysis fixes:
// 1. Fog-of-war leaks & act exploits (views.ts, acts.ts, head.ts, minds.ts, schemes.ts)
// 2. UI lane boundary & head orders (orderNoSchemes, storedTreasures, GameSession.followHouse)
// 3. Council view purity (quietly() preserving f.intel), stateDigest coverage, witness tuning
// 4. Unified gift action lifecycle & seize scheme alignment with factions.ts plots()
// 5. Native browser compatibility (no node:* imports in voice/content.ts, guarded tools/ascent.mjs, no build shims)

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWorld } from '../src/sim/world.ts';
import { DEFAULT_SIM_TUNING, t, type Tuning } from '../src/sim/tuning.ts';
import { age, members } from '../src/sim/people.ts';
import { askFavour, gift, houseActs, purseOf, speakAgainst } from '../src/sim/acts.ts';
import { owe } from '../src/sim/debts.ts';
import { actsView, councilView, headOrders, orderNoSchemes } from '../src/sim/head.ts';
import { personView } from '../src/sim/views.ts';
import { schemesOf, schemesYear } from '../src/sim/schemes.ts';
import { stateDigest } from '../src/sim/step.ts';
import { balanceOf, burnStones, checkStoneConservation, ensureAccounting, mintStones } from '../src/sim/actions/index.ts';
import { factionKnownPeople } from '../src/sim/news/index.ts';
import { VOICE_CONTENT } from '../src/voice/content.ts';
import { GameSession } from '../src/ui/session.ts';
import type { NewsState } from '../src/sim/news/types.ts';

const T: Tuning = { ...DEFAULT_SIM_TUNING, 'act.chance': 0 };

function twoHeads(seed = 'Jade Moon') {
  const w = createWorld(seed);
  ensureAccounting(w);
  const [f, g] = w.factions.filter((x) => x.leader >= 0 && members(w, x.id).length >= 3);
  const a = w.people[f.leader];
  const b = w.people[g.leader];
  for (const p of [a, b]) {
    p.memories = [];
    delete p.bonds;
    delete p.debts;
    delete p.reads;
    p.personality = { ambition: 50, pride: 50, prudence: 50, ruthlessness: 50, loyalty: 50, greed: 50, guile: 50, zeal: 50 };
  }
  mintStones(w, { kind: 'faction', id: f.id }, 1000 - f.stones, 'test');
  mintStones(w, { kind: 'faction', id: g.id }, 1000 - g.stones, 'test');
  return { w, f, g, a, b };
}

test('mindRead does not glance unseen distant rumoured strangers, but reads those met in the same county', () => {
  const { w, f, g, a, b } = twoHeads('Crimson Winter');
  const ourCounties = new Set(members(w, f.id).map((p) => p.county));
  // Place b in a county where none of f's members sit, and register a distant rumour of b.
  const farCounty = w.counties.find((c) => !ourCounties.has(c.id))!.id;
  b.county = farCounty;
  for (const q of members(w, f.id)) {
    delete q.reads;
    delete q.bonds;
    q.memories = [];
  }
  const ns = (w.news ??= { nextId: 1, byFaction: {}, marks: {} } as NewsState) as NewsState;
  (ns.byFaction[f.id] ??= []).push({
    id: ns.nextId++,
    eventId: 0,
    kind: 'breakthrough',
    year: w.year,
    heardYear: w.year,
    county: farCounty,
    subjectPerson: b.id,
    subjectFaction: g.id,
    text: 'rumour of a distant cultivator',
    certainty: 40,
    source: 'rumour',
    notability: 2,
    hops: 2,
    seenRealm: b.realm,
  });
  assert.ok(factionKnownPeople(w, f.id).has(b.id), 'stranger is known by rumour');
  const distant = personView(w, f.id, b.id, T)!;
  assert.ok(distant, 'rumoured person has a view');
  assert.equal(distant.read, null, 'must not fabricate a one-look mind reading for an unseen distant stranger');

  // Move b into the same county as our head (awake, not travelling/secluded): now one look works.
  b.county = a.county;
  delete b.journey;
  delete a.journey;
  const near = personView(w, f.id, b.id, T)!;
  assert.ok(near.read, 'person seen in the same county can be read at a glance');
  assert.equal(near.read!.sure, 'one look');
});

test('gift enforces once-per-year limit, logs a gift action, and conserves spirit stones', () => {
  const { w, f, g, a, b } = twoHeads();
  const actionsBefore = (w.actions?.recent ?? []).length;
  const first = gift(w, T, a, b, 200);
  assert.equal(first.yes, true, first.why);
  assert.equal(checkStoneConservation(w).balanced, true);
  const giftAct = (w.actions?.recent ?? []).slice(actionsBefore).find((act) => act.kind === 'gift');
  assert.ok(giftAct, 'gift routes through the universal action lifecycle');
  assert.equal(giftAct!.phase, 'completed');
  assert.equal(giftAct!.actorKind, 'faction');
  assert.equal(giftAct!.actorId, f.id);
  assert.equal(giftAct!.targetKind, 'faction');
  assert.equal(giftAct!.targetId, g.id);

  // Repeating a gift to the same person in the same year is refused without moving stones.
  const bBefore = balanceOf(w, purseOf(w, b));
  const second = gift(w, T, a, b, 200);
  assert.equal(second.yes, false);
  assert.equal(second.why, 'they have already received a gift from you this year');
  assert.equal(balanceOf(w, purseOf(w, b)), bBefore);
  assert.equal(checkStoneConservation(w).balanced, true);

  // Next year allows gifting again.
  w.year += 1;
  const nextYear = gift(w, T, a, b, 100);
  assert.equal(nextYear.yes, true, nextYear.why);
  assert.equal(checkStoneConservation(w).balanced, true);
});

test('askFavour checks willingness before treasury so strangers cannot probe hidden stone balances', () => {
  const { w, a, b } = twoHeads();
  // Drain b's purse to 5 stones (short of asking for 10, while 10 stays within act.favour.maxShare of floor).
  const bPurse = purseOf(w, b);
  burnStones(w, bPurse, balanceOf(w, bPurse) - 5, 'drain');
  assert.equal(balanceOf(w, bPurse), 5);

  // Stranger refused on willingness, never leaking that treasury is short.
  const stranger = askFavour(w, T, a, b, 10);
  assert.equal(stranger.yes, false);
  assert.notEqual(stranger.why, 'they could not spare that much');

  // Once b owes a enough to be willing for a modest favour, a short treasury reports they could not spare it.
  owe(T, b, { to: a.id, why: 'helped', weight: 90, since: w.year });
  const willing = askFavour(w, T, a, b, 10);
  assert.equal(willing.yes, false);
  assert.equal(willing.why, 'they could not spare that much');
});

test('speakAgainst never leaks hidden third-party feelings in its reply text', () => {
  const { w, f, a, b } = twoHeads('Silent Pine');
  const member = members(w, f.id).find((p) => p.id !== a.id && age(w, p) >= 20)!;
  member.memories = [];
  member.personality = { ambition: 50, pride: 50, prudence: 50, ruthlessness: 50, loyalty: 50, greed: 50, guile: 50, zeal: 50 };

  // False claim (b holds no grievance against a)
  const rFalse = speakAgainst(w, T, member, a, b);
  assert.equal(rFalse.yes, true, rFalse.why);
  assert.equal(rFalse.true, false);
  assert.equal(rFalse.why, 'they listened');

  // True claim (b holds a real grievance against a)
  w.year += 1;
  b.memories.push({ year: w.year, kind: 'overruled', person: a.id, faction: f.id, weight: -40 });
  const rTrue = speakAgainst(w, T, member, a, b);
  assert.equal(rTrue.yes, true, rTrue.why);
  assert.equal(rTrue.true, true);
  assert.equal(rTrue.why, 'they listened', 'must not reveal hidden third-party grievance in player-facing text');
});

test('actsView does not leak unknown rival faction leaders in Speak against targets', () => {
  const { w, f, g, a, b } = twoHeads('Ashen Peak');
  const member = members(w, f.id).find((p) => p.id !== a.id)!;
  for (const q of members(w, f.id)) {
    q.memories = [];
    delete q.reads;
    delete q.bonds;
  }
  w.news = { nextId: 1, byFaction: {}, marks: {} } as NewsState;
  f.relations[g.id] = { value: -10, war: false, warSince: -1, truceUntil: -1, alliance: false, marriages: 0 };
  assert.ok(!factionKnownPeople(w, f.id).has(b.id), 'rival head is unknown');
  const v = actsView(w, f.id, member.id, T)!;
  assert.ok(!v.about.some((c) => c.id === b.id), 'unknown rival leader must not appear in about list');
});

test('houseActs requires contact before sending shortage aid and sizes debt calls from believed stones', () => {
  const { w, f, g, a, b } = twoHeads('Jade Moon');
  // 1. Unknown distant shortage: no relation/contact -> no aid sent.
  f.shortage = false;
  g.shortage = true;
  f.relations = {};
  mintStones(w, { kind: 'faction', id: f.id }, 2000, 'surplus');
  a.personality.greed = 0;
  a.personality.loyalty = 100;
  const gBefore = g.stones;
  houseActs(w, T, f);
  assert.equal(g.stones, gBefore, 'does not omnisciently aid an unrelated faction in shortage');

  // 2. Call-in sizing uses believed stones, not debtor true treasury.
  const { w: w2, f: f2, g: g2, a: a2, b: b2 } = twoHeads('Crimson Winter');
  f2.shortage = true;
  b2.personality.loyalty = 100;
  b2.personality.greed = 0;
  owe(T, b2, { to: a2.id, why: 'helped', weight: 80, since: w2.year });
  mintStones(w2, { kind: 'faction', id: g2.id }, 9000, 'huge-hidden-hoard'); // true balance = 10000
  f2.intel = { [g2.id]: { known: true, power: 100, stones: 200, year: w2.year, confidence: 70, source: 'direct' } };
  const f2Before = f2.stones;
  houseActs(w2, T, f2);
  const expectedCall = Math.max(1, Math.floor((200 * t(T, 'act.help.percent')) / 100));
  assert.equal(f2.stones - f2Before, expectedCall, 'demands percent of believed stones (200), not true treasury (10000)');
});

test('seize scheme only starts when the member meets factions.ts coup eligibility', () => {
  const w = createWorld('Jade Moon');
  const fam = w.factions.find((f) => f.ended < 0 && f.kind === 'family' && f.leader >= 0 && members(w, f.id).length >= 3)!;
  const head = w.people[fam.leader];
  const candidate = members(w, fam.id).find((p) => p.id !== head.id && age(w, p) >= 20)!;
  const eager: Tuning = { ...T, 'scheme.start': 100 };

  // Set up an ambitious, ruthless, sharp schemer who wants standing and dislikes the head.
  candidate.born = w.year - 35;
  candidate.tier = 1;
  candidate.witBorn = 90;
  candidate.personality = { ambition: 100, pride: 80, prudence: 50, ruthlessness: 100, loyalty: 0, greed: 50, guile: 100, zeal: 50 };
  head.personality = { ambition: 0, pride: 0, prudence: 100, ruthlessness: 0, loyalty: 100, greed: 0, guile: 0, zeal: 100 };
  candidate.wants = [{ kind: 'standing', weight: 90 }];
  candidate.memories = [{ year: w.year, kind: 'overruled', person: head.id, faction: fam.id, weight: -80 }];
  candidate.bonds = [{ id: head.id, warmth: -60, trust: 0, since: 0, seen: w.year }];
  candidate.spouse = -1;
  candidate.father = -1;
  candidate.mother = -1;
  candidate.children = [];
  if (head.spouse === candidate.id) head.spouse = -1;
  head.children = head.children.filter((id) => id !== candidate.id);

  // Case A: Below schism.minRealm -> cannot plot a coup, so must not start seize scheme.
  candidate.bornInto = fam.id;
  candidate.raisedIn = fam.id;
  candidate.realm = Math.max(0, t(T, 'schism.minRealm') - 1);
  schemesYear(w, eager, [candidate]);
  assert.equal(schemesOf(w, candidate).filter((s) => s.kind === 'seize').length, 0, 'too weak for coup');

  // Case B: Non-blood outsider in a family (bornInto != fam.id) -> legitimacy < 2 -> must not start seize scheme.
  w.year += 1; // clear isBlood year memo
  candidate.realm = t(T, 'schism.minRealm') + 1;
  candidate.bornInto = -1;
  candidate.raisedIn = -1;
  schemesYear(w, eager, [candidate]);
  assert.equal(schemesOf(w, candidate).filter((s) => s.kind === 'seize').length, 0, 'non-blood family member cannot coup');

  // Case C: Bloodline family member raised under its roof meeting realm, ambition, ruthlessness, and not devoted -> starts seize scheme.
  w.year += 1; // clear isBlood year memo
  candidate.bornInto = fam.id;
  candidate.raisedIn = fam.id;
  schemesYear(w, eager, [candidate]);
  assert.equal(schemesOf(w, candidate).filter((s) => s.kind === 'seize').length, 1, 'eligible bloodline elder starts seize scheme');
});

test('orderNoSchemes, headOrders.storedTreasures, and GameSession.followHouse maintain lane boundaries cleanly', async () => {
  const { loadWorld } = await import('../src/engine/save.ts');
  const w = createWorld('Crimson Winter');
  const [f, g] = w.factions.filter((x) => x.ended < 0 && x.leader >= 0);
  assert.equal(orderNoSchemes(w, f.id, true), true);
  assert.equal(f.policy?.noSchemes, true);
  assert.equal(orderNoSchemes(w, f.id, false), true);
  assert.equal(f.policy, undefined, 'cleans up empty policy object');

  w.treasures = [{ id: 99, element: 'fire', county: f.seat, holder: -1, keeper: f.id, used: false }];
  const orders = headOrders(w, f.id, T)!;
  assert.deepEqual(orders.storedTreasures, ['fire']);

  // Switching followed house via GameSession cleanly updates noSchemes without direct world.factions access.
  const session = new GameSession(T);
  const snap1 = session.newWorld('Crimson Winter', f.id);
  const snap2 = session.followHouse(g.id)!;
  assert.equal(snap1.houseId, f.id);
  assert.equal(snap2.houseId, g.id);
  const saved = loadWorld(JSON.parse(session.exportSave()).simSave);
  assert.equal(saved.factions[f.id].policy?.noSchemes, undefined, 'old house resumes autonomous schemes');
  assert.equal(saved.factions[g.id].policy?.noSchemes, true, 'new house sets noSchemes');
});

test('councilView is strictly pure and does not mutate f.intel', () => {
  const { w, f, g, b } = twoHeads('Jade Moon');
  f.intel = { [g.id]: { known: true, power: 50, stones: 100, year: w.year, confidence: 50, source: 'direct', best: 1, bestPerson: b.id, bestSure: 50, bestYear: w.year } };
  b.realm = 4;
  const ns = (w.news ??= { nextId: 1, byFaction: {}, marks: {} } as NewsState) as NewsState;
  (ns.byFaction[f.id] ??= []).push({
    id: ns.nextId++,
    eventId: 0,
    kind: 'breakthrough',
    year: w.year,
    heardYear: w.year,
    county: b.county,
    subjectPerson: b.id,
    subjectFaction: g.id,
    text: 'heard of a realm 4 expert',
    certainty: 80,
    source: 'witness',
    notability: 3,
    hops: 0,
    seenRealm: 4,
  });
  const beforeIntel = JSON.stringify(f.intel);
  const beforeDigest = stateDigest(w);
  councilView(w, f.id, T);
  assert.equal(JSON.stringify(f.intel), beforeIntel, 'f.intel must not be mutated by councilView');
  assert.equal(stateDigest(w), beforeDigest);
});

test('stateDigest covers bonds, debts, reads, schemes, and policy', () => {
  const { w, f, a, b } = twoHeads('Silent Pine');
  const d0 = stateDigest(w);
  a.bonds = [{ id: b.id, warmth: 20, trust: 10, since: w.year, seen: w.year }];
  const d1 = stateDigest(w);
  assert.notEqual(d1, d0, 'bonds change digest');

  owe(T, a, { to: b.id, why: 'gift', weight: 30, since: w.year });
  const d2 = stateDigest(w);
  assert.notEqual(d2, d1, 'debts change digest');

  orderNoSchemes(w, f.id, true);
  const d3 = stateDigest(w);
  assert.notEqual(d3, d2, 'policy changes digest');

  (w.schemes ??= []).push({ id: 1, by: a.id, kind: 'undermine', target: b.id, seat: -1, since: w.year, steps: 0, clues: 0, next: w.year + 1, until: w.year + 5 });
  const d4 = stateDigest(w);
  assert.notEqual(d4, d3, 'schemes change digest');
});

test('browser builds work natively without node:* imports or regex shims', () => {
  const voiceSrc = readFileSync(new URL('../src/voice/content.ts', import.meta.url), 'utf8');
  assert.ok(!/from\s+['"]node:/.test(voiceSrc), 'voice/content.ts has no node:* imports');
  assert.ok(VOICE_CONTENT.openings && VOICE_CONTENT.styleGuide, 'VOICE_CONTENT loads templates natively');

  const ascentSrc = readFileSync(new URL('../tools/ascent.mjs', import.meta.url), 'utf8');
  assert.ok(ascentSrc.includes("typeof process !== 'undefined'"), 'tools/ascent.mjs guards process.argv');

  const uiBuild = readFileSync(new URL('../src/ui/build.mjs', import.meta.url), 'utf8');
  assert.ok(!uiBuild.includes('adaptBrowserShim'), 'ui/build.mjs no longer patches voice/content.ts');
  assert.ok(!uiBuild.includes('guardBrowserProcessCheck'), 'ui/build.mjs no longer patches tools/*.mjs');

  const engineBuild = readFileSync(new URL('../tools/engine/build.mjs', import.meta.url), 'utf8');
  assert.ok(!engineBuild.includes('guardBrowserProcessCheck'), 'engine/build.mjs no longer patches tools/*.mjs');
});
