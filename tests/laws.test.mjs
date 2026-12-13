import test from 'node:test';
import assert from 'node:assert/strict';
import { rand, str32, cursor } from '../tools/rng.mjs';
import { LIBRARY, CORE, OPTIONAL, ALMANAC, DEFAULT_TUNING, generateLaws, describeLaw, asTaught, breakthroughEffects, applyLaws, folkVein } from '../tools/laws.mjs';
import { distribution, modifiers } from '../tools/breakthrough.mjs';

const SEEDS = Array.from({ length: 300 }, (_, i) => i);
const WORLDS = SEEDS.map((s) => generateLaws(s));
const lawOf = (w, id) => w.laws.find((l) => l.id === id)?.params;

test('rng: pinned values (a change here breaks every saved seed)', () => {
  assert.equal(str32('abc'), 440920331);
  assert.equal(rand(42, 'LAWS', 'tides', 0, 0), 1238166954);
  assert.equal(rand('Crimson Winter', 'LAWS'), 3133436446);
});

test('rng: draws are uniform enough', () => {
  const buckets = new Array(10).fill(0);
  for (let i = 0; i < 50000; i++) buckets[cursor(7, 'TEST', i).below(10)]++;
  for (const b of buckets) assert.ok(b > 4700 && b < 5300, `bucket ${b}`);
});

test('laws: same seed, same world; different seeds, different worlds', () => {
  assert.deepEqual(generateLaws('Crimson Winter'), generateLaws('Crimson Winter'));
  const distinct = new Set(WORLDS.slice(0, 50).map((w) => JSON.stringify(w.laws)));
  assert.equal(distinct.size, 50);
});

test('laws: five core laws, one per great question', () => {
  assert.deepEqual(CORE, ['tides', 'veins', 'inheritance', 'essence', 'capacity']);
  assert.equal(OPTIONAL.length, LIBRARY.length - 5);
});

test('laws: every world meets the constraints', () => {
  const T = DEFAULT_TUNING;
  for (const w of WORLDS) {
    for (const id of CORE) assert.ok(lawOf(w, id), `${w.seed} lacks ${id}`);
    const optional = w.laws.length - CORE.length;
    assert.ok(optional >= T['optional.min'] && optional <= T['optional.max'], `${w.seed}: ${optional} optional laws`);
    assert.ok(w.laws.filter((l) => l.contradictsFolk).length >= T['folk.minContradictions']);
    const early = w.laws.filter((l) => (l.id === 'tides' || l.id === 'veins') && l.contradictsFolk);
    assert.ok(early.length > 0, `${w.seed}: nothing to discover early`);
  }
});

test('laws: an optional law, when present, always differs from the common teaching', () => {
  for (const w of WORLDS) {
    for (const l of w.laws) if (!l.core && l.folk && !l.folk.startsWith('(') && !['comet', 'bonds'].includes(l.id)) assert.ok(l.contradictsFolk, `${w.seed}: ${l.id}`);
    // Absent optional laws are listed as "the teaching is true".
    assert.equal(asTaught(w).length + w.laws.length, LIBRARY.length);
  }
});

test('laws: the whole library and every major variant appears', () => {
  const seen = new Set();
  for (const w of WORLDS)
    for (const l of w.laws) {
      seen.add(l.id);
      for (const k of ['mode', 'goesTo', 'anchor', 'effect', 'fate', 'rule', 'carry', 'truth', 'level']) if (typeof l.params[k] === 'string') seen.add(`${l.id}.${l.params[k]}`);
    }
  for (const l of LIBRARY) assert.ok(seen.has(l.id), `never generated: ${l.id}`);
  for (const v of ['father', 'mother', 'stronger', 'alternating', 'grandparents']) assert.ok(seen.has(`inheritance.${v}`), v);
  for (const v of ['land', 'killer', 'kin', 'heaven']) assert.ok(seen.has(`essence.${v}`), v);
  for (const v of ['bloodline', 'worship', 'territory', 'vessel', 'relics']) assert.ok(seen.has(`anchors.${v}`), v);
});

