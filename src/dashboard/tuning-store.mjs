// Reads, validates, diffs and saves data/tuning/*.json for the tuning dashboard.
//
// Saving replaces only the numeric literal of each changed parameter's "value"
// field in place. Every other byte — layout, whitespace, key order, labels,
// ranges, units, statuses and trailing newline — stays identical. Writes go
// through a temporary file in the same folder and atomic rename.

import { createHash } from 'node:crypto';
import { closeSync, fsyncSync, openSync, readdirSync, readFileSync, renameSync, statSync, unlinkSync, writeSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { TUNING_FILES } from '../../tools/tuning-overrides.mjs';

let tempCounter = 0;
const SAFE_FILE_NAME = /^[a-zA-Z0-9_-]+$/;

export { TUNING_FILES };

/**
 * Discovers all tuning JSON files in `tuningDir`.
 * Known files from tools/tuning-overrides.mjs come first in canonical order,
 * followed alphabetically by any new *.json files added by workers.
 */
export function discoverTuningFiles(tuningDir) {
  const entries = readdirSync(tuningDir)
    .filter((f) => f.endsWith('.json') && !f.startsWith('.'))
    .map((f) => f.slice(0, -'.json'.length))
    .filter((name) => SAFE_FILE_NAME.test(name));

  const present = new Set(entries);
  const ordered = [];
  for (const name of TUNING_FILES) {
    if (present.has(name)) {
      ordered.push(name);
      present.delete(name);
    }
  }
  const extra = [...present].sort();
  for (const name of extra) {
    try {
      const parsed = JSON.parse(readFileSync(join(tuningDir, `${name}.json`), 'utf8'));
      if (parsed && typeof parsed === 'object' && parsed.params && typeof parsed.params === 'object') {
        ordered.push(name);
      }
    } catch {
      // Ignore unrelated or malformed JSON files during discovery; check-tuning reports errors.
    }
  }
  return ordered;
}

export function sha256(text) {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

/**
 * Walks raw JSON text of a tuning file and returns exact character spans
 * [start, end) for each parameter's numeric "value" token inside root.params.
 */
export function findParamValueSpans(raw) {
  let i = 0;
  const len = raw.length;

  function skipWs() {
    while (i < len) {
      const c = raw.charCodeAt(i);
      if (c === 32 || c === 9 || c === 10 || c === 13) i++;
      else break;
    }
  }

  function expectChar(ch) {
    skipWs();
    if (raw[i] !== ch) throw new SyntaxError(`Expected '${ch}' at offset ${i}`);
    i++;
  }

  function readString() {
    skipWs();
    const start = i;
    if (raw[i] !== '"') throw new SyntaxError(`Expected string at offset ${i}`);
    i++;
    while (i < len) {
      const ch = raw[i];
      if (ch === '\\') {
        i += 2;
      } else if (ch === '"') {
        i++;
        const rawLit = raw.slice(start, i);
        return { value: JSON.parse(rawLit), start, end: i };
      } else {
        i++;
      }
    }
    throw new SyntaxError(`Unterminated string at offset ${start}`);
  }

  function readNumberSpan() {
    skipWs();
    const start = i;
    if (raw[i] === '-') i++;
    if (i >= len || raw[i] < '0' || raw[i] > '9') throw new SyntaxError(`Expected number at offset ${start}`);
    if (raw[i] === '0') {
      i++;
    } else {
      while (i < len && raw[i] >= '0' && raw[i] <= '9') i++;
    }
    if (raw[i] === '.') {
      i++;
      while (i < len && raw[i] >= '0' && raw[i] <= '9') i++;
    }
    if (raw[i] === 'e' || raw[i] === 'E') {
      i++;
      if (raw[i] === '+' || raw[i] === '-') i++;
      while (i < len && raw[i] >= '0' && raw[i] <= '9') i++;
    }
    return { start, end: i, raw: raw.slice(start, i) };
  }

  function skipValue() {
    skipWs();
    const ch = raw[i];
    if (ch === '"') {
      readString();
    } else if (ch === '{') {
      i++;
      skipWs();
      if (raw[i] === '}') {
        i++;
        return;
      }
      while (true) {
        readString();
        expectChar(':');
        skipValue();
        skipWs();
        if (raw[i] === ',') {
          i++;
        } else if (raw[i] === '}') {
          i++;
          return;
        } else {
          throw new SyntaxError(`Unexpected char '${raw[i]}' in object at offset ${i}`);
        }
      }
    } else if (ch === '[') {
      i++;
      skipWs();
      if (raw[i] === ']') {
        i++;
        return;
      }
      while (true) {
        skipValue();
        skipWs();
        if (raw[i] === ',') {
          i++;
        } else if (raw[i] === ']') {
          i++;
          return;
        } else {
          throw new SyntaxError(`Unexpected char '${raw[i]}' in array at offset ${i}`);
        }
      }
    } else if (ch === 't') {
      if (raw.slice(i, i + 4) !== 'true') throw new SyntaxError(`Invalid token at offset ${i}`);
      i += 4;
    } else if (ch === 'f') {
      if (raw.slice(i, i + 5) !== 'false') throw new SyntaxError(`Invalid token at offset ${i}`);
      i += 5;
    } else if (ch === 'n') {
      if (raw.slice(i, i + 4) !== 'null') throw new SyntaxError(`Invalid token at offset ${i}`);
      i += 4;
    } else {
      readNumberSpan();
    }
  }

  function readParamObject() {
    expectChar('{');
    skipWs();
    let valueSpan = null;
    let statusSpan = null;
    if (raw[i] === '}') {
      i++;
      return valueSpan;
    }
    while (true) {
      const key = readString().value;
      expectChar(':');
      if (key === 'value') {
        valueSpan = readNumberSpan();
      } else if (key === 'status') {
        const s = readString();
        statusSpan = { start: s.start, end: s.end, value: s.value };
      } else {
        skipValue();
      }
      skipWs();
      if (raw[i] === ',') {
        i++;
      } else if (raw[i] === '}') {
        i++;
        return valueSpan ? { ...valueSpan, statusSpan } : null;
      } else {
        throw new SyntaxError(`Unexpected char '${raw[i]}' in param object at offset ${i}`);
      }
    }
  }

  const spans = new Map();
  expectChar('{');
  skipWs();
  if (raw[i] !== '}') {
    while (true) {
      const key = readString().value;
      expectChar(':');
      if (key === 'params') {
        expectChar('{');
        skipWs();
        if (raw[i] !== '}') {
          while (true) {
            const paramId = readString().value;
            expectChar(':');
            const span = readParamObject();
            if (!span) throw new SyntaxError(`Parameter "${paramId}" has no numeric "value" field`);
            spans.set(paramId, span);
            skipWs();
            if (raw[i] === ',') {
              i++;
            } else if (raw[i] === '}') {
              i++;
              break;
            } else {
              throw new SyntaxError(`Unexpected char '${raw[i]}' in params at offset ${i}`);
            }
          }
        } else {
          i++;
        }
      } else {
        skipValue();
      }
      skipWs();
      if (raw[i] === ',') {
        i++;
      } else if (raw[i] === '}') {
        i++;
        break;
      } else {
        throw new SyntaxError(`Unexpected char '${raw[i]}' in root object at offset ${i}`);
      }
    }
  }
  return spans;
}

/**
 * Replaces only the changed parameter values (and sets their status to "tuned" in place,
 * per docs/07 §3.4) in `raw` JSON text. Every other byte stays identical.
 * Returns { changed, text, changedIds }.
 */
export function patchTuningFileText(raw, valueMap) {
  const parsed = JSON.parse(raw);
  const spans = findParamValueSpans(raw);
  const edits = [];
  const changedIdSet = new Set();
  const changedIds = [];

  for (const [id, nextValue] of Object.entries(valueMap)) {
    const param = parsed.params?.[id];
    if (!param) throw new Error(`Unknown parameter "${id}"`);
    if (typeof nextValue !== 'number' || !Number.isInteger(nextValue)) {
      throw new Error(`Value for "${id}" must be a whole number, got ${JSON.stringify(nextValue)}`);
    }
    if (nextValue < param.min || nextValue > param.max) {
      throw new Error(`Value for "${id}" (${nextValue}) must be between ${param.min} and ${param.max}`);
    }
    if (nextValue === param.value) continue;

    const span = spans.get(id);
    if (!span) throw new Error(`Could not locate "value" token for "${id}"`);
    changedIdSet.add(id);
    changedIds.push(id);
    edits.push({ id, start: span.start, end: span.end, nextText: String(nextValue) });

    // Set status to "tuned" in place for any saved value change (including calibrated -> tuned).
    if (span.statusSpan && param.status !== 'tuned') {
      edits.push({ id, start: span.statusSpan.start, end: span.statusSpan.end, nextText: '"tuned"' });
    }
  }

  if (edits.length === 0) {
    return { changed: false, text: raw, changedIds: [] };
  }

  edits.sort((a, b) => b.start - a.start);
  let next = raw;
  for (const e of edits) {
    next = next.slice(0, e.start) + e.nextText + next.slice(e.end);
  }

  // Verify structural integrity: valid JSON and only the intended values & tuned statuses changed.
  const reparsed = JSON.parse(next);
  const beforeKeys = Object.keys(parsed.params);
  const afterKeys = Object.keys(reparsed.params);
  if (beforeKeys.length !== afterKeys.length) {
    throw new Error('Internal verification failed: parameter count changed');
  }
  for (const id of beforeKeys) {
    const a = parsed.params[id];
    const b = reparsed.params[id];
    const wasChanged = changedIdSet.has(id);
    const expectedValue = wasChanged ? valueMap[id] : a.value;
    const expectedStatus = wasChanged && a.status !== undefined ? 'tuned' : a.status;
    if (
      b.value !== expectedValue ||
      b.label !== a.label ||
      b.min !== a.min ||
      b.max !== a.max ||
      b.unit !== a.unit ||
      b.status !== expectedStatus ||
      b.hidden !== a.hidden
    ) {
      throw new Error(`Internal verification failed for "${id}"`);
    }
  }

  return {
    changed: true,
    text: next,
    changedIds,
  };
}

function writeFileAtomic(targetPath, content) {
  const dir = dirname(targetPath);
  const tmpPath = join(dir, `.${basename(targetPath)}.tmp.${process.pid}.${Date.now()}.${++tempCounter}`);
  let fd = null;
  try {
    fd = openSync(tmpPath, 'wx', 0o644);
    const buf = Buffer.from(content, 'utf8');
    let written = 0;
    while (written < buf.length) {
      written += writeSync(fd, buf, written, buf.length - written);
    }
    fsyncSync(fd);
    closeSync(fd);
    fd = null;
    renameSync(tmpPath, targetPath);
  } catch (err) {
    if (fd !== null) {
      try {
        closeSync(fd);
      } catch {}
    }
    try {
      unlinkSync(tmpPath);
    } catch {}
    throw err;
  }
}

export function loadTuningFile(tuningDir, name) {
  if (!SAFE_FILE_NAME.test(String(name ?? ''))) {
    throw new Error(`Invalid tuning file name "${name}".`);
  }
  const available = discoverTuningFiles(tuningDir);
  if (!available.includes(name)) {
    throw new Error(`Unknown tuning file "${name}" (expected one of: ${available.join(', ')})`);
  }
  const filePath = join(tuningDir, `${name}.json`);
  const raw = readFileSync(filePath, 'utf8');
  const st = statSync(filePath);
  const parsed = JSON.parse(raw);
  const hash = sha256(raw);
  const order = Object.keys(parsed.params);

  const groupMap = new Map();
  let placeholders = 0;
  let tuned = 0;
  let calibrated = 0;
  let hidden = 0;

  for (const id of order) {
    const p = parsed.params[id];
    if (p.status === 'calibrated') calibrated++;
    else if (p.status === 'tuned') tuned++;
    else placeholders++;
    if (p.hidden) hidden++;
    const dot = id.indexOf('.');
    const group = typeof p.group === 'string' && p.group.trim() ? p.group.trim() : dot >= 0 ? id.slice(0, dot) : id;
    if (!groupMap.has(group)) groupMap.set(group, []);
    groupMap.get(group).push(id);
  }

  const groups = Array.from(groupMap.entries()).map(([id, params]) => ({ id, params }));

  return {
    name,
    path: `data/tuning/${name}.json`,
    system: parsed.system ?? name,
    title: parsed.title ?? name,
    doc: parsed.doc ?? '',
    supportsOverrides: TUNING_FILES.includes(name),
    hash,
    mtimeMs: st.mtimeMs,
    raw,
    params: parsed.params,
    order,
    groups,
    stats: {
      total: order.length,
      placeholders,
      tuned,
      calibrated,
      hidden,
    },
  };
}

export function loadAllTuning(tuningDir) {
  const discovered = discoverTuningFiles(tuningDir);
  const files = {};
  let total = 0;
  let placeholders = 0;
  let tuned = 0;
  let calibrated = 0;
  let hidden = 0;

  for (const name of discovered) {
    const entry = loadTuningFile(tuningDir, name);
    const { raw: _raw, ...publicEntry } = entry;
    files[name] = publicEntry;
    total += entry.stats.total;
    placeholders += entry.stats.placeholders;
    tuned += entry.stats.tuned;
    calibrated += entry.stats.calibrated;
    hidden += entry.stats.hidden;
  }

  return {
    order: discovered,
    files,
    totals: { total, placeholders, tuned, calibrated, hidden },
  };
}

/**
 * Validates proposed tuning changes against current files on disk.
 * Returns { ok, diffs, errors, staleFiles, byFile } without writing anything.
 */
export function inspectTuningChanges(tuningDir, { changes = {}, hashes = {} } = {}, { requireHashes = false } = {}) {
  const errors = [];
  const staleFiles = [];
  const diffs = [];
  const byFile = new Map();

  if (typeof changes !== 'object' || changes === null || Array.isArray(changes)) {
    return { ok: false, diffs: [], errors: ['Changes payload must be an object keyed by tuning file name.'], staleFiles: [], byFile };
  }

  const discovered = discoverTuningFiles(tuningDir);
  const currentFiles = new Map();
  for (const name of discovered) {
    currentFiles.set(name, loadTuningFile(tuningDir, name));
  }

  // Check freshness of any file whose hash was provided.
  for (const [name, expectedHash] of Object.entries(hashes ?? {})) {
    if (!currentFiles.has(name)) continue;
    const current = currentFiles.get(name);
    if (expectedHash && current.hash !== expectedHash) {
      staleFiles.push({
        file: name,
        path: current.path,
        expectedHash,
        currentHash: current.hash,
      });
    }
  }

  for (const [fileName, fileChanges] of Object.entries(changes)) {
    if (!currentFiles.has(fileName)) {
      errors.push(`Unknown tuning file "${fileName}".`);
      continue;
    }
    if (typeof fileChanges !== 'object' || fileChanges === null || Array.isArray(fileChanges)) {
      errors.push(`Changes for "${fileName}" must be an object of parameter id to integer value.`);
      continue;
    }

    const current = currentFiles.get(fileName);
    const validForFile = {};

    for (const [id, nextValue] of Object.entries(fileChanges)) {
      const param = current.params[id];
      if (!param) {
        errors.push(`Unknown parameter "${fileName}.${id}". Parameters cannot be added or renamed.`);
        continue;
      }
      if (typeof nextValue !== 'number' || !Number.isInteger(nextValue)) {
        errors.push(`"${fileName}.${id}" must be a whole number (got ${JSON.stringify(nextValue)}).`);
        continue;
      }
      if (nextValue < param.min || nextValue > param.max) {
        errors.push(`"${fileName}.${id}" (${nextValue}) is outside its allowed range ${param.min} to ${param.max}.`);
        continue;
      }
      if (nextValue !== param.value) {
        validForFile[id] = nextValue;
        diffs.push({
          file: fileName,
          path: current.path,
          id,
          label: param.label,
          unit: param.unit ?? '',
          min: param.min,
          max: param.max,
          status: param.status,
          hidden: Boolean(param.hidden),
          oldValue: param.value,
          newValue: nextValue,
          delta: nextValue - param.value,
        });
      }
    }

    if (Object.keys(validForFile).length > 0) {
      if (requireHashes && (!hashes || !hashes[fileName])) {
        staleFiles.push({
          file: fileName,
          path: current.path,
          expectedHash: null,
          currentHash: current.hash,
        });
      }
      byFile.set(fileName, { current, values: validForFile });
    }
  }

  return {
    ok: errors.length === 0 && staleFiles.length === 0,
    diffs,
    errors,
    staleFiles,
    byFile,
  };
}

/**
 * Validates and saves changed tuning values atomically in place.
 * Files with no effective changes are left completely untouched on disk.
 */
export function saveTuningChanges(tuningDir, { changes = {}, hashes = {} } = {}) {
  const plan = inspectTuningChanges(tuningDir, { changes, hashes }, { requireHashes: true });

  if (plan.staleFiles.length > 0) {
    const names = [...new Set(plan.staleFiles.map((s) => s.path))].join(', ');
    const err = new Error(
      `Refused to save because ${names} changed on disk since you loaded the page. Reload the latest saved numbers first so nothing is overwritten.`
    );
    err.code = 'STALE_FILE';
    err.statusCode = 409;
    err.staleFiles = plan.staleFiles;
    err.errors = plan.errors;
    throw err;
  }

  if (plan.errors.length > 0) {
    const err = new Error(plan.errors.join(' '));
    err.code = 'VALIDATION_ERROR';
    err.statusCode = 400;
    err.errors = plan.errors;
    throw err;
  }

  if (plan.diffs.length === 0) {
    return {
      savedCount: 0,
      savedFiles: [],
      diffs: [],
      tuning: loadAllTuning(tuningDir),
    };
  }

  // Prepare every file's patched text first, before writing anything to disk.
  const prepared = [];
  for (const [fileName, { current, values }] of plan.byFile.entries()) {
    const patched = patchTuningFileText(current.raw, values);
    if (patched.changed) {
      prepared.push({
        fileName,
        path: join(tuningDir, `${fileName}.json`),
        relPath: current.path,
        text: patched.text,
        changedIds: patched.changedIds,
      });
    }
  }

  // Re-verify freshness right before writing, then atomically replace each changed file.
  for (const item of prepared) {
    const freshRaw = readFileSync(item.path, 'utf8');
    if (sha256(freshRaw) !== hashes[item.fileName]) {
      const err = new Error(`Refused to save because ${item.relPath} changed on disk while saving.`);
      err.code = 'STALE_FILE';
      err.statusCode = 409;
      err.staleFiles = [{ file: item.fileName, path: item.relPath }];
      throw err;
    }
  }

  for (const item of prepared) {
    writeFileAtomic(item.path, item.text);
  }

  return {
    savedCount: plan.diffs.length,
    savedFiles: prepared.map((p) => ({ file: p.fileName, path: p.relPath, changedIds: p.changedIds })),
    diffs: plan.diffs,
    tuning: loadAllTuning(tuningDir),
  };
}
