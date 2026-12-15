// The start of a game (src/sim/start.ts, docs/16): the world runs a while, the seed decides the
// player's family, and the family's story is told from its own record. Reading changes nothing.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/world.ts';
import { members } from '../src/sim/people.ts';
import { fullName } from '../src/sim/people.ts';
import { houseStory, prehistory, startingHouse, startYears } from '../src/sim/start.ts';
import { saveWorld } from '../src/engine/save.ts';
import { DEFAULT_SIM_TUNING, t } from '../src/sim/tuning.ts';

const T = { ...DEFAULT_SIM_TUNING, 'start.years': 30 };

function begun(seed: string) {
  const w = createWorld(seed);
  const years: number[] = [];
  for (const y of prehistory(w, T)) years.push(y);
  return { w, years };
}

test('the world runs its years before the player arrives, one at a time', () => {
  const { w, years } = begun('Jade Moon');
  assert.equal(startYears(T), 30);
  assert.equal(w.year, 30);
  assert.deepEqual(years, Array.from({ length: 30 }, (_, i) => i + 1));
});

test('the seed decides the house: the same seed gives the same house', () => {
  const a = begun('Crimson Winter').w;
  const b = begun('Crimson Winter').w;
  assert.equal(startingHouse(a, T), startingHouse(b, T));
});

test('the house is a living family big enough to play, when there is one', () => {
  for (const seed of ['Crimson Winter', 'Jade Moon', 'Silent Pine']) {
    const { w } = begun(seed);
    const h = startingHouse(w, T);
    const f = w.factions[h];
    assert.ok(f.ended < 0, 'alive');
    const families = w.factions.filter((g) => g.ended < 0 && g.kind === 'family' && members(w, g.id).length >= t(T, 'start.minMembers'));
    if (families.length) {
      assert.equal(f.kind, 'family');
      assert.ok(members(w, h).length >= t(T, 'start.minMembers'));
    }
  }
});

test('the story names the house, its head and the year, and reading it changes nothing', () => {
  const { w } = begun('Crimson Winter');
  const h = startingHouse(w, T);
  const before = saveWorld(w);
  const s = houseStory(w, h, T)!;
  assert.equal(saveWorld(w), before);
  assert.equal(s.house, h);
  assert.equal(s.year, w.year);
  assert.ok(s.lines.length >= 3);
  assert.ok(s.lines[0].includes(w.factions[h].name));
  assert.ok(s.lines[0].includes(String(w.year)));
  const f = w.factions[h];
  if (f.leader >= 0) assert.ok(s.lines.some((l) => l.includes(fullName(w.people[f.leader]))));
  for (const l of s.lines) assert.ok(!/\{\w+\}/.test(l), `no unfilled words: ${l}`);
  assert.equal(houseStory(w, 9999, T), null);
});