test('laws: parameters are integers or strings only (deterministic on every device)', () => {
  const walk = (v, path) => {
    if (typeof v === 'number') assert.ok(Number.isInteger(v), `${path} = ${v}`);
    else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${path}[${i}]`));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, `${path}.${k}`);
    else assert.equal(typeof v, typeof v === 'boolean' ? 'boolean' : 'string', path);
  };
  for (const w of WORLDS) walk(w.laws, String(w.seed));
});

test('laws: every law can be described in plain words', () => {
  for (const w of WORLDS.slice(0, 100))
    for (const l of w.laws) {
      const text = describeLaw(l, w);
      assert.ok(text.length > 20 && !/undefined|NaN|\[object/.test(text), `${l.id}: ${text}`);
    }
});

test('laws: butterfly isolation, retuning one law leaves the others alone', () => {
  const T2 = { ...DEFAULT_TUNING, 'comet.periodMin': 50, 'comet.periodMax': 90 };
  let compared = 0;
  for (const seed of SEEDS.slice(0, 100)) {
    const a = generateLaws(seed);
    const b = generateLaws(seed, T2);
    if (a.attempt !== b.attempt) continue;
    compared++;
    for (const l of a.laws) if (l.id !== 'comet') assert.deepEqual(lawOf(b, l.id), l.params, `${seed}: ${l.id} moved`);
  }
  assert.ok(compared > 80);
});

// A hand-built world, so effects can be checked exactly.
function world(overrides = {}) {
  const base = generateLaws(1);
  const laws = base.laws.filter((l) => l.core).map((l) => ({ ...l, params: structuredClone(l.params) }));
  const teaching = structuredClone(base.teaching);
  const set = (id, params) => {
    const i = laws.findIndex((l) => l.id === id);
    if (i >= 0) laws[i].params = params;
    else laws.push({ id, params });
  };
  set('tides', { peaks: { ...ALMANAC }, strength: 3 });
  set('veins', { flipped: [] });
  set('capacity', { yang: 1, void: 0, scope: 'shared' });
  for (const [id, p] of Object.entries(overrides)) set(id, p);
  return { seed: 'test', teaching, laws };
}
const water = { roots: { water: 2 }, element: 'water', crossing: 'foundation', year: 0 };

test('effects: tides help at the true peak and hurt at the opposite term', () => {
  assert.equal(breakthroughEffects(world(), { ...water, term: ALMANAC.water }).parts.tide, 3);
  assert.equal(breakthroughEffects(world(), { ...water, term: (ALMANAC.water + 12) % 24 }).parts.tide, -3);
  assert.equal(breakthroughEffects(world(), { ...water, term: (ALMANAC.water + 5) % 24 }).parts.tide, 0);
  // A world where the almanac is wrong about Water: its "peak" gives nothing.
  const shifted = world({ tides: { peaks: { ...ALMANAC, water: 3 }, strength: 3 } });
  assert.equal(breakthroughEffects(shifted, { ...water, term: ALMANAC.water }).parts.tide, 0);
});

test('effects: the world\'s laws weigh more at each higher crossing', () => {
  const w = WORLDS.find((x) => lawOf(x, 'tides').strength === 3);
  const peak = lawOf(w, 'tides').peaks.water;
  const c = { roots: { water: 2 }, method: 'water' };
  const at = (crossing, term) => modifiers(applyLaws(w, c, { crossing, term, veinElement: 'water', recipe: null }));
  const gains = ['foundation', 'refinement', 'yangspirit', 'returnvoid'].map((x) => at(x, peak).total - at(x, (peak + 6) % 24).total);
  for (let i = 1; i < gains.length; i++) assert.ok(gains[i] > gains[i - 1], `knowing the peak is worth more higher up: ${gains}`);
  assert.equal(at('foundation', peak).parts.vein, 2, 'Foundation: the reference weights');
  assert.ok(at('refinement', peak).parts.vein > 2);
});

test('effects: veins follow the five phases unless the world flips them', () => {
  assert.equal(folkVein('metal', 'water'), 'matching');
  assert.equal(folkVein('earth', 'water'), 'opposed');
  assert.equal(folkVein('void', 'water'), 'neutral');
  assert.equal(breakthroughEffects(world(), { ...water, term: 0, veinElement: 'metal' }).vein, 'matching');
  const flipped = world({ veins: { flipped: [['metal', 'water']] } });
  assert.equal(breakthroughEffects(flipped, { ...water, term: 0, veinElement: 'metal' }).vein, 'opposed');
  assert.equal(breakthroughEffects(flipped, { ...water, element: 'ice', roots: { ice: 1 }, term: 0, veinElement: 'metal' }).vein, 'opposed');
});

test('effects: a wrong recipe weakens the elixir, the right one does not', () => {
  const plain = world();
  const classic = plain.teaching.recipes['Foundation Establishment'];
  // No elixir law: the classic recipe is right.
  assert.equal(breakthroughEffects(plain, { ...water, term: 0, recipe: classic }).elixirCap, 'superior');
  // An elixir law that swaps one herb: the classic recipe now loses potency.
  const truth = [classic[0], classic[1], 'Ember Pepper' === classic[2] ? 'Thunderroot' : 'Ember Pepper'].sort();
  const recipes = { ...plain.teaching.recipes, 'Foundation Establishment': truth };
  const w = world({ elixirs: { recipes } });
  assert.equal(breakthroughEffects(w, { ...water, term: 0, recipe: truth }).elixirCap, 'superior');
  assert.equal(breakthroughEffects(w, { ...water, term: 0, recipe: classic }).elixirCap, 'lesser');
  assert.equal(applyLaws(w, { roots: { water: 2 }, method: 'water', elixir: 'superior' }, { crossing: 'foundation', term: 0, recipe: classic }).elixir, 'lesser');
});

test('laws: a present elixir law is wrong by exactly one herb, in at least one recipe', () => {
  for (const w of WORLDS) {
    const e = lawOf(w, 'elixirs');
    if (!e) continue;
    let wrong = 0;
    for (const [x, truth] of Object.entries(e.recipes)) {
      const shared = truth.filter((h) => w.teaching.recipes[x].includes(h)).length;
      assert.ok(shared === 3 || shared === 2, `${w.seed} ${x}`);
      if (shared === 2) wrong++;
    }
    assert.ok(wrong >= 1);
  }
});

test('effects: room at the top, and the five-phase exception', () => {
  const s = { ...water, crossing: 'yangspirit', term: 0 };
  assert.equal(breakthroughEffects(world(), { ...s, occupants: 0 }).noRoom, false);
  assert.equal(breakthroughEffects(world(), { ...s, occupants: 1 }).noRoom, true);
  const five = { metal: 1, wood: 1, water: 1, fire: 1, earth: 1 };
  const unbounded = world({ fivePhase: { fate: 'unbounded' } });
  assert.equal(breakthroughEffects(unbounded, { ...s, roots: five, occupants: 1 }).noRoom, false);
  assert.equal(breakthroughEffects(world(), { ...s, roots: five, occupants: 1 }).noRoom, true);
});

test('effects: Void-Light and five-phase laws reach the breakthrough rule', () => {
  const s = { crossing: 'foundation', term: 0 };
  const vl = { roots: { void: 1, light: 1 }, method: 'void' };
  assert.equal(applyLaws(world(), vl, s).voidLight, 'always clash');
  assert.equal(applyLaws(world({ voidLight: { rule: 'balanced is strong' } }), vl, s).voidLight, 'balanced is strong');
  const five = { roots: { metal: 1, wood: 1, water: 1, fire: 1, earth: 1 }, method: 'fire', elixir: 'blood', heartDemons: 40 };
  const unshakable = applyLaws(world({ fivePhase: { fate: 'unshakable' } }), five, s);
  assert.equal(distribution(unshakable, 'foundation').deviated, 0);
  assert.ok(distribution(applyLaws(world(), five, s), 'foundation').deviated > 0);
});

test('effects: company, sorrow and graves follow the world, not the classics', () => {
  const s = { ...water, term: 5, protector: 'metal' };
  assert.equal(breakthroughEffects(world({ bonds: { rule: 'solitude' } }), s).parts.bonds, -DEFAULT_TUNING['effect.solitude']);
  assert.equal(breakthroughEffects(world({ bonds: { rule: 'generating protector' } }), s).parts.bonds, DEFAULT_TUNING['effect.generatingProtector']);
  assert.equal(breakthroughEffects(world({ inversion: { pairs: [['water', 'grief']] } }), { ...s, emotion: 'grief' }).parts.inversion, DEFAULT_TUNING['effect.inversion']);
  assert.equal(breakthroughEffects(world({ graves: { favoured: ['fire', 'void'], harmed: ['ice', 'water'] } }), { ...s, deathGround: true }).parts.graves, -DEFAULT_TUNING['effect.graves']);
});

test('effects: the same textbook attempt has different odds in different worlds', () => {
  const deaths = new Set();
  for (const w of WORLDS.slice(0, 40)) {
    const s = { crossing: 'foundation', term: 21, year: 0, veinElement: 'metal', recipe: w.teaching.recipes['Foundation Establishment'] };
    deaths.add(Math.round(distribution(applyLaws(w, { roots: { water: 2 }, method: 'water' }, s), 'foundation').death));
  }
  assert.ok(deaths.size >= 5, `only ${[...deaths]}`);
});
