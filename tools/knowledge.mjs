// Knowledge as evidence (docs/03 §6).
//
// Nobody is handed the truth, at any realm. Every notable, and every faction's
// archive, holds LEDGERS: integer weights over the possible answers to one
// question ("when does Water peak?", "which parent passes on roots?").
// Evidence adds weight:
//   taught    - what everyone grows up believing; what a master or sect says
//   observed  - what they noticed themselves, through senses that sharpen
//               with realm (less noise, never a gate, never certainty)
//   records   - what they absorbed from an archive they were allowed to read
// Beliefs, and how sure someone feels, are read off the ledger. Zeal makes
// people discount evidence against what they already believe, so zealous
// sects can stay wrong for centuries. What a person knows therefore comes from
// their situation: an inner disciple who reads a great sect's archive can know
// more than a rogue Foundation cultivator who learned alone.
//
//   node tools/knowledge.mjs            -> seven people in "Crimson Winter"
//   node tools/knowledge.mjs "Seed"     -> the same people in another world

import { readFileSync } from 'node:fs';
import { cursor } from './rng.mjs';
import { ELEMENTS, ALMANAC, SOLAR_TERMS } from './laws.mjs';

const TUNING_FILE = JSON.parse(readFileSync(new URL('../data/tuning/knowledge.json', import.meta.url), 'utf8'));
export const DEFAULT_TUNING = Object.fromEntries(Object.entries(TUNING_FILE.params).map(([id, p]) => [id, p.value]));

export const REALMS = ['mortal', 'body', 'qi', 'foundation', 'refinement', 'yangspirit', 'returnvoid', 'union'];
export const INHERITANCE = ['father', 'mother', 'stronger', 'alternating', 'grandparents'];
const lawOf = (world, id) => world.laws.find((l) => l.id === id)?.params;

// ------------------------------------------------------------------ ledgers

/** n possible answers; window > 0 for circular answers such as solar terms. */
export function newLedger(n, window = 0) {
  return { w: new Array(n).fill(0), window, from: { taught: 0, observed: 0, records: 0 } };
}

const near = (ledger, i, j, span) => {
  const n = ledger.w.length;
  return Math.min((i - j + n) % n, (j - i + n) % n) <= span;
};

/**
 * The best-supported answer; support = how strongly it beats its best rival
 * (50 = a tie, 100 = no rival at all); weight = all evidence held.
 */
export function read(ledger) {
  const { w, window } = ledger;
  const n = w.length;
  const sums = w.map((_, i) => {
    let s = 0;
    for (let d = -window; d <= window; d++) s += w[window ? (i + d + n) % n : i];
    return s;
  });
  let answer = 0;
  // Ties go to the answer with the most direct evidence, then the earliest.
  for (let i = 1; i < n; i++) if (sums[i] > sums[answer] || (sums[i] === sums[answer] && w[i] > w[answer])) answer = i;
  let rival = 0;
  for (let i = 0; i < n; i++) if (!near(ledger, i, answer, 2 * window) && sums[i] > rival) rival = sums[i];
  let total = 0;
  for (const x of w) total += x;
  const best = sums[answer];
  return { answer, support: best ? Math.floor((best * 100) / (best + rival)) : 0, weight: total };
}

const agrees = (ledger, i, answer) => near(ledger, i, answer, ledger.window);

/**
 * Plain evidence: teaching, or one observation. Zeal discounts what contradicts
 * the current belief, by zeal² / 100 percent: the prudent barely discount, zealots
 * discard most of it.
 */
export function add(ledger, answers, weight, source, zeal = 0) {
  const list = Array.isArray(answers) ? answers : [answers];
  const cur = read(ledger);
  const against = cur.weight > 0 && !list.some((i) => agrees(ledger, i, cur.answer));
  const w = against ? Math.floor((weight * (10000 - zeal * zeal)) / 10000) : weight;
  for (const i of list) ledger.w[i] += w;
  ledger.from[source] += w * list.length;
}

/** Absorb someone else's evidence (an archive, a master's experience), scaled to at most `cap`. */
export function absorb(ledger, source, cap, kind = 'records') {
  let total = 0;
  for (const x of source.w) total += x;
  if (!total) return;
  for (let i = 0; i < ledger.w.length; i++) {
    const w = Math.floor((source.w[i] * Math.min(cap, total)) / total);
    ledger.w[i] += w;
    ledger.from[kind] += w;
  }
}

