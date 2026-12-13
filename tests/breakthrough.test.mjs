// Guards the design intent of breakthroughs. If a tuning change breaks one of
// these, update docs/01-cultivation-system.md together with it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { distribution, resolveBreakthrough, harmony, modifiers, PROFILES } from '../tools/breakthrough.mjs';

const death = (p, x, intent = 'standard') => distribution({ ...PROFILES[p].candidate, intent }, x).death;
const between = (v, lo, hi, msg) => assert.ok(v >= lo && v <= hi, `${msg}: ${v.toFixed(1)}% not in [${lo}, ${hi}]`);
const ORDER = ['qicondensation', 'foundation', 'refinement', 'yangspirit', 'returnvoid'];

test('same input and dice give the same result', () => {
  const c = PROFILES.hopeful.candidate;
  assert.deepEqual(resolveBreakthrough(c, 'foundation', [7, 13, 2], 5), resolveBreakthrough(c, 'foundation', [7, 13, 2], 5));
});

test('more roots of the method element make breakthroughs safer', () => {
  const d = (n) => distribution({ roots: { fire: n }, method: 'fire' }, 'foundation').death;
  for (let n = 2; n <= 5; n++) assert.ok(d(n) <= d(n - 1), `depth ${n}`);
});

test('generating-cycle roots help, overcoming-cycle roots hurt', () => {
  assert.ok(harmony({ wood: 1, fire: 1 }) > 0, 'wood feeds fire');
  assert.ok(harmony({ water: 1, fire: 1 }) < 0, 'water quenches fire');
  assert.equal(harmony({ wind: 1, wood: 1 }), 0, 'wind is a Wood variant');
  assert.ok(harmony({ void: 2, light: 2 }) > harmony({ void: 2, light: 1 }), 'balanced void-light (reference rule)');
  const T = undefined;
  assert.ok(harmony({ void: 2, light: 2 }, T, 'always clash') < 0, 'the folk rule: void and light always clash');
  assert.equal(harmony({ void: 2, light: 1 }, T, 'never clash'), 0, 'a world where they never clash');
  assert.ok(harmony({ void: 1, light: 2 }) < 0, 'uneven void-light clashes');
});

test('Foundation is the great filter for ordinary people, not for great-sect prodigies', () => {
  between(death('typical', 'foundation'), 8, 20, 'typical');
  between(death('hopeful', 'foundation'), 20, 40, 'small-family hopeful');
  between(death('desperate', 'foundation'), 50, 80, 'desperate elder');
  between(death('prodigy', 'foundation'), 0, 1, 'prodigy');
});

test('each crossing is deadlier than the one before it', () => {
  for (const p of Object.keys(PROFILES)) {
    const seq = ORDER.map((x) => death(p, x));
    for (let i = 1; i < seq.length; i++) assert.ok(seq[i] >= seq[i - 1], `${p}: ${seq}`);
  }
});

test('Yang Spirit kills most candidates; prodigies usually survive it', () => {
  between(death('typical', 'yangspirit'), 65, 95, 'typical');
  between(death('prodigy', 'yangspirit'), 3, 20, 'prodigy');
});

test('with no room left in the region, the upper crossings always kill (hidden law)', () => {
  assert.equal(distribution({ ...PROFILES.prodigy.candidate, noRoom: true }, 'yangspirit').death, 100);
  assert.ok(distribution({ ...PROFILES.prodigy.candidate, noRoom: true }, 'refinement').death < 1);
});

test('reaching for perfection is riskier, a steady breakthrough is safer', () => {
  for (const p of Object.keys(PROFILES)) {
    const std = death(p, 'refinement', 'standard');
    assert.ok(death(p, 'refinement', 'reaching') >= std);
    assert.ok(death(p, 'refinement', 'steady') <= std);
  }
});

test('a blood elixir helps the breakthrough but risks qi deviation', () => {
  assert.ok(distribution(PROFILES.ruthless.candidate, 'foundation').deviated > 10);
  assert.equal(distribution(PROFILES.typical.candidate, 'foundation').deviated, 0);
});

test('hidden comprehension and fortune are capped', () => {
  assert.equal(modifiers({ comprehension: 99, fortune: -99 }).parts.comprehension, 3);
  assert.equal(modifiers({ comprehension: 99, fortune: -99 }).parts.fortune, -3);
});
