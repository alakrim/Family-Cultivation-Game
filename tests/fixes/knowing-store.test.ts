// Unit tests for the unified subjective belief store (src/sim/knowing/, docs/13-fixes-brief.md §1 & §5).

import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../../src/sim/world.ts';
import {
  beliefsOf,
  forgetBelief,
  forgetHolder,
  forgetSubject,
  getBelief,
  knowingDigest,
  recordBelief,
  whoKnows,
} from '../../src/sim/knowing/index.ts';

test('belief store supports both faction and person holders/subjects with source, confidence, date and contradictions', () => {
  const w = createWorld('Knowing Store Test');
  w.year = 10;

  // Record a faction's initial rumour about a rival's power.
  const b1 = recordBelief(w, 'faction', 0, {
    subjectKind: 'faction',
    subjectId: 1,
    aspect: 'power',
    value: 500,
    source: 'rumour',
    sourceId: 2,
    confidence: 40,
  });
  assert.equal(b1.value, 500);
  assert.equal(b1.source, 'rumour');
  assert.equal(b1.confidence, 40);
  assert.equal(b1.year, 10);
  assert.equal(b1.contradictions, undefined);

  // A contradicting battle sighting supersedes the rumour and records the rumour in contradictions.
  w.year = 12;
  const b2 = recordBelief(w, 'faction', 0, {
    subjectKind: 'faction',
    subjectId: 1,
    aspect: 'power',
    value: 1400,
    source: 'battle',
    sourceId: -1,
    confidence: 95,
  });
  assert.equal(b2.value, 1400);
  assert.equal(b2.source, 'battle');
  assert.equal(b2.year, 12);
  assert.equal(b2.contradictions?.length, 1);
  assert.equal(b2.contradictions![0].value, 500);
  assert.equal(b2.contradictions![0].source, 'rumour');

  // A weaker contradicting rumour does not overturn the battle sighting, but is recorded and trims confidence.
  const beforeConf = b2.confidence;
  const b3 = recordBelief(w, 'faction', 0, {
    subjectKind: 'faction',
    subjectId: 1,
    aspect: 'power',
    value: 600,
    source: 'rumour',
    sourceId: 3,
    confidence: 35,
  });
  assert.equal(b3.value, 1400);
  assert.equal(b3.contradictions?.length, 2);
  assert.ok(b3.confidence < beforeConf, 'credible contradiction tempers confidence');

  // Person holders can hold beliefs about other people (Minds §5 person models).
  const pb = recordBelief(w, 'person', 5, {
    subjectKind: 'person',
    subjectId: 9,
    aspect: 'temperament.ruthlessness',
    value: 85,
    source: 'witness',
    sourceId: 5,
    confidence: 75,
  });
  assert.equal(pb.subjectKind, 'person');
  assert.equal(getBelief(w, 'person', 5, 'person', 9, 'temperament.ruthlessness')?.value, 85);
});

test('whoKnows answers who knows a secret across factions and people (Relationships §5)', () => {
  const w = createWorld('Secrets Test');
  w.year = 15;

  recordBelief(w, 'person', 2, {
    subjectKind: 'person',
    subjectId: 0,
    aspect: 'secret.plot',
    value: 'coup',
    source: 'direct',
    confidence: 90,
  });
  recordBelief(w, 'person', 7, {
    subjectKind: 'person',
    subjectId: 0,
    aspect: 'secret.plot',
    value: 'coup',
    source: 'rumour',
    confidence: 30,
  });
  recordBelief(w, 'faction', 1, {
    subjectKind: 'person',
    subjectId: 0,
    aspect: 'secret.plot',
    value: 'coup',
    source: 'testimony',
    sourceId: 2,
    confidence: 70,
  });

  const all = whoKnows(w, 'person', 0, 'secret.plot');
  assert.equal(all.length, 3);
  const confident = whoKnows(w, 'person', 0, 'secret.plot', { minConfidence: 50 });
  assert.equal(confident.length, 2);
  const onlyPeople = whoKnows(w, 'person', 0, 'secret.plot', { holderKind: 'person' });
  assert.deepEqual(
    onlyPeople.map((x) => x.holderId),
    [2, 7],
  );

  // Forgetting a subject removes it across all holders cleanly.
  forgetSubject(w, 'person', 0);
  assert.equal(whoKnows(w, 'person', 0, 'secret.plot').length, 0);

  // Forgetting a belief or holder works cleanly and updates digest deterministically.
  recordBelief(w, 'faction', 0, {
    subjectKind: 'treasure',
    subjectId: 4,
    aspect: 'location',
    value: 12,
    source: 'witness',
    confidence: 80,
  });
  const d1 = knowingDigest(w);
  assert.notEqual(d1, '');
  assert.equal(beliefsOf(w, 'faction', 0, { subjectKind: 'treasure' }).length, 1);
  forgetBelief(w, 'faction', 0, 'treasure', 4, 'location');
  assert.notEqual(knowingDigest(w), d1);
  forgetHolder(w, 'faction', 0);
  assert.equal(beliefsOf(w, 'faction', 0).length, 0);
});
