// The app keeps compressed saves (docs/11 E5): a save slot holds the engine's gzip save as
// base64 in a small envelope, and every older form of save still loads.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/ui/session.ts';
import { createWorld } from '../src/sim/world.ts';
import { runYears } from '../src/sim/step.ts';
import { saveWorld } from '../src/engine/save.ts';

test('a compressed save is far smaller and loads to the same place', async () => {
  const s1 = new GameSession();
  s1.newWorld('Ashen Peak', 0);
  for (let i = 0; i < 5; i++) s1.advanceUntil('year');
  const before = s1.snapshot()!;
  const plain = s1.exportSave('plain');
  const compact = await s1.exportSaveCompact('compact');
  assert.equal(JSON.parse(compact).uiSaveVersion, 2);
  assert.ok(compact.length * 4 < plain.length, `compact ${compact.length} characters against ${plain.length}`);

  const s2 = new GameSession();
  const after = await s2.importSaveAny(compact);
  assert.equal(after.year, before.year);
  assert.equal(after.tick, before.tick);
  assert.equal(after.houseId, before.houseId);
  assert.equal(s2.exportSave('plain').length > 0, true);
  assert.equal(JSON.parse(s2.exportSave('x')).simSave, JSON.parse(s1.exportSave('x')).simSave, 'the same world, to the letter');
});

test('older saves still load: plain envelopes and raw engine saves', async () => {
  const s1 = new GameSession();
  s1.newWorld('Jade Moon', 0);
  s1.advanceUntil('year');
  const plain = s1.exportSave('plain');
  assert.equal((await new GameSession().importSaveAny(plain)).year, s1.snapshot()!.year);

  const raw = createWorld('Silent Pine');
  runYears(raw, 1);
  assert.equal((await new GameSession().importSaveAny(saveWorld(raw))).seedLabel, 'Silent Pine');
});

test('a compressed save cannot be loaded as plain text by mistake, and a broken one is refused', async () => {
  const s1 = new GameSession();
  s1.newWorld('Moon Crane', 0);
  const compact = await s1.exportSaveCompact();
  assert.throws(() => new GameSession().importSave(compact), /compressed/);
  const broken = JSON.stringify({ ...JSON.parse(compact), simSaveGz: 'AAAA' });
  await assert.rejects(new GameSession().importSaveAny(broken), /not a compressed save/);
});
