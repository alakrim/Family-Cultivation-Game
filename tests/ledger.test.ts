// The house's ledger (src/sim/ledger.ts, docs/17 §2.4): its heads in order and how each left the
// seat, its wars by foe, and the living member who kept it, with what they feel.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/world.ts';
import { prehistory, startingHouse } from '../src/sim/start.ts';
import { ledgerFacts } from '../src/sim/ledger.ts';
import { record } from '../src/sim/chronicle.ts';
import { fullName, members } from '../src/sim/people.ts';
import { DEFAULT_SIM_TUNING } from '../src/sim/tuning.ts';

const T = { ...DEFAULT_SIM_TUNING, 'start.years': 40 };

test('every way a head can leave the seat is read from the chronicle, in order', () => {
  const w = createWorld('Jade Moon');
  const f = w.factions[0];
  const [a, b, c, d, e] = members(w, f.id).slice(0, 5);
  assert.ok(e, 'a house of five at least');
  w.chronicle = [];
  const at = (year: number, kind: string, people: number[], factions = [f.id]) => {
    w.year = year;
    record(w, kind, { people, factions, notability: 2 });
  };
  at(1, 'founded', [a.id]);
  at(5, 'death.illness', [a.id]);
  at(5, 'succession', [b.id, a.id]);
  at(5, 'succession.regent', [b.id, e.id]);
  at(9, 'succession.yield', [c.id, b.id]);
  at(12, 'coup', [d.id, c.id]);
  at(15, 'challenge.won', [e.id, d.id]);
  f.leader = e.id;
  w.year = 20;
  const l = ledgerFacts(w, f.id, T)!;
  assert.deepEqual(
    l.heads.map((h) => [h.name, h.from, h.to, h.came, h.ended]),
    [
      [fullName(a), 1, 5, 'founded the house', 'died (illness)'],
      [fullName(b), 5, 9, 'held it as regent', 'gave up the seat'],
      [fullName(c), 9, 12, 'the head gave it up to them', 'overthrown'],
      [fullName(d), 12, 15, 'seized it', 'beaten in a challenge'],
      [fullName(e), 15, null, 'won it in a challenge', null],
    ],
  );
  assert.deepEqual(l.founded, { year: 1, by: fullName(a), splitFrom: null });
});

test('a ledger after a prehistory: the last head holds the house; the writer is a living member, not the head', () => {
  for (const seed of ['Jade Moon', 'Crimson Winter', 'Silent Pine']) {
    const w = createWorld(seed);
    for (const _ of prehistory(w, T));
    const h = startingHouse(w, T);
    const f = w.factions[h];
    const l = ledgerFacts(w, h, T)!;
    assert.equal(l.house, f.name);
    assert.equal(l.heads[l.heads.length - 1].name, fullName(w.people[f.leader]), seed);
    assert.equal(l.heads[l.heads.length - 1].to, null);
    for (const x of l.heads.slice(0, -1)) assert.ok(x.to !== null && x.ended, `${seed}: ${x.name} left the seat somehow`);
    for (let i = 1; i < l.heads.length; i++) assert.ok((l.heads[i].from ?? 0) >= (l.heads[i - 1].from ?? 0), `${seed}: heads in order`);
    const wr = l.writer!;
    assert.ok(wr, seed);
    const p = members(w, h).find((q) => fullName(q) === wr.name)!;
    assert.ok(p && p.died < 0 && p.id !== f.leader, `${seed}: ${wr.name} lives in the house and is not its head`);
    assert.ok(!wr.admired.includes(wr.name) && !wr.resented.includes(wr.name));
    for (const x of l.wars) assert.ok(x.times > 0 && x.first <= x.last && x.foe !== f.name);
    assert.ok(JSON.stringify(l).length < 6000, 'small enough to keep in the save and send');
  }
});