/** How sure the holder feels, and where most of their evidence came from. */
export function feeling(ledger, T = DEFAULT_TUNING) {
  const r = read(ledger);
  const sure = r.support >= T['feel.convinced'] ? 'convinced' : r.support >= T['feel.fairly'] ? 'fairly sure' : r.support >= T['feel.hunch'] ? 'a hunch' : 'unsure';
  const [mostly] = Object.entries(ledger.from).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0];
  return { ...r, sure, mostly };
}

// --------------------------------------------------------------- evidence

/** What everyone grows up believing (the almanac, the father's line). */
export function folkTides(element, T = DEFAULT_TUNING) {
  const l = newLedger(24, 1);
  add(l, ALMANAC[element], T['weight.folk'], 'taught');
  return l;
}
export function folkInheritance(T = DEFAULT_TUNING) {
  const l = newLedger(INHERITANCE.length);
  add(l, 0, T['weight.folk'], 'taught');
  return l;
}

/**
 * One year of cultivating an element: the season it went best, as the cultivator
 * perceived it. Noise is the sum of two draws within ±senses, so it clusters
 * around the true peak; higher realms perceive more sharply.
 */
export function observeTide(ledger, world, who, element, year, T = DEFAULT_TUNING) {
  const s = T[`senses.${who.realm}`];
  const c = cursor(world.seed, 'OBSERVE/tide', who.id, element, year);
  const seen = (lawOf(world, 'tides').peaks[element] + c.range(-s, s) + c.range(-s, s) + 48) % 24;
  add(ledger, seen, T['weight.observation'], 'observed', who.zeal ?? 0);
}

/** A birth, as the world's true inheritance law makes it. Some children defy any rule (noise). */
export function makeBirth(world, T = DEFAULT_TUNING, ...key) {
  const c = cursor(world.seed, 'BIRTH', ...key);
  const [f, m, g1, g2] = c.shuffle(ELEMENTS).slice(0, 4);
  const fc = c.range(1, 3);
  const mc = c.range(1, 3);
  const order = c.range(1, 4);
  const mode = lawOf(world, 'inheritance').mode;
  let child;
  if (c.chance(T['birth.noise'])) child = c.pick(ELEMENTS);
  else if (mode === 'father') child = f;
  else if (mode === 'mother') child = m;
  else if (mode === 'stronger') child = fc > mc ? f : mc > fc ? m : c.pick([f, m]);
  else if (mode === 'alternating') child = order % 2 ? f : m;
  else child = c.pick([g1, g2]);
  return { father: f, mother: m, fatherRoots: fc, motherRoots: mc, order, grandparents: [g1, g2], child };
}

/** Which inheritance rules a birth is consistent with: each gets weight. */
export function consistentWith(b) {
  const out = [];
  if (b.child === b.father) out.push(0);
  if (b.child === b.mother) out.push(1);
  const stronger = b.fatherRoots > b.motherRoots ? [b.father] : b.motherRoots > b.fatherRoots ? [b.mother] : [b.father, b.mother];
  if (stronger.includes(b.child)) out.push(2);
  if (b.child === (b.order % 2 ? b.father : b.mother)) out.push(3);
  if (b.grandparents.includes(b.child)) out.push(4);
  return out;
}

export function observeBirth(ledger, birth, zeal, source = 'observed', T = DEFAULT_TUNING) {
  const set = consistentWith(birth);
  if (set.length) add(ledger, set, T['weight.birth'], source, zeal);
}

// --------------------------------------------------------- lives and archives

/**
 * A faction archive built over `years` by a registrar and archivist:
 * members report each year's best season, and births are recorded.
 * members: [{ realm, count }]
 */
export function buildArchive(world, faction, element, T = DEFAULT_TUNING) {
  const tides = folkTides(element, T);
  const inheritance = folkInheritance(T);
  for (let y = 0; y < faction.years; y++) {
    let k = 0;
    for (const { realm, count } of faction.members)
      for (let i = 0; i < count; i++) observeTide(tides, world, { id: `${faction.id}/${k++}`, realm, zeal: faction.zeal }, element, y, T);
    for (let b = 0; b < faction.birthsPerYear; b++) observeBirth(inheritance, makeBirth(world, T, faction.id, y, b), faction.zeal, 'records', T);
  }
  return { tides, inheritance };
}

/**
 * A person's beliefs about their element's tide and about inheritance.
 * p: { id, element, zeal, history: [[realm, years], ...], births, lecture: archive, reads: archive }
 */
