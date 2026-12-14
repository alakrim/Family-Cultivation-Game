// Speed-ups answer exactly what the slow way did (docs/11, engine-notes R1–R5). The golden
// hashes (`npm run engine:golden -- --check`) catch any drift in whole worlds; these check
// the lookups themselves on every xun of a running world, against a full search.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/world.ts';
import { step } from '../src/sim/step.ts';
import { dueOn, ownXun, alive } from '../src/sim/people.ts';
import { grudgesAgainst } from '../src/sim/grudges.ts';
import { remember } from '../src/sim/life.ts';
import { XUN_PER_YEAR, type Person } from '../src/sim/types.ts';
import { DEFAULT_SIM_TUNING as T } from '../src/sim/tuning.ts';

const plain = (m: Map<number, [Person, number][]>, only: Set<number>) =>
  [...m.entries()]
    .filter(([k]) => only.has(k))
    .sort((a, b) => a[0] - b[0])
    .map(([k, list]) => `${k}:${list.map(([q, g]) => `${q.id}=${g}`).join(',')}`)
    .join('|');

test('those due on a xun, and the grudges against them, are what a full search finds', () => {
  const w = createWorld('Speed Test');
  for (let i = 0; i < 40 * XUN_PER_YEAR; i++) {
    const xun = w.tick % XUN_PER_YEAR;
    const due = dueOn(w, xun);
    assert.deepEqual(
      due.map((p) => p.id),
      w.living.filter((p) => ownXun(p) === xun).map((p) => p.id),
      `due on tick ${w.tick}`,
    );
    const ids = new Set(due.map((p) => p.id));
    assert.equal(plain(grudgesAgainst(w, due), ids), plain(grudgesAgainst(w, null), ids), `grudges on tick ${w.tick}`);
    step(w, T);
  }
});

test('a wrong remembered mid-year is found at once', () => {
  const w = createWorld('Speed Test');
  for (let i = 0; i < 5 * XUN_PER_YEAR + 3; i++) step(w, T);
  const [a, b] = w.living.filter(alive).slice(-2);
  grudgesAgainst(w, [a]); // the index is built
  remember(T, b, { year: w.year, kind: 'betrayed', person: a.id, faction: a.faction, weight: -50 });
  const found = grudgesAgainst(w, [a]).get(a.id) ?? [];
  assert.ok(found.some(([q]) => q === b), 'the new grudge is there');
  assert.equal(plain(grudgesAgainst(w, [a]), new Set([a.id])), plain(grudgesAgainst(w, null), new Set([a.id])));
});
