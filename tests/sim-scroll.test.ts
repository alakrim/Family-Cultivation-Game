// The world scroll (src/sim/scroll.ts, docs/17 §2): the world as one house knows it, told before
// its own story. Only what the house knows; reading it changes nothing.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/sim/world.ts';
import { fullName, members } from '../src/sim/people.ts';
import { prehistory, startingHouse } from '../src/sim/start.ts';
import { scrollFacts, scrollText, worldScroll } from '../src/sim/scroll.ts';
import { housesKnownTo } from '../src/sim/views.ts';
import { getBelief, recordBelief, beliefsOf } from '../src/sim/knowing/index.ts';
import { stateDigest } from '../src/sim/step.ts';
import { loadWorld, saveWorld } from '../src/engine/save.ts';
import { DEFAULT_SIM_TUNING } from '../src/sim/tuning.ts';

const T = { ...DEFAULT_SIM_TUNING, 'start.years': 40 };

function begun(seed: string) {
  const w = createWorld(seed);
  for (const _ of prehistory(w, T));
  return { w, h: startingHouse(w, T) };
}

test('the scroll names only houses the house knows, and none of its own people among the great', () => {
  for (const seed of ['Crimson Winter', 'Jade Moon', 'Silent Pine']) {
    const { w, h } = begun(seed);
    const facts = scrollFacts(w, h, T)!;
    const known = new Set(housesKnownTo(w, h, T).filter((x) => !x.ours).map((x) => x.name));
    for (const p of facts.powers) assert.ok(known.has(p.name), `${seed}: ${p.name} is a house they know`);
    const ours = new Set(members(w, h).map(fullName));
    for (const x of [...facts.figures, ...facts.fallen]) assert.ok(!ours.has(x.name!), `${seed}: ${x.name} is not one of theirs`);
    // Every living great one named is someone they hold a belief about.
    const believed = new Set(beliefsOf(w, 'faction', h).filter((b) => b.aspect === 'realm').map((b) => fullName(w.people[b.subjectId])));
    for (const x of facts.figures) assert.ok(believed.has(x.name!), `${seed}: ${x.name} is believed, not looked up`);
  }
});

test('a great one the house has not heard of is not in the scroll; one it has heard of is, as heard', () => {
  const { w, h } = begun('Jade Moon');
  const stranger = w.living.find((p) => p.faction !== h && p.faction >= 0 && !getBelief(w, 'faction', h, 'person', p.id, 'realm'))!;
  assert.ok(stranger, 'someone they have not heard of');
  stranger.realm = 6; // the truth: the strongest in the world
  let facts = scrollFacts(w, h, T)!;
  assert.ok(![...facts.figures, ...facts.fallen].some((x) => x.name === fullName(stranger)), 'unknown, so not told');
  assert.ok(!facts.mysteries.some((m) => m.subject === 'Return to the Void'), 'the summit is what they have heard, not the truth');

  // Word comes of them, wrong and thin: the scroll tells it as heard.
  recordBelief(w, 'faction', h, { subjectKind: 'person', subjectId: stranger.id, aspect: 'realm', value: 5, source: 'rumour', confidence: 20, extra: { farBeyond: false, faction: stranger.faction, county: stranger.county } });
  facts = scrollFacts(w, h, { ...T, 'scroll.figures': 10 })!;
  const told = facts.figures.find((x) => x.name === fullName(stranger));
  assert.ok(told, 'now told');
  assert.equal(told!.realm, 'Yang Spirit');
  assert.equal(told!.certainty, 20);
  const text = scrollText(facts, w.seed, T).paragraphs.join(' ');
  assert.match(text, new RegExp(`${fullName(stranger)}[^.]*Yang Spirit, though the word is thin`));
});

test('what the house cannot settle: reports that disagree, strength no one could read', () => {
  const { w, h } = begun('Silent Pine');
  const others = w.living.filter((p) => p.faction !== h && p.faction >= 0);
  const [a, b] = [others[0], others[1]];
  recordBelief(w, 'faction', h, { subjectKind: 'person', subjectId: a.id, aspect: 'realm', value: 3, source: 'rumour', confidence: 50 });
  recordBelief(w, 'faction', h, { subjectKind: 'person', subjectId: a.id, aspect: 'realm', value: 4, source: 'witness', confidence: 60 });
  recordBelief(w, 'faction', h, { subjectKind: 'person', subjectId: b.id, aspect: 'realm', value: -1, source: 'witness', confidence: 70, extra: { farBeyond: true } });
  const facts = scrollFacts(w, h, { ...T, 'scroll.mysteries': 12, 'scroll.perKind': 6 })!;
  const contested = facts.mysteries.find((m) => m.kind === 'contested' && m.subject === fullName(a));
  assert.ok(contested, 'the disagreement is told');
  assert.deepEqual([...contested!.claims].sort(), ['Foundation Establishment', 'Spirit Refinement']);
  assert.ok(facts.mysteries.some((m) => m.kind === 'farBeyond' && m.subject === fullName(b)), 'the unreadable one is told');
  assert.ok(!facts.figures.some((x) => x.name === fullName(b)), 'and not given a realm');
  assert.equal(facts.mysteries[facts.mysteries.length - 1].kind, 'summit', 'the highest realm heard named closes the list');
});

test('the words fill every gap, and the same seed tells the same scroll', () => {
  for (const seed of ['Crimson Winter', 'Jade Moon']) {
    const a = worldScroll(begun(seed).w, begun(seed).h, T)!;
    const { w, h } = begun(seed);
    const b = worldScroll(w, h, T)!;
    assert.deepEqual(a, b);
    assert.equal(b.by, 'template');
    const all = [b.text.title, ...b.text.paragraphs].join('\n');
    assert.doesNotMatch(all, /[{}]|undefined|null|NaN/);
    assert.ok(b.text.paragraphs.length >= 4);
    assert.match(all, new RegExp(w.factions[h].name));
  }
});

test('reading the scroll changes nothing, and it is kept in a save without being state', () => {
  const { w, h } = begun('Crimson Winter');
  const before = stateDigest(w);
  const scroll = worldScroll(w, h, T)!;
  assert.equal(stateDigest(w), before);
  w.writings = { scroll };
  assert.equal(stateDigest(w), before, 'the writings are not part of the state');
  const back = loadWorld(saveWorld(w));
  assert.deepEqual(back.writings?.scroll, scroll);
});