export function live(world, p, T = DEFAULT_TUNING) {
  const tides = folkTides(p.element, T);
  const inheritance = folkInheritance(T);
  if (p.lecture) {
    add(tides, read(p.lecture.tides).answer, T['weight.lecture'], 'taught');
    add(inheritance, read(p.lecture.inheritance).answer, T['weight.lecture'], 'taught');
  }
  if (p.reads) {
    absorb(tides, p.reads.tides, T['absorb.records']);
    absorb(inheritance, p.reads.inheritance, T['absorb.records']);
  }
  let year = 0;
  for (const [realm, years] of p.history) for (let i = 0; i < years; i++) observeTide(tides, world, { id: p.id, realm, zeal: p.zeal }, p.element, year++, T);
  for (let b = 0; b < (p.births ?? 0); b++) observeBirth(inheritance, makeBirth(world, T, p.id, b), p.zeal, 'observed', T);
  return { tides, inheritance };
}

/** The cast of the docs/03 §6.1 example. */
export function sampleCast(world, element = 'water') {
  const azure = buildArchive(world, { id: 'Azure Gate', years: 300, zeal: 20, birthsPerYear: 2, members: [{ realm: 'qi', count: 8 }, { realm: 'foundation', count: 3 }, { realm: 'refinement', count: 1 }] }, element);
  const lotus = buildArchive(world, { id: 'Red Lotus', years: 300, zeal: 85, birthsPerYear: 2, members: [{ realm: 'qi', count: 8 }, { realm: 'foundation', count: 3 }, { realm: 'refinement', count: 1 }] }, element);
  return [
    { who: 'Village youth', realm: 'Body Constitution', id: 'youth', element, zeal: 50, history: [['body', 6]], births: 2 },
    { who: 'Rogue cultivator, alone', realm: 'Foundation', id: 'rogue', element, zeal: 50, history: [['qi', 25], ['foundation', 15]], births: 8 },
    { who: 'Elder of a small family (basic records)', realm: 'Foundation', id: 'elder', element, zeal: 50, history: [['qi', 30], ['foundation', 30]], births: 20 },
    { who: 'Outer disciple, Azure Gate (hears lectures)', realm: 'Qi Condensation', id: 'outer', element, zeal: 40, history: [['qi', 8]], lecture: azure },
    { who: 'Inner disciple, Azure Gate (lectures and the archive)', realm: 'Qi Condensation', id: 'inner', element, zeal: 40, history: [['qi', 8]], lecture: azure, reads: azure },
    { who: 'Inner disciple, Red Lotus Temple (a zealous sect)', realm: 'Qi Condensation', id: 'lotus', element, zeal: 80, history: [['qi', 8]], lecture: lotus, reads: lotus },
    { who: 'Hermit True Lord, 700 years alone', realm: 'Yang Spirit', id: 'hermit', element, zeal: 30, history: [['qi', 30], ['foundation', 80], ['refinement', 200], ['yangspirit', 400]], births: 40 },
  ].map((p) => ({ ...p, beliefs: live(world, p) }));
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop());
if (isMain) {
  const { generateLaws } = await import('./laws.mjs');
  const seedArg = process.argv[2] ?? 'Crimson Winter';
  const world = generateLaws(/^\d+$/.test(seedArg) ? Number(seedArg) : seedArg);
  const cast = sampleCast(world);
  console.log(`\n### What seven people believe in "${seedArg}" (all have Water roots)\n`);
  console.log('| Person | Realm | Water peaks at | How sure (support) · mostly from | Roots pass through | How sure (support) · mostly from |');
  console.log('|---|---|---|---|---|---|');
  for (const p of cast) {
    const t = feeling(p.beliefs.tides);
    const h = feeling(p.beliefs.inheritance);
    console.log(`| ${p.who} | ${p.realm} | ${SOLAR_TERMS[t.answer]} | ${t.sure} (${t.support}%) · ${t.mostly} | ${INHERITANCE[h.answer]} | ${h.sure} (${h.support}%) · ${h.mostly} |`);
  }
  console.log(`| *Truth (never shown)* | | *${SOLAR_TERMS[lawOf(world, 'tides').peaks.water]}* | | *${lawOf(world, 'inheritance').mode}* | |`);
  console.log(`\nThe almanac says Water peaks at ${SOLAR_TERMS[ALMANAC.water]}; everyone is taught the father's line.`);
}
