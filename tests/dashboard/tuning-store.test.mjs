// Tests for byte-preserving reading, diffing, validation, staleness refusal and
// atomic saving of data/tuning/*.json (docs/07 §3.4 & §5).
// All write tests operate exclusively on temporary copies.

import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  TUNING_FILES,
  findParamValueSpans,
  inspectTuningChanges,
  loadAllTuning,
  patchTuningFileText,
  saveTuningChanges,
} from '../../src/dashboard/tuning-store.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const REAL_TUNING_DIR = join(ROOT, 'data', 'tuning');

function copyTuningFilesToTemp() {
  const dir = mkdtempSync(join(tmpdir(), 'dashboard-tuning-test-'));
  for (const name of TUNING_FILES) {
    copyFileSync(join(REAL_TUNING_DIR, `${name}.json`), join(dir, `${name}.json`));
  }
  return dir;
}

function countDiffLines(before, after) {
  const a = before.split('\n');
  const b = after.split('\n');
  assert.equal(a.length, b.length, 'line count must not change');
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) diff++;
  }
  return diff;
}

test('tuning store: finds exact numeric value spans for every parameter in all five files', () => {
  const loaded = loadAllTuning(REAL_TUNING_DIR);
  assert.deepEqual(loaded.order, TUNING_FILES);
  assert.ok(loaded.totals.total >= 460, `expected at least 460 params, got ${loaded.totals.total}`);
  assert.ok(loaded.files.sim.params['seclusion.calm'], 'seclusion.calm must be present');

  for (const name of TUNING_FILES) {
    const raw = readFileSync(join(REAL_TUNING_DIR, `${name}.json`), 'utf8');
    const parsed = JSON.parse(raw);
    const spans = findParamValueSpans(raw);
    assert.equal(spans.size, Object.keys(parsed.params).length, `${name}.json span count`);
    for (const [id, param] of Object.entries(parsed.params)) {
      const span = spans.get(id);
      assert.ok(span, `missing span for ${name}.${id}`);
      assert.equal(Number(raw.slice(span.start, span.end)), param.value, `${name}.${id} value match`);
    }
  }
});

