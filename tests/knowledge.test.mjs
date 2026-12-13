import test from 'node:test';
import assert from 'node:assert/strict';
import { generateLaws, ALMANAC, ELEMENTS, veinRelation } from '../tools/laws.mjs';
import { newLedger, read, add, absorb, feeling, folkTides, folkVeinLedger, observeTide, observeVein, chooseVein, buildArchive, live, sampleCast, INHERITANCE, VEIN, DEFAULT_TUNING } from '../tools/knowledge.mjs';

const termError = (a, b) => Math.min((a - b + 24) % 24, (b - a + 24) % 24);
const peaksOf = (w) => w.laws.find((l) => l.id === 'tides').params.peaks;

// Worlds where some element's almanac peak is wrong, with that element.
const SHIFTED = [];
for (let s = 0; SHIFTED.length < 40; s++) {
  const w = generateLaws(s);
  const P = peaksOf(w);
  const el = Object.keys(P).find((e) => P[e] !== ALMANAC[e]);
  if (el) SHIFTED.push({ w, el, peak: P[el] });
}

test('ledger: reading, support against the best rival, absorbing a share of an archive', () => {
  const l = newLedger(5);
  assert.deepEqual(read(l), { answer: 0, best: 0, rival: 0, support: 0, weight: 0 });
  add(l, 2, 30, 'taught');
  assert.equal(read(l).answer, 2);
  assert.equal(read(l).support, 100, 'no rival at all');
  add(l, 4, 30, 'observed');
  assert.equal(read(l).support, 50, 'a tie');
  const big = newLedger(5);
  add(big, 1, 10000, 'observed');
  const reader = newLedger(5);
  absorb(reader, big, 6);
  assert.equal(reader.w[1], 600);
  assert.equal(reader.from.records, 600);
});

test('ledger: how sure someone feels grows with the weight of evidence, not with the share alone', () => {
  const sure = (n) => {
    const l = newLedger(5);
    add(l, 0, 10 * n * 3, 'observed');
    add(l, 1, 10 * n, 'observed');
    return feeling(l).sure;
  };
  // Always three to one, but more evidence makes it count for more.
  assert.equal(sure(1), 'a hunch');
  assert.equal(sure(4), 'fairly sure');
  assert.equal(sure(9), 'convinced');
});

test('ledger: zeal makes people discount evidence against what they already believe', () => {
  const run = (zeal) => {
    const l = newLedger(24, 1);
    add(l, 21, 100, 'taught');
    for (let i = 0; i < 15; i++) add(l, 9, 10, 'observed', zeal);
    return read(l).answer;
  };
  assert.equal(run(0), 9, 'the open-minded change their minds');
  assert.equal(run(90), 21, 'the zealous do not');
});

test('knowledge: realm grants nothing by itself', () => {
  const { w, el } = SHIFTED[0];
  const b = live(w, { id: 'idle', element: el, zeal: 50, history: [['yangspirit', 0]] });
  assert.equal(read(b.tides).answer, ALMANAC[el], 'a True Lord who never paid attention believes the almanac');
  assert.equal(INHERITANCE[read(b.inheritance).answer], 'father');
  assert.equal(feeling(b.tides).mostly, 'taught');
});

test('knowledge: sharper senses learn faster from the same years', () => {
  const rate = (realm) => {
    let ok = 0;
    for (const { w, el, peak } of SHIFTED) if (termError(read(live(w, { id: 'x', element: el, zeal: 30, history: [[realm, 60]] }).tides).answer, peak) <= 1) ok++;
    return ok;
  };
  const qi = rate('qi');
  const fo = rate('foundation');
  const re = rate('refinement');
  assert.ok(qi <= fo && fo <= re && qi < re, `${qi} ${fo} ${re}`);
});

test('knowledge: situation beats realm (an inner disciple of a careful sect outknows a lone Foundation rogue)', () => {
  let inner = 0;
  let rogue = 0;
  let lotus = 0;
  for (const { w, el, peak } of SHIFTED) {
    const cast = Object.fromEntries(sampleCast(w, el).map((p) => [p.id, p]));
    if (termError(read(cast.inner.beliefs.tides).answer, peak) <= 1) inner++;
    if (termError(read(cast.rogue.beliefs.tides).answer, peak) <= 1) rogue++;
    if (termError(read(cast.lotus.beliefs.tides).answer, peak) <= 1) lotus++;
  }
  const pct = (x) => Math.round((100 * x) / SHIFTED.length);
  assert.ok(pct(inner) >= 80, `inner ${pct(inner)}%`);
  assert.ok(pct(rogue) <= 50, `rogue ${pct(rogue)}%`);
  assert.ok(pct(lotus) <= 30, `a zealous sect stays wrong: ${pct(lotus)}%`);
});

