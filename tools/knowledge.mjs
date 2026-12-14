// Knowledge as evidence (docs/03 §6).
//
// Nobody is handed the truth, at any realm. Every notable, and every faction's
// archive, holds LEDGERS: integer weights over the possible answers to one
// question ("when does Water peak?", "does a Metal vein feed a Water
// cultivator?", "which parent passes on roots?"). Evidence adds weight:
//   taught    - what someone grew up believing (the village almanac, or their
//               lineage's doctrine); what a master or sect says
//   observed  - what they noticed themselves, through senses that sharpen
//               with realm (less noise; never a gate, never certainty)
//   records   - evidence absorbed from an archive they were allowed to read
// Beliefs, and how sure someone feels, are read off the ledger. Certainty
// grows with the weight of evidence, so members of old, large lineages are
// sure more often. Zeal discounts evidence against what someone already
// believes, so zealous sects can stay wrong for centuries.
//
//   node tools/knowledge.mjs            -> seven people in "Crimson Winter"
//   node tools/knowledge.mjs "Seed"     -> the same people in another world

import { withOverrides } from './tuning-overrides.mjs';
import { cursor } from './rng.mjs';
import { ELEMENTS, ALMANAC, SOLAR_TERMS, folkVein, veinRelation } from './laws.mjs';

import KNOWLEDGE_FILE from '../data/tuning/knowledge.json' with { type: 'json' };

const TUNING_FILE = withOverrides('knowledge', KNOWLEDGE_FILE);
export const DEFAULT_TUNING = Object.fromEntries(Object.entries(TUNING_FILE.params).map(([id, p]) => [id, p.value]));

export const REALMS = ['mortal', 'body', 'qi', 'foundation', 'refinement', 'yangspirit', 'returnvoid', 'union'];
export const INHERITANCE = ['father', 'mother', 'stronger', 'alternating', 'grandparents'];
export const VEIN = ['matching', 'neutral', 'opposed']; // feeds, neutral, starves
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
  // Ties go to the answer with the most direct evidence, then the earliest.
  let answer = 0;
  for (let i = 1; i < n; i++) if (sums[i] > sums[answer] || (sums[i] === sums[answer] && w[i] > w[answer])) answer = i;
  let rival = 0;
  for (let i = 0; i < n; i++) if (!near(ledger, i, answer, 2 * window) && sums[i] > rival) rival = sums[i];
  let total = 0;
  for (const x of w) total += x;
  const best = sums[answer];
  return { answer, best, rival, support: best ? Math.floor((best * 100) / (best + rival)) : 0, weight: total };
}

const agrees = (ledger, i, answer) => near(ledger, i, answer, ledger.window);

/**
 * The answer `read` gives, without the rest of it: the windowed sums kept as a running sum,
 * nothing allocated.
 */
export function answerOf(ledger) {
  const { w, window } = ledger;
  const n = w.length;
  let s = 0;
  for (let d = -window; d <= window; d++) s += w[((d % n) + n) % n];
  let answer = 0;
  let best = s;
  // Moving one step: the answer `window` ahead comes in, the one `window + 1` behind goes out.
  let enter = window % n;
  let leave = (((-window - 1) % n) + n) % n;
  for (let i = 1; i < n; i++) {
    if (++enter === n) enter = 0;
    if (++leave === n) leave = 0;
    s += w[enter] - w[leave];
    // Ties go to the answer with the most direct evidence, then the earliest (as in read).
    if (s > best || (s === best && w[i] > w[answer])) {
      answer = i;
      best = s;
    }
  }
  return answer;
}

/**
 * Plain evidence: teaching, or one observation. Zeal discounts what contradicts
 * the current belief, by zeal² / 100 percent: the prudent barely discount, zealots
 * discard most of it.
 */
export function add(ledger, answers, weight, source, zeal = 0) {
  const list = Array.isArray(answers) ? answers : [answers];
  let total = 0;
  for (const x of ledger.w) total += x;
  const cur = total > 0 ? answerOf(ledger) : -1; // with no evidence at all, nothing contradicts it
  let against = cur >= 0;
  for (let k = 0; against && k < list.length; k++) if (agrees(ledger, list[k], cur)) against = false;
  const w = against ? Math.floor((weight * (10000 - zeal * zeal)) / 10000) : weight;
  for (const i of list) ledger.w[i] += w;
  ledger.from[source] += w * list.length;
}

/** Absorb someone else's evidence (an archive, a master's experience): `share` percent of it. */
export function absorb(ledger, source, share, kind = 'records') {
  for (let i = 0; i < ledger.w.length; i++) {
    const w = Math.floor((source.w[i] * share) / 100);
    ledger.w[i] += w;
    ledger.from[kind] += w;
  }
}

/** A new ledger holding what someone grows up believing: one answer, at the weight of upbringing. */
export function raisedOn(n, window, answer, T = DEFAULT_TUNING) {
  const l = newLedger(n, window);
  add(l, answer, T['weight.folk'], 'taught');
  return l;
}

