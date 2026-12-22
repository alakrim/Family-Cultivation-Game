// The head's seat (src/sim/head.ts, docs/17 §3): the player decides what their house's head
// decides, by the same rules as any head. The council still meets; elders overruled remember it.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/world.ts';
import { members } from '../src/sim/people.ts';
import { prehistory, startingHouse } from '../src/sim/start.ts';
import { step, stateDigest } from '../src/sim/step.ts';
import { decisionXun } from '../src/sim/factions.ts';
import { councilView, headOrders, heirCandidates, nextCouncil, orderCourse, orderHeir, orderMortals } from '../src/sim/head.ts';
import { DEFAULT_SIM_TUNING } from '../src/sim/tuning.ts';
import type { World } from '../src/sim/types.ts';

const T = { ...DEFAULT_SIM_TUNING, 'start.years': 40 };

function begun(seed: string) {
  const w = createWorld(seed);
  for (const _ of prehistory(w, T));
  return { w, h: startingHouse(w, T) };
}

/** Step until the house's council is about to meet (it meets during the next step). */
function untilCouncil(w: World, h: number) {
  while (w.tick % 36 !== decisionXun(w.factions[h])) step(w, T);
}

/** A world whose council has a course the elders would not take, with someone to resent it. */
function contested() {
  for (const seed of ['Crimson Winter', 'Jade Moon', 'Silent Pine', 'Ashen Peak', 'Gilded Crane', 'Cold Dew Valley']) {
    const { w, h } = begun(seed);
    for (let tries = 0; tries < 4; tries++) {
      untilCouncil(w, h);
      const v = councilView(w, h, T);
      const pick = v?.canOrder ? v.options.findIndex((o, i) => i !== v.wouldChoose && o.resent.length > 0) : -1;
      if (v && pick >= 0) return { w, h, v, pick };
      step(w, T);
    }
  }
  throw new Error('no contested council in the sample seeds');
}

test('looking at the council changes nothing', () => {
  const a = begun('Jade Moon');
  const b = begun('Jade Moon');
  untilCouncil(a.w, a.h);
  untilCouncil(b.w, b.h);
  const before = JSON.stringify({ f: a.w.factions, d: stateDigest(a.w) });
  const v = councilView(a.w, a.h, T)!;
  assert.ok(v.options.length >= 1);
  assert.equal(JSON.stringify({ f: a.w.factions, d: stateDigest(a.w) }), before);
  for (let i = 0; i < 72; i++) {
    step(a.w, T);
    step(b.w, T);
  }
  assert.equal(stateDigest(a.w), stateDigest(b.w), 'the world runs the same whether the head looked or not');
});

test('the council meets on its own xun, and the view says when', () => {
  const { w, h } = begun('Crimson Winter');
  const at = nextCouncil(w, w.factions[h]);
  for (let i = 0; i < at.inXuns; i++) step(w, T);
  assert.equal(w.tick % 36, decisionXun(w.factions[h]));
  assert.equal(nextCouncil(w, w.factions[h]).inXuns, 0);
  const year = w.year;
  step(w, T);
  assert.equal(w.factions[h].lastDecision?.year, year, "the player's house decides like any other");
});

test('the head carries an order over the council, and the elders overruled remember it', () => {
  const { w, h, v, pick } = contested();
  const o = v.options[pick];
  const dissent = new Map(o.resent.map((id) => [id, w.people[id].dissent]));
  assert.equal(orderCourse(w, h, { kind: o.kind, target: o.target }, T), true);
  assert.equal(councilView(w, h, T)!.ordered, pick);
  step(w, T);
  const d = w.factions[h].lastDecision!;
  assert.equal(d.chosen.label, o.label, 'carried');
  assert.equal(d.ordered, true);
  for (const [id, before] of dissent) assert.ok(w.people[id].dissent > before, `${id} remembers being overruled`);
  assert.equal(headOrders(w, h, T)!.course, null, 'an order holds for one council');
});

test('left to itself, the council does what its voices sum to', () => {
  const { w, h, v } = contested();
  const expected = v.options[v.wouldChoose].label;
  step(w, T);
  const d = w.factions[h].lastDecision!;
  assert.equal(d.chosen.label, expected);
  assert.ok(!d.ordered);
});

test('a head can order only what is open to the council, and only when at hand', () => {
  const { w, h } = begun('Silent Pine');
  const f = w.factions[h];
  assert.equal(orderCourse(w, h, { kind: 'war', target: 9999 }, T), false, 'no such course');
  const leader = w.people[f.leader];
  leader.journey = { to: leader.county, back: false, next: w.tick + 100, road: [], tries: 0 } as never;
  assert.equal(orderCourse(w, h, { kind: 'consolidate', target: -1 }, T), false, 'away on the road');
  assert.equal(orderMortals(w, h, 3, T), false);
  delete (leader as { journey?: unknown }).journey;
  assert.equal(orderCourse(w, h, { kind: 'consolidate', target: -1 }, T), true);
  assert.equal(orderCourse(w, h, null, T), true);
  assert.equal(headOrders(w, h, T)!.course, null);
});

test('the head names the heir they choose, and the year keeps it', () => {
  let picked: { w: World; h: number; pool: number[] } | null = null;
  for (const seed of ['Gilded Crane', 'Crimson Winter', 'Jade Moon', 'Ashen Peak', 'Silent Pine', 'Cold Dew Valley']) {
    const { w, h } = begun(seed);
    w.factions[h].succession = 'heir';
    const pool = heirCandidates(w, h, T);
    if (pool.length >= 2) {
      picked = { w, h, pool };
      break;
    }
  }
  assert.ok(picked, 'a sample seed with at least 2 heir candidates');
  const { w, h, pool } = picked!;
  const f = w.factions[h];
  assert.ok(pool.length >= 2, 'candidates');
  // The weakest grown cultivator: not whom the head would name by their own judgement.
  const pick = pool.map((id) => w.people[id]).sort((a, b) => a.realm - b.realm || a.layer - b.layer || b.id - a.id)[0].id;
  assert.equal(orderHeir(w, h, pick, T), true);
  assert.equal(orderHeir(w, h, f.leader, T), false, 'not the head themself');
  for (let i = 0; i < 36; i++) step(w, T);
  if (w.factions[h].leader === f.leader && w.people[pick].died < 0) assert.equal(w.factions[h].heir, pick);
  assert.ok(members(w, h).length > 0);
});
