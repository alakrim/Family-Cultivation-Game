// Minds (src/sim/minds.ts, docs/15 §3.1–3.2, M1): wit is born with a long tail and grows with
// the years; tiers go to the sharp and the weighty, within their caps; a sharper mind reads
// others closer to the truth, a duller one reads itself into them, and the guileful are seen as
// the face they show; a head keeps at their side the member they believe sharpest.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/world.ts';
import { runYears } from '../src/sim/step.ts';
import { DEFAULT_SIM_TUNING as T } from '../src/sim/tuning.ts';
import { TRAITS, type Person, type Personality } from '../src/sim/types.ts';
import { age, alive } from '../src/sim/people.ts';
import { advisorOf, mindsYear, readingOf, watch, witBornOf, witOf } from '../src/sim/minds.ts';

const flat = (v: number): Personality => ({ ambition: v, pride: v, prudence: v, ruthlessness: v, loyalty: v, greed: v, guile: v, zeal: v });
const miss = (p: Person, q: Person) => {
  const r = readingOf(p, q.id)!;
  return TRAITS.reduce((s, k, i) => s + Math.abs(r.traits[i] - q.personality[k]), 0) / TRAITS.length;
};

/** Three grown people of a world: two watchers and one watched, nothing read yet. */
function three(seed = 'Jade Moon') {
  const w = createWorld(seed);
  const [a, b, c] = w.living.filter((p) => age(w, p) >= 30 && p.lifespan - age(w, p) > 40);
  for (const p of [a, b, c]) delete p.reads;
  return { w, a, b, c };
}

test('wit: a long tail, the same however it is reached, and grown with the years', () => {
  const w = createWorld('Ashen Peak');
  const wits = w.people.map((p) => witBornOf(w, T, p));
  const sharp = wits.filter((v) => v >= T['wit.sharp']).length;
  const dull = wits.filter((v) => v < T['wit.dull']).length;
  assert.ok(sharp > 0 && sharp < wits.length / 10, `sharp ${sharp} of ${wits.length}`);
  assert.ok(dull > sharp, 'more dull than sharp');
  // Rolled lazily or at once, the value is the same.
  const again = createWorld('Ashen Peak');
  for (const p of [...again.people].reverse()) witBornOf(again, T, p);
  assert.deepEqual(again.people.map((p) => p.witBorn), wits);
  // A grown person's wit is at least what they were born with, by the years lived (before it wanes).
  const p = w.people.find((x) => age(w, x) >= 16 + 10 * T['wit.growMax'] && age(w, x) < (x.lifespan * T['wit.waneFromPercent']) / 100)!;
  if (p) assert.equal(witOf(w, T, p), Math.min(100, p.witBorn! + T['wit.growMax']));
});

test('tiers: within their caps, the first for sharp minds only, none for children', () => {
  const w = createWorld('Crimson Winter');
  runYears(w, 40, T);
  mindsYear(w, T);
  const count = (k: number) => w.living.filter((p) => p.tier === k).length;
  assert.ok(count(1) <= T['mind.tier1.max'] && count(1) > 0);
  assert.ok(count(2) <= T['mind.tier2.max'] && count(3) <= T['mind.tier3.max']);
  for (const p of w.living.filter((x) => x.tier === 1)) assert.ok(witOf(w, T, p) >= T['wit.sharp']);
  for (const p of w.living.filter((x) => x.tier)) assert.ok(alive(p) && age(w, p) >= T['life.adultAge']);
});

test('reading: a sharp mind reads closer to the truth than a dull one, over the same years', () => {
  const { w, a, b, c } = three();
  a.personality = flat(50);
  b.personality = flat(50);
  a.witBorn = 95;
  b.witBorn = 10;
  let sharp = 0;
  let dull = 0;
  for (let y = 0; y < 30; y++) {
    watch(w, T, a, c, true);
    watch(w, T, b, c, true);
    sharp += miss(a, c);
    dull += miss(b, c);
    w.year++;
  }
  assert.ok(sharp < dull, `sharp ${sharp / 30} against dull ${dull / 30}`);
  assert.equal(readingOf(a, c.id)!.sure, 100);
});

test('reading: one reads oneself into others, the dull more than the sharp', () => {
  const { w, a, b, c } = three('Silent Pine');
  c.personality = flat(50);
  c.personality.guile = 0; // nothing hidden
  a.personality = flat(95); // a ruthless, greedy, proud watcher...
  b.personality = flat(95);
  a.witBorn = 95;
  b.witBorn = 5;
  for (let y = 0; y < 30; y++, w.year++) (watch(w, T, a, c, true), watch(w, T, b, c, true));
  // Every trait but guile is 50 in truth: the mean of what each sees of them.
  const seen = (p: Person) => readingOf(p, c.id)!.traits.filter((_, i) => TRAITS[i] !== 'guile').reduce((x, y) => x + y, 0) / 7;
  assert.ok(seen(b) > seen(a) + 5, `dull sees ${seen(b)}, sharp sees ${seen(a)}, truth 50`);
  assert.ok(seen(b) > 55);
});

test('reading: the guileful are seen as the face they show, unless the watcher sees through it', () => {
  const { w, a, b, c } = three('Gilded Crane');
  c.personality = { ...flat(50), guile: 100, ruthlessness: 90 };
  c.witBorn = 100;
  a.personality = flat(50);
  b.personality = flat(50);
  a.witBorn = 100;
  b.witBorn = 40;
  for (let y = 0; y < 30; y++, w.year++) (watch(w, T, a, c, true), watch(w, T, b, c, true));
  const guile = (p: Person) => readingOf(p, c.id)!.traits[TRAITS.indexOf('guile')];
  assert.ok(guile(b) < 75, `an ordinary watcher sees guile ${guile(b)} in one who has 100`);
  assert.ok(guile(a) > guile(b), 'a brilliant one sees more of it');
});

test('a head keeps at their side the member they believe sharpest, if sharp enough, and only if they read people', () => {
  const w = createWorld('Moon Crane');
  const f = w.factions.find((x) => x.leader >= 0)!;
  const head = w.people[f.leader];
  const [m1, m2] = w.living.filter((p) => p.faction === f.id && p.id !== head.id && age(w, p) >= 16);
  delete head.reads;
  assert.equal(advisorOf(w, T, f, head, new Set()), null, 'reads no one: sees no one');
  const reading = (id: number, wit: number) => ({ id, traits: TRAITS.map(() => 50), want: '', fear: '', wit, sure: 50, year: w.year });
  head.reads = [reading(m1.id, T['council.advisorWit'] - 1), reading(m2.id, 90)];
  assert.equal(advisorOf(w, T, f, head, new Set())?.id, m2.id);
  assert.equal(advisorOf(w, T, f, head, new Set([m2.id])), null, 'the next is not believed sharp enough');
});
