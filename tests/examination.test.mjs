// Guards the design intent of the Heavenly Examination. If a tuning change
// breaks one of these, update docs/01-cultivation-system.md together with it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { distribution, resolveExamination, PROFILES } from '../tools/examination.mjs';

const death = (p, exam, intent = 'standard') => distribution({ ...PROFILES[p].candidate, intent }, exam).struck;
const between = (x, lo, hi, msg) => assert.ok(x >= lo && x <= hi, `${msg}: ${x.toFixed(1)}% not in [${lo}, ${hi}]`);

test('same input and dice give the same result', () => {
  const c = PROFILES.hopeful.candidate;
  assert.deepEqual(resolveExamination(c, 'foundation', [7, 13, 2], 5), resolveExamination(c, 'foundation', [7, 13, 2], 5));
});

test('Foundation is the great filter for ordinary people, not for great-sect prodigies', () => {
  between(death('typical', 'foundation'), 8, 20, 'typical');
  between(death('hopeful', 'foundation'), 25, 40, 'small-family hopeful');
  between(death('desperate', 'foundation'), 55, 80, 'desperate elder');
  between(death('prodigy', 'foundation'), 0, 1, 'prodigy');
});

test('each examination is deadlier than the one before it', () => {
  for (const p of Object.keys(PROFILES)) {
    const seq = ['ordination', 'foundation', 'refinement', 'investiture'].map((e) => death(p, e));
    for (let i = 1; i < seq.length; i++) assert.ok(seq[i] >= seq[i - 1], `${p}: ${seq}`);
  }
});

test('Investiture kills most candidates even when the seat is vacant', () => {
  between(death('typical', 'investiture'), 70, 95, 'typical');
  between(death('prodigy', 'investiture'), 5, 20, 'prodigy');
});

test('reaching for a superior grade is riskier, petitioning cautiously is safer', () => {
  for (const p of Object.keys(PROFILES)) {
    const std = death(p, 'refinement', 'standard');
    assert.ok(death(p, 'refinement', 'reaching') >= std);
    assert.ok(death(p, 'refinement', 'cautious') <= std);
  }
});

test('a living offering helps the examination but risks Unmooring', () => {
  const d = distribution({ ...PROFILES.ruthless.candidate }, 'foundation');
  assert.ok(d.unmoored > 10);
  assert.ok(distribution({ ...PROFILES.typical.candidate }, 'foundation').unmoored === 0);
});
