// Moments (src/sim/moments.ts, docs/17 §4): what concerns a house, so the clock can stop for its
// head; and the session that runs until one comes (src/ui/session.ts).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/world.ts';
import { prehistory, startingHouse } from '../src/sim/start.ts';
import { step, stateDigest } from '../src/sim/step.ts';
import { decisionXun } from '../src/sim/factions.ts';
import { councilMoment, markNow, momentsSince } from '../src/sim/moments.ts';
import { record } from '../src/sim/chronicle.ts';
import { members } from '../src/sim/people.ts';
import { knowledgeOf } from '../src/sim/projection.ts';
import { GameSession } from '../src/ui/session.ts';
import { DEFAULT_SIM_TUNING } from '../src/sim/tuning.ts';

const T = { ...DEFAULT_SIM_TUNING, 'start.years': 40 };

function begun(seed: string) {
  const w = createWorld(seed);
  for (const _ of prehistory(w, T));
  return { w, h: startingHouse(w, T) };
}

test('our own events are moments; those of others are not, unless they touch us', () => {
  const { w, h } = begun('Jade Moon');
  const mark = markNow(w);
  const ours = members(w, h).find((p) => p.realm >= 1 && p.id !== w.factions[h].leader)!;
  const theirs = w.living.find((p) => p.faction !== h && p.faction >= 0 && p.realm >= 1)!;
  record(w, 'death.illness', { people: [ours.id], county: ours.county, x: 50, notability: 1 });
  record(w, 'death.illness', { people: [theirs.id], county: theirs.county, x: 50, notability: 1 });
  const other = w.factions.find((f) => f.id !== h && f.ended < 0)!;
  record(w, 'war.declared', { factions: [other.id, h], notability: 2 });
  const ms = momentsSince(w, h, mark, T);
  assert.deepEqual(ms.map((m) => m.kind), ['death', 'war']);
  assert.ok(ms.every((m) => m.pause));
  assert.equal(ms[0].people[0], ours.id);
  assert.deepEqual(momentsSince(w, h, markNow(w), T), [], 'nothing new since now');
});

test('the council is a moment on its own xun, before it meets', () => {
  const { w, h } = begun('Crimson Winter');
  let seen = 0;
  for (let i = 0; i < 36; i++) {
    const c = councilMoment(w, h, T);
    if (c) {
      seen++;
      assert.equal(w.tick % 36, decisionXun(w.factions[h]));
    }
    step(w, T);
  }
  assert.equal(seen, 1, 'once a year');
});

test('a strong stranger is news only near land the house knows', () => {
  const { w, h } = begun('Silent Pine');
  const mark = markNow(w);
  for (let i = 0; i < 36 * 10; i++) step(w, T);
  const k = knowledgeOf(w, h, T);
  for (const m of momentsSince(w, h, mark, T).filter((x) => x.kind === 'expert')) assert.ok(m.county !== null && k[m.county] >= 1, `${m.text} is near land they know`);
});

test('the session stops before the council, goes on once the head has answered, and changes nothing else', async () => {
  const a = new GameSession(T);
  const b = new GameSession(T);
  await a.beginWorld('Gilded Crane');
  await b.beginWorld('Gilded Crane');
  let ticks = 0;
  let councils = 0;
  while (ticks < 72) {
    const r = a.run(72 - ticks, (m) => m.kind === 'council');
    ticks += r.ticks;
    if (r.stopped) {
      councils++;
      assert.equal(r.stopped.kind, 'council');
      assert.ok(a.council(), 'the head sees the council');
      a.councilAnswered();
    }
  }
  assert.equal(councils, 2, 'two years, two councils');
  b.stepMany(72);
  assert.equal(a.snapshot()!.tick, b.snapshot()!.tick);
  assert.equal(JSON.stringify(a.snapshot()!.ownHouse), JSON.stringify(b.snapshot()!.ownHouse), 'stopping and looking changes nothing');
});

test('advance until a moment stops at one, or runs out', async () => {
  const s = new GameSession(T);
  await s.beginWorld('Cold Dew Valley');
  const r = s.advanceUntil('moment', 36 * 2);
  assert.ok(r.matched, r.reason);
  assert.ok(r.moment);
  assert.equal(r.reason, r.moment!.text);
});

test('stateDigest is untouched by reading moments', () => {
  const { w, h } = begun('Ashen Peak');
  const mark = markNow(w);
  for (let i = 0; i < 36; i++) step(w, T);
  const d = stateDigest(w);
  momentsSince(w, h, mark, T);
  councilMoment(w, h, T);
  assert.equal(stateDigest(w), d);
});
