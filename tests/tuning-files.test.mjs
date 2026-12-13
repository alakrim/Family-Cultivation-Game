// Every tunable number lives in data/tuning/*.json, one shape for all, so the
// dashboard can show and edit every one of them (docs/02 §12, docs/07).

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { TUNING_FILES } from '../tools/tuning-overrides.mjs';

const DIR = new URL('../data/tuning/', import.meta.url);
const STATUSES = ['placeholder', 'calibrated', 'tuned'];

test('every tuning file is read by the simulation, and every file on disk is listed', () => {
  const onDisk = readdirSync(DIR).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, '')).sort();
  assert.deepEqual(onDisk, [...TUNING_FILES].sort());
});

test('every number has a label, a whole value within its range, and a known status', () => {
  for (const name of TUNING_FILES) {
    const file = JSON.parse(readFileSync(new URL(`${name}.json`, DIR), 'utf8'));
    assert.equal(typeof file.params, 'object', `${name}: params`);
    for (const [id, p] of Object.entries(file.params)) {
      const where = `${name}.json ${id}`;
      assert.ok(typeof p.label === 'string' && p.label.length > 0, `${where}: label`);
      for (const k of ['value', 'min', 'max']) assert.ok(Number.isInteger(p[k]), `${where}: ${k} is a whole number`);
      assert.ok(p.min <= p.value && p.value <= p.max, `${where}: ${p.min} <= ${p.value} <= ${p.max}`);
      assert.ok(STATUSES.includes(p.status), `${where}: status "${p.status}" is one of ${STATUSES.join(', ')}`);
    }
  }
});
