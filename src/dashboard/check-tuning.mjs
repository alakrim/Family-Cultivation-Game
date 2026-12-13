// Validator for AI workers adding new parameters, probabilities, tuning files
// or experiments (`npm run dashboard:check`).
//
// Checks that every file in data/tuning/*.json can be read, edited in place
// cleanly, and exposed on the dashboard, and that tools/experiments.json is valid.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TUNING_FILES, findParamValueSpans } from './tuning-store.mjs';
import { isProbabilityParam } from './public/probabilities.js';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const DEFAULT_ROOT = resolve(HERE, '..', '..');

export function validateDashboardInputs(rootDir = DEFAULT_ROOT, tuningDir = join(rootDir, 'data', 'tuning')) {
  const errors = [];
  const warnings = [];
  const summary = {
    files: 0,
    params: 0,
    probabilities: 0,
    placeholders: 0,
    tuned: 0,
    calibrated: 0,
    experiments: 0,
  };

  const jsonFiles = readdirSync(tuningDir)
    .filter((f) => f.endsWith('.json') && !f.startsWith('.'))
    .sort();

  for (const file of jsonFiles) {
    const name = file.slice(0, -'.json'.length);
    const fullPath = join(tuningDir, file);
    const raw = readFileSync(fullPath, 'utf8');
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      errors.push(`${file}: invalid JSON (${err.message})`);
      continue;
    }

    if (!parsed || typeof parsed !== 'object' || !parsed.params || typeof parsed.params !== 'object') {
      errors.push(`${file}: missing "params" object`);
      continue;
    }

    summary.files++;
    if (!parsed.title) warnings.push(`${file}: missing "title" field`);
    if (!TUNING_FILES.includes(name)) {
      warnings.push(`${file}: discovered by dashboard, but "${name}" is not yet in TUNING_FILES in tools/tuning-overrides.mjs (so unsaved overrides will not reach child-process runs until added there).`);
    }

    let spans;
    try {
      spans = findParamValueSpans(raw);
    } catch (err) {
      errors.push(`${file}: JSON value span check failed (${err.message})`);
      continue;
    }

    for (const [id, p] of Object.entries(parsed.params)) {
      summary.params++;
      if (!p || typeof p !== 'object') {
        errors.push(`${file} -> ${id}: parameter must be an object`);
        continue;
      }
      if (typeof p.label !== 'string' || !p.label.trim()) {
        errors.push(`${file} -> ${id}: missing non-empty "label"`);
      }
      if (typeof p.value !== 'number' || !Number.isInteger(p.value)) {
        errors.push(`${file} -> ${id}: "value" must be an integer (got ${JSON.stringify(p.value)})`);
      }
      if (typeof p.min !== 'number' || !Number.isInteger(p.min) || typeof p.max !== 'number' || !Number.isInteger(p.max)) {
        errors.push(`${file} -> ${id}: "min" and "max" must be integers`);
      } else if (p.min > p.max) {
        errors.push(`${file} -> ${id}: min (${p.min}) is greater than max (${p.max})`);
      } else if (Number.isInteger(p.value) && (p.value < p.min || p.value > p.max)) {
        errors.push(`${file} -> ${id}: value (${p.value}) is outside [${p.min}, ${p.max}]`);
      }
      if (!spans.has(id)) {
        errors.push(`${file} -> ${id}: could not locate numeric "value" token for in-place saving`);
      }

      if (p.status === 'calibrated') summary.calibrated++;
      else if (p.status === 'tuned') summary.tuned++;
      else summary.placeholders++;

      if (isProbabilityParam(id, p)) summary.probabilities++;
    }
  }

  // Validate experiments manifest.
  const manifestPath = join(rootDir, 'tools', 'experiments.json');
  if (!existsSync(manifestPath)) {
    errors.push('tools/experiments.json is missing');
  } else {
    try {
      const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
      const seen = new Set();
      for (const exp of manifest.experiments ?? []) {
        summary.experiments++;
        if (!exp.id || seen.has(exp.id)) errors.push(`experiments.json: missing or duplicate id "${exp.id}"`);
        seen.add(exp.id);
        if (!exp.file || !existsSync(join(rootDir, exp.file))) {
          errors.push(`experiments.json -> ${exp.id}: script file "${exp.file}" does not exist`);
        }
      }
    } catch (err) {
      errors.push(`tools/experiments.json: invalid JSON (${err.message})`);
    }
  }

  return { ok: errors.length === 0, errors, warnings, summary };
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop());
if (isMain) {
  const result = validateDashboardInputs();
  const s = result.summary;
  console.log(`Dashboard input check: ${s.files} tuning files, ${s.params} numbers (${s.probabilities} probabilities, ${s.placeholders} placeholders, ${s.tuned} tuned, ${s.calibrated} calibrated), ${s.experiments} experiments.`);
  for (const w of result.warnings) console.log(`  WARN:  ${w}`);
  for (const e of result.errors) console.error(`  ERROR: ${e}`);
  if (!result.ok) process.exit(1);
  console.log('All tuning files and experiments are ready for the dashboard.');
}
