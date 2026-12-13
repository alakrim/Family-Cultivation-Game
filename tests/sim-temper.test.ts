// Experience shapes temperament (owner's answer, docs/06 §3.1): the traits drawn at
// birth are a predisposition, and what happens to a person moves them.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/world.ts';
import { runYears } from '../src/sim/step.ts';
import { learn, temperYear, undergo } from '../src/sim/temper.ts';
import { remember } from '../src/sim/life.ts';
import { alive } from '../src/sim/people.ts';
import { TRAITS, type Person } from '../src/sim/types.ts';
import { DEFAULT_SIM_TUNING as T } from '../src/sim/tuning.ts';

function setup() {
  const w = createWorld('Temper Test');
  runYears(w, 5);
  const p = w.living.find((q) => alive(q) && w.year - q.born >= 30 && w.year - q.born < 100)!;
  for (const k of TRAITS) p.personality[k] = 50;
  delete p.taught;
  return { w, p };
}

test('everyone keeps the temperament they were born with, apart from who they become', () => {
  const w = createWorld('Temper Test');
  runYears(w, 60);
  const born = w.people.filter((p) => p.born > 0);
  assert.ok(born.length > 0 && born.every((p) => p.nature));
  // Life has moved some of them away from it.
  assert.ok(born.some((p) => TRAITS.some((k) => p.personality[k] !== p.nature![k])));
});

test('the same humiliation makes the humble careful and the proud hard', () => {
  const { w, p } = setup();
  const q = { ...p, personality: { ...p.personality, pride: 80 }, taught: {} } as Person;
  learn(w, T, p, 'humiliated');
  learn(w, T, q, 'humiliated');
  assert.ok(p.personality.prudence > 50 && p.personality.pride < 50);
  assert.equal(p.personality.ruthlessness, 50);
  assert.ok(q.personality.ruthlessness > 50 && q.personality.ambition > 50);
  assert.equal(q.personality.prudence, 50);
});

test('a trait moves freely in the middle and hardly at its end', () => {
  const { w, p } = setup();
  const q = { ...p, personality: { ...p.personality, prudence: 97 }, taught: {} } as Person;
  learn(w, T, p, 'wounded');
  learn(w, T, q, 'wounded');
  assert.ok(p.personality.prudence - 50 >= 10);
  assert.ok(q.personality.prudence - 97 <= 2 && q.personality.prudence <= 100);
});

test('the first time teaches most', () => {
  const { w, p } = setup();
  const steps: number[] = [];
  for (let i = 0; i < 6; i++) {
    const before = p.personality.loyalty;
    p.personality.loyalty = 50; // the same place each time: only the habit differs
    learn(w, T, p, 'betrayed');
    steps.push(50 - p.personality.loyalty);
    p.personality.loyalty = before;
  }
  assert.equal(p.taught?.betrayed, 6);
  assert.ok(steps[0] > steps[5] && steps[5] > 0, steps.join(' '));
});

test('a year is taken in at its turn: last year\'s memories and what befell them', () => {
  const { w, p } = setup();
  remember(T, p, { year: w.year - 1, kind: 'betrayed', person: -1, faction: -1, weight: -50 });
  undergo(p, 'wounded');
  undergo(p, 'wounded'); // once a year, however often
  temperYear(w, T);
  assert.ok(p.personality.loyalty < 50 && p.personality.guile > 50);
  assert.ok(p.personality.prudence > 50 || p.personality.ruthlessness > 50);
  assert.equal(p.taught?.wounded, 1);
  assert.equal(p.lately, undefined);
});

test('a wrong from close kin costs more loyalty than the same wrong from a stranger', () => {
  const w = createWorld('Temper Test');
  runYears(w, 5);
  // Only the lessons of a wrong: no hard times, plenty, ruling or seclusion to blur it.
  const only = Object.fromEntries(Object.entries(T).filter(([k]) => !/^temper\.(hardship|plenty|rule|seclusion)\./.test(k))) as typeof T;
  const adult = (q: Person) => alive(q) && w.year - q.born >= 30 && w.year - q.born < 100;
  const p = w.living.find((q) => adult(q) && q.spouse >= 0)!;
  const kin = w.people[p.spouse];
  const other = w.living.find((q) => adult(q) && q.id !== p.id && q.id !== kin.id)!;
  const stranger = w.living.find((q) => q.id !== p.id && q.id !== other.id && q.faction !== p.faction && q.faction !== other.faction)!;
  for (const q of [p, other]) {
    for (const k of TRAITS) q.personality[k] = 50;
    q.taught = {};
    q.memories = [];
  }
  remember(T, p, { year: w.year - 1, kind: 'humiliated', person: kin.id, faction: -1, weight: -50 });
  remember(T, other, { year: w.year - 1, kind: 'humiliated', person: stranger.id, faction: -1, weight: -50 });
  temperYear(w, only);
  assert.ok(other.personality.loyalty < 50);
  assert.ok(p.personality.loyalty < other.personality.loyalty, `${p.personality.loyalty} against ${other.personality.loyalty}`);
});

test('with the switch off, people stay as they were born', () => {
  const { w, p } = setup();
  const before = { ...p.personality };
  remember(T, p, { year: w.year - 1, kind: 'killed_kin', person: -1, faction: -1, weight: -60 });
  undergo(p, 'battle.lost');
  temperYear(w, { ...T, 'temper.percent': 0 });
  assert.deepEqual(p.personality, before);
  assert.equal(p.lately, undefined);
});