test('knowledge: many recorded births reveal inheritance; a handful do not', () => {
  let archive = 0;
  let few = 0;
  let n = 0;
  for (let s = 0; n < 40; s++) {
    const w = generateLaws(s);
    const mode = w.laws.find((l) => l.id === 'inheritance').params.mode;
    if (mode === 'father') continue;
    n++;
    const cast = Object.fromEntries(sampleCast(w).map((p) => [p.id, p]));
    if (INHERITANCE[read(cast.inner.beliefs.inheritance).answer] === mode) archive++;
    if (INHERITANCE[read(cast.rogue.beliefs.inheritance).answer] === mode) few++;
  }
  assert.ok(archive >= 34, `archive ${archive}/40`);
  assert.ok(few <= 8, `a few births ${few}/40`);
});

test('knowledge: people can be convinced and wrong', () => {
  let convincedWrong = 0;
  for (const { w, el, peak } of SHIFTED) {
    const youth = feeling(folkTides(el));
    if (youth.sure === 'convinced' && termError(youth.answer, peak) > 1) convincedWrong++;
  }
  assert.ok(convincedWrong > 0);
});

test('knowledge: deterministic per person, different between people', () => {
  const { w, el } = SHIFTED[1];
  const p = (id) => ({ id, element: el, zeal: 40, history: [['qi', 20]] });
  assert.deepEqual(live(w, p('a')), live(w, p('a')));
  const seen = new Set();
  for (let i = 0; i < 20; i++) {
    const l = folkTides(el);
    observeTide(l, w, { id: `p${i}`, realm: 'qi' }, el, 0);
    seen.add(l.w.findIndex((x, j) => x > 0 && j !== ALMANAC[el]));
  }
  assert.ok(seen.size >= 4, `${seen.size}`);
});

test('knowledge: a vein is felt truly more often at higher realms; people sit on the vein they believe best', () => {
  const w = generateLaws('Crimson Winter');
  const rate = (realm) => {
    let ok = 0;
    for (let y = 0; y < 400; y++) {
      const l = newLedger(VEIN.length);
      observeVein(l, w, { id: 'v', realm }, 'metal', 'water', y);
      if (VEIN[read(l).answer] === veinRelation(w, 'metal', 'water')) ok++;
    }
    return ok;
  };
  assert.ok(rate('qi') < rate('refinement'), `${rate('qi')} ${rate('refinement')}`);
  const ledgers = { earth: folkVeinLedger('earth', 'water'), wood: folkVeinLedger('wood', 'water'), metal: folkVeinLedger('metal', 'water') };
  assert.equal(chooseVein(ledgers, ['earth', 'wood', 'metal']), 'metal', 'everyone is taught that Metal feeds Water');
  assert.equal(chooseVein(ledgers, ['earth', 'wood']), 'wood', 'and that Earth starves it');
});

test('knowledge: members of bigger, older lineages are sure more often (and the zealous are sure, not right)', () => {
  let sect = 0;
  let family = 0;
  let rogue = 0;
  let lotusSure = 0;
  let lotusRight = 0;
  for (const { w, el, peak } of SHIFTED) {
    const cast = Object.fromEntries(sampleCast(w, el).map((p) => [p.id, p]));
    if (feeling(cast.inner.beliefs.tides).sure === 'convinced') sect++;
    if (feeling(cast.elder.beliefs.tides).sure === 'convinced') family++;
    if (feeling(cast.rogue.beliefs.tides).sure === 'convinced') rogue++;
    if (feeling(cast.lotus.beliefs.tides).sure === 'convinced') lotusSure++;
    if (termError(read(cast.lotus.beliefs.tides).answer, peak) <= 1) lotusRight++;
  }
  assert.ok(sect >= 36, `inner disciple convinced ${sect}/40`);
  assert.ok(sect > family && family >= rogue, `sect ${sect}, family ${family}, rogue ${rogue}`);
  assert.ok(lotusSure >= 36 && lotusRight <= 12, `zealous sect: convinced ${lotusSure}/40, right ${lotusRight}/40`);
});

test('knowledge: an archive is only as good as what its members saw', () => {
  const { w, el, peak } = SHIFTED[2];
  const small = buildArchive(w, { id: 's', years: 3, zeal: 20, birthsPerYear: 0, members: [{ realm: 'qi', count: 1 }] }, el);
  const great = buildArchive(w, { id: 'g', years: 300, zeal: 20, birthsPerYear: 0, members: [{ realm: 'foundation', count: 6 }] }, el);
  assert.equal(read(small.tides).answer, ALMANAC[el], 'three years of one disciple do not overturn the almanac');
  assert.ok(termError(read(great.tides).answer, peak) <= 1, 'three centuries of six Foundation members do');
});

test('knowledge: tuning thresholds are ordered', () => {
  const T = DEFAULT_TUNING;
  assert.ok(T['feel.hunchZ'] < T['feel.fairlyZ'] && T['feel.fairlyZ'] < T['feel.convincedZ']);
  const order = ['mortal', 'body', 'qi', 'foundation', 'refinement', 'yangspirit', 'returnvoid', 'union'];
  for (let i = 1; i < order.length; i++) {
    assert.ok(T[`senses.${order[i]}`] <= T[`senses.${order[i - 1]}`], `senses sharpen with realm (${order[i]})`);
    assert.ok(T[`veinSense.${order[i]}`] >= T[`veinSense.${order[i - 1]}`], `veins are felt better with realm (${order[i]})`);
  }
});
