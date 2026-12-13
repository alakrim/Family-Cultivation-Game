// The experiments manifest (tools/experiments.json) lists every measurement script,
// so the dashboard can offer each one (docs/07 §5).

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const ROOT = new URL('..', import.meta.url).pathname;
const manifest = JSON.parse(readFileSync(`${ROOT}tools/experiments.json`, 'utf8'));
const scripts = JSON.parse(readFileSync(`${ROOT}package.json`, 'utf8')).scripts;

test('every measurement script is in the manifest, and every entry runs a real file', () => {
  const ids = manifest.experiments.map((e) => e.id);
  assert.equal(new Set(ids).size, ids.length, 'ids are unique');
  for (const [name, cmd] of Object.entries(scripts)) {
    const m = /^node (tools\/\S+)$/.exec(cmd);
    if (!m || m[1] === 'tools/check-lanes.mjs') continue;
    const entry = manifest.experiments.find((e) => e.file === m[1]);
    assert.ok(entry, `npm run ${name} (${m[1]}) is missing from tools/experiments.json`);
    assert.equal(entry.id, name, `the manifest id for ${m[1]} matches its npm script`);
  }
  for (const e of manifest.experiments) {
    assert.ok(existsSync(`${ROOT}${e.file}`), e.file);
    for (const a of e.args) if (a.kind === 'integer') assert.ok(a.default >= a.min && a.default <= a.max, `${e.id} ${a.name}`);
  }
});