/**
 * How sure the holder feels, and where most of their evidence came from.
 * Sureness is how many "observations' worth" the best answer leads its rival
 * by, against the noise expected from that much evidence: z = (best - rival) /
 * sqrt(unit * (best + rival)). Compared in squares, so no square roots.
 */
export function feeling(ledger, T = DEFAULT_TUNING) {
  const r = read(ledger);
  const lead = r.best - r.rival;
  const noise = T['weight.observation'] * (r.best + r.rival);
  const atLeast = (z) => lead > 0 && lead * lead >= z * z * noise;
  const sure = atLeast(T['feel.convincedZ']) ? 'convinced' : atLeast(T['feel.fairlyZ']) ? 'fairly sure' : atLeast(T['feel.hunchZ']) ? 'a hunch' : 'unsure';
  const [mostly] = Object.entries(ledger.from).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0];
  return { ...r, sure, mostly };
}

// --------------------------------------------------------------- evidence

/** What everyone outside a lineage grows up believing. */
export const folkTides = (element, T = DEFAULT_TUNING) => raisedOn(24, 1, ALMANAC[element], T);
export const folkInheritance = (T = DEFAULT_TUNING) => raisedOn(INHERITANCE.length, 0, 0, T);
export const folkVeinLedger = (veinElement, element, T = DEFAULT_TUNING) => raisedOn(VEIN.length, 0, VEIN.indexOf(folkVein(veinElement, element)), T);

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