test('tuning store: round trip with no changes leaves identical bytes for all five files', () => {
  const dir = copyTuningFilesToTemp();
  try {
    const beforeBytes = Object.fromEntries(
      TUNING_FILES.map((name) => [name, readFileSync(join(dir, `${name}.json`))]),
    );
    const loaded = loadAllTuning(dir);
    const hashes = Object.fromEntries(TUNING_FILES.map((name) => [name, loaded.files[name].hash]));

    // Pass every current value unchanged.
    const unchanged = Object.fromEntries(
      TUNING_FILES.map((name) => [
        name,
        Object.fromEntries(Object.entries(loaded.files[name].params).map(([id, p]) => [id, p.value])),
      ]),
    );

    const res = saveTuningChanges(dir, { changes: unchanged, hashes });
    assert.equal(res.savedCount, 0);
    assert.deepEqual(res.savedFiles, []);

    for (const name of TUNING_FILES) {
      const after = readFileSync(join(dir, `${name}.json`));
      assert.equal(Buffer.compare(beforeBytes[name], after), 0, `${name}.json bytes must be identical`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('tuning store: one change in each file updates value and sets status to "tuned" in place (including calibrated -> tuned)', () => {
  const dir = copyTuningFilesToTemp();
  try {
    const beforeTexts = Object.fromEntries(
      TUNING_FILES.map((name) => [name, readFileSync(join(dir, `${name}.json`), 'utf8')]),
    );
    const loaded = loadAllTuning(dir);
    const hashes = Object.fromEntries(TUNING_FILES.map((name) => [name, loaded.files[name].hash]));

    // Pick one parameter in each file, including a negative value and a "calibrated" param in breakthrough.json.
    const picks = {
      sim: { id: 'seclusion.calm', delta: 1 },
      roots: { id: 'chance.commoner', delta: 1 },
      breakthrough: { id: 'difficulty.foundation', delta: 1 }, // status: "calibrated" -> "tuned"
      laws: { id: 'optional.min', delta: 1 },
      knowledge: { id: 'senses.mortal', delta: -1 },
    };

    const changes = {};
    for (const [file, { id, delta }] of Object.entries(picks)) {
      const param = loaded.files[file].params[id];
      changes[file] = { [id]: param.value + delta };
    }

    const res = saveTuningChanges(dir, { changes, hashes });
    assert.equal(res.savedCount, 5);
    assert.equal(res.savedFiles.length, 5);

    for (const [file, { id, delta }] of Object.entries(picks)) {
      const afterText = readFileSync(join(dir, `${file}.json`), 'utf8');
      const parsedBefore = JSON.parse(beforeTexts[file]);
      const parsedAfter = JSON.parse(afterText);
      const span = findParamValueSpans(beforeTexts[file]).get(id);
      const sameLine =
        !span.statusSpan ||
        parsedBefore.params[id].status === 'tuned' ||
        !beforeTexts[file].slice(Math.min(span.start, span.statusSpan.start), Math.max(span.end, span.statusSpan.end)).includes('\n');
      const expectedLines = sameLine ? 1 : 2;
      assert.equal(countDiffLines(beforeTexts[file], afterText), expectedLines, `${file}.json must only change value and status lines`);
      assert.equal(afterText.endsWith('\n'), beforeTexts[file].endsWith('\n'), `${file}.json trailing newline`);
      assert.equal(parsedAfter.params[id].value, parsedBefore.params[id].value + delta);
      assert.equal(parsedAfter.params[id].status, 'tuned', `${file}.${id} must become "tuned" on save`);
      // Every other field on the changed param must stay identical.
      assert.equal(parsedAfter.params[id].label, parsedBefore.params[id].label);
      assert.equal(parsedAfter.params[id].min, parsedBefore.params[id].min);
      assert.equal(parsedAfter.params[id].max, parsedBefore.params[id].max);
      assert.equal(parsedAfter.params[id].unit, parsedBefore.params[id].unit);
    }

    // Saving an already-tuned parameter again keeps "tuned" and touches only the 1 value line.
    const loaded2 = loadAllTuning(dir);
    const hashes2 = Object.fromEntries(TUNING_FILES.map((name) => [name, loaded2.files[name].hash]));
    const btBefore2 = readFileSync(join(dir, 'breakthrough.json'), 'utf8');
    const curVal = loaded2.files.breakthrough.params['difficulty.foundation'].value;
    saveTuningChanges(dir, { changes: { breakthrough: { 'difficulty.foundation': curVal + 1 } }, hashes: hashes2 });
    const btAfter2 = readFileSync(join(dir, 'breakthrough.json'), 'utf8');
    assert.equal(countDiffLines(btBefore2, btAfter2), 1, 're-saving an already-tuned param changes only its value line');
    assert.equal(JSON.parse(btAfter2).params['difficulty.foundation'].status, 'tuned');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('tuning store: refuses stale files edited on disk after loading and writes nothing', () => {
  const dir = copyTuningFilesToTemp();
  try {
    const loaded = loadAllTuning(dir);
    const hashes = Object.fromEntries(TUNING_FILES.map((name) => [name, loaded.files[name].hash]));

    // Simulate an external edit on disk to breakthrough.json.
    const btPath = join(dir, 'breakthrough.json');
    const external = patchTuningFileText(readFileSync(btPath, 'utf8'), { 'difficulty.foundation': 34 }).text;
    writeFileSync(btPath, external, 'utf8');
    const simBefore = readFileSync(join(dir, 'sim.json'), 'utf8');

    // Attempt a multi-file save touching both sim.json and breakthrough.json.
    assert.throws(
      () =>
        saveTuningChanges(dir, {
          changes: {
            sim: { 'seclusion.calm': loaded.files.sim.params['seclusion.calm'].value + 1 },
            breakthrough: { 'difficulty.foundation': 30 },
          },
          hashes,
        }),
      (err) => err.code === 'STALE_FILE' && err.statusCode === 409,
    );

    // Neither file should have been overwritten.
    assert.equal(readFileSync(btPath, 'utf8'), external);
    assert.equal(readFileSync(join(dir, 'sim.json'), 'utf8'), simBefore);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('tuning store: refuses out-of-range, non-integer, unknown id and unknown file values', () => {
  const dir = copyTuningFilesToTemp();
  try {
    const loaded = loadAllTuning(dir);
    const hashes = Object.fromEntries(TUNING_FILES.map((name) => [name, loaded.files[name].hash]));
    const calm = loaded.files.sim.params['seclusion.calm'];
    const simBefore = readFileSync(join(dir, 'sim.json'), 'utf8');

    const badPayloads = [
      { sim: { 'seclusion.calm': calm.max + 1 } },
      { sim: { 'seclusion.calm': calm.min - 1 } },
      { sim: { 'seclusion.calm': 2.5 } },
      { sim: { 'seclusion.calm': '3' } },
      { sim: { 'seclusion.calm': NaN } },
      { sim: { 'seclusion.not_a_real_param': 1 } },
      { nonexistent: { 'a.b': 1 } },
    ];

    for (const changes of badPayloads) {
      const plan = inspectTuningChanges(dir, { changes, hashes });
      assert.equal(plan.ok, false, `inspect should reject ${JSON.stringify(changes)}`);
      assert.ok(plan.errors.length > 0);
      assert.throws(
        () => saveTuningChanges(dir, { changes, hashes }),
        (err) => err.code === 'VALIDATION_ERROR' && err.statusCode === 400,
      );
    }

    assert.equal(readFileSync(join(dir, 'sim.json'), 'utf8'), simBefore);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('tuning store: recognizes status "tuned" in stats without altering status on disk', () => {
  const dir = copyTuningFilesToTemp();
  try {
    const rootsPath = join(dir, 'roots.json');
    const original = readFileSync(rootsPath, 'utf8');
    const withTuned = original.replace('"status": "placeholder"', '"status": "tuned"');
    writeFileSync(rootsPath, withTuned, 'utf8');

    const loaded = loadAllTuning(dir);
    assert.equal(loaded.files.roots.stats.tuned, 1);
    assert.equal(loaded.totals.tuned, 1);
    assert.equal(loaded.files.roots.stats.placeholders, loaded.files.roots.stats.total - 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('dashboard CLI and double-click launchers: parseCliArgs handles flags and launchers exist', async () => {
  const { existsSync } = await import('node:fs');
  const { parseCliArgs } = await import('../../src/dashboard/cli.mjs');

  assert.equal(parseCliArgs([]).shouldOpen, false, 'tests must not auto-open a browser');
  assert.equal(parseCliArgs(['--no-open']).shouldOpen, false);
  assert.equal(parseCliArgs(['--open']).shouldOpen, true);
  assert.equal(parseCliArgs(['--port', '4555']).port, 4555);
  assert.equal(parseCliArgs(['--port', '4555']).explicit, true);

  for (const launcher of [
    'Open-Tuning-Dashboard.bat',
    'Open-Tuning-Dashboard.command',
    'Open-Tuning-Dashboard.sh',
  ]) {
    assert.ok(existsSync(join(ROOT, 'src', 'dashboard', launcher)), `missing ${launcher}`);
  }
});