/** One year of cultivating above a vein: whether it seemed to feed, ignore or starve them. */
export function observeVein(ledger, world, who, veinElement, element, year, T = DEFAULT_TUNING) {
  const c = cursor(world.seed, 'OBSERVE/vein', who.id, veinElement, element, year);
  const truth = VEIN.indexOf(veinRelation(world, veinElement, element));
  const seen = c.chance(T[`veinSense.${who.realm}`]) ? truth : c.below(VEIN.length);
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
 * A lineage's archive, kept by its registrar and archivist over `years`.
 * Each year every member reports the season their cultivation went best and how
 * the vein they sat on treated them (members rotate through the lineage's
 * veins), and births are recorded. Bigger, older lineages with higher-realm
 * members and more veins accumulate more, and better, evidence.
 * faction: { id, years, zeal, birthsPerYear, members: [{ realm, count }], veins: [element, ...] }
 */
export function buildArchive(world, faction, element, T = DEFAULT_TUNING) {
  const tides = folkTides(element, T);
  const inheritance = folkInheritance(T);
  const veins = Object.fromEntries((faction.veins ?? []).map((v) => [v, folkVeinLedger(v, element, T)]));
  const held = faction.veins ?? [];
  for (let y = 0; y < faction.years; y++) {
    let k = 0;
    for (const { realm, count } of faction.members)
      for (let i = 0; i < count; i++) {
        const who = { id: `${faction.id}/${k}`, realm, zeal: faction.zeal };
        observeTide(tides, world, who, element, y, T);
        if (held.length) {
          const v = held[(k + y) % held.length];
          observeVein(veins[v], world, who, v, element, y, T);
        }
        k++;
      }
    for (let b = 0; b < faction.birthsPerYear; b++) observeBirth(inheritance, makeBirth(world, T, faction.id, y, b), faction.zeal, 'records', T);
  }
  return { id: faction.id, tides, inheritance, veins };
}

/** The vein someone would choose among those open to them: the one they believe feeds them best. */
export function chooseVein(veinLedgers, open) {
  let best = open[0];
  let bestAnswer = answerOf(veinLedgers[best]);
  for (const v of open) {
    const a = answerOf(veinLedgers[v]);
    if (a < bestAnswer) {
      best = v;
      bestAnswer = a;
    }
  }
  return best;
}

/**
 * A person's beliefs, grown from their situation.
 * p: {
 *   id, element, zeal,
 *   history: [[realm, years], ...]   // years of cultivation at each realm, in order
 *   lineage: archive | undefined      // raised in a lineage: grow up on its doctrine
 *   access: 'outer' | 'inner'         // outer hears lectures; inner also reads the archive
 *   veins: [element, ...]             // veins open to them; they cultivate on the one they believe best
 *   births                            // births they witnessed with known roots
 * }
 */
export function live(world, p, T = DEFAULT_TUNING) {
  const L = p.lineage;
  const upbringing = (archiveLedger, folk) => (archiveLedger ? raisedOn(folk.w.length, folk.window, read(archiveLedger).answer, T) : folk);
  const tides = upbringing(L?.tides, folkTides(p.element, T));
  const inheritance = upbringing(L?.inheritance, folkInheritance(T));
  const open = p.veins ?? [];
  const veins = Object.fromEntries(open.map((v) => [v, upbringing(L?.veins?.[v], folkVeinLedger(v, p.element, T))]));
  const learn = (mine, theirs) => {
    if (!theirs) return;
    add(mine, read(theirs).answer, T['weight.lecture'], 'taught');
    if (p.access === 'inner') absorb(mine, theirs, T['absorb.share']);
  };
  if (L && p.access) {
    learn(tides, L.tides);
    learn(inheritance, L.inheritance);
    for (const v of open) learn(veins[v], L.veins?.[v]);
  }
  let year = 0;
  let sitsOn = open.length ? chooseVein(veins, open) : null;
  for (const [realm, years] of p.history) {
    if (open.length) sitsOn = chooseVein(veins, open); // reconsider at each new realm
    for (let i = 0; i < years; i++) {
      const who = { id: p.id, realm, zeal: p.zeal };
      observeTide(tides, world, who, p.element, year, T);
      if (sitsOn) observeVein(veins[sitsOn], world, who, sitsOn, p.element, year, T);
      year++;
    }
  }
  for (let b = 0; b < (p.births ?? 0); b++) observeBirth(inheritance, makeBirth(world, T, p.id, b), p.zeal, 'observed', T);
  return { tides, inheritance, veins, sitsOn: open.length ? chooseVein(veins, open) : null };
}

/** The cast of the docs/03 §6.1 example. */
export function sampleCast(world, element = 'water', T = DEFAULT_TUNING) {
  const members = [{ realm: 'qi', count: 8 }, { realm: 'foundation', count: 3 }, { realm: 'refinement', count: 1 }];
  const azure = buildArchive(world, { id: 'Azure Gate', years: 300, zeal: 20, birthsPerYear: 2, members }, element, T);
  const lotus = buildArchive(world, { id: 'Red Lotus', years: 300, zeal: 85, birthsPerYear: 2, members }, element, T);
  const family = buildArchive(world, { id: 'Small family', years: 60, zeal: 50, birthsPerYear: 0, members: [{ realm: 'qi', count: 2 }] }, element, T);
  return [
    { who: 'Village youth', realm: 'Body Constitution', id: 'youth', element, zeal: 50, history: [['body', 6]], births: 2 },
    { who: 'Rogue cultivator, 40 years alone', realm: 'Foundation', id: 'rogue', element, zeal: 50, history: [['qi', 25], ['foundation', 15]], births: 8 },
    { who: 'Elder of a small family (basic records)', realm: 'Foundation', id: 'elder', element, zeal: 50, history: [['qi', 30], ['foundation', 30]], births: 20, lineage: family },
    { who: 'Outer disciple, Azure Gate (hears lectures)', realm: 'Qi Condensation', id: 'outer', element, zeal: 40, history: [['qi', 8]], lineage: azure, access: 'outer' },
    { who: 'Inner disciple, Azure Gate (lectures and archive)', realm: 'Qi Condensation', id: 'inner', element, zeal: 40, history: [['qi', 8]], lineage: azure, access: 'inner' },
    { who: 'Inner disciple, Red Lotus Temple (zealous)', realm: 'Qi Condensation', id: 'lotus', element, zeal: 80, history: [['qi', 8]], lineage: lotus, access: 'inner' },
    { who: 'Hermit True Lord, 700 years alone', realm: 'Yang Spirit', id: 'hermit', element, zeal: 30, history: [['qi', 30], ['foundation', 80], ['refinement', 200], ['yangspirit', 400]], births: 40 },
  ].map((p) => ({ ...p, beliefs: live(world, p, T) }));
}

const isMain = typeof process !== 'undefined' && process.argv?.[1] && import.meta.url.endsWith(process.argv[1].split('/').pop()); // safe in a browser
if (isMain) {
  const { generateLaws } = await import('./laws.mjs');
  const seedArg = process.argv[2] ?? 'Crimson Winter';
  const world = generateLaws(/^\d+$/.test(seedArg) ? Number(seedArg) : seedArg);
  const cast = sampleCast(world);
  console.log(`\n### What seven people believe in "${seedArg}" (all have Water roots)\n`);
  console.log('| Person | Realm | Water peaks at | How sure · mostly from | Roots pass through | How sure · mostly from |');
  console.log('|---|---|---|---|---|---|');
  for (const p of cast) {
    const t = feeling(p.beliefs.tides);
    const h = feeling(p.beliefs.inheritance);
    console.log(`| ${p.who} | ${p.realm} | ${SOLAR_TERMS[t.answer]} | ${t.sure} · ${t.mostly} | ${INHERITANCE[h.answer]} | ${h.sure} · ${h.mostly} |`);
  }
  console.log(`| *Truth (never shown)* | | *${SOLAR_TERMS[lawOf(world, 'tides').peaks.water]}* | | *${lawOf(world, 'inheritance').mode}* | |`);
  console.log(`\nThe almanac says Water peaks at ${SOLAR_TERMS[ALMANAC.water]}; everyone outside a lineage is taught the father's line.`);
}
