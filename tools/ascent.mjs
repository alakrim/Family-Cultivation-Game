// Who climbs, and what do they believe? (docs/03 §6.8)
//
// An experiment, and an early taste of the world-run tool: cultivators from
// different backgrounds form beliefs (tools/knowledge.mjs), then attempt
// Foundation and Spirit Refinement ACTING ON THOSE BELIEFS: they time the
// attempt by the peak they believe in and sit on the vein they believe feeds
// them. The world's true laws (tools/laws.mjs) decide what that is worth. The
// odds are exact (3d20 enumerated). Everyone gets the same roots, elixir and
// method, so the only difference between backgrounds is what they know.
//
// Nothing here says "the ignorant fail". The world's laws weigh more on higher
// crossings (laws.json effect.lawScale), and selection does the rest.
//
//   node tools/ascent.mjs [worlds]      -> summary over that many worlds (default 120)

import { generateLaws, applyLaws, veinRelation, ELEMENTS, ALMANAC } from './laws.mjs';
import { DEFAULT_TUNING as BT, modifiers } from './breakthrough.mjs';
import { live, buildArchive, read, feeling, VEIN } from './knowledge.mjs';
import { cursor } from './rng.mjs';

// Exact 3d20 sum counts.
const SUMS = new Array(61).fill(0);
for (let a = 1; a <= 20; a++) for (let b = 1; b <= 20; b++) for (let c = 1; c <= 20; c++) SUMS[a + b + c]++;

// BELOW[k]: how many of the 8000 rolls sum to less than k (k = 3..61).
const BELOW = new Array(62).fill(0);
for (let k = 4; k <= 61; k++) BELOW[k] = BELOW[k - 1] + SUMS[k - 1];
const below = (k) => BELOW[Math.max(3, Math.min(61, k))];

/**
 * Chance (0..1) to advance (Perfect, Success or Flawed) and to die, for a modifier total.
 * A roll s advances when total + s - difficulty >= band.flawed, and kills when it falls
 * below band.death (and does not advance): counted from BELOW, not roll by roll.
 */
export function odds(total, crossing, t = BT) {
  const shift = t[`difficulty.${crossing}`] - total; // m = s - shift
  const advance = 8000 - below(t['band.flawed'] + shift);
  const death = below(Math.min(t['band.death'], t['band.flawed']) + shift);
  return { advance: advance / 8000, death: death / 8000 };
}

const termError = (a, b) => Math.min((a - b + 24) % 24, (b - a + 24) % 24);

export const BACKGROUNDS = {
  rogue: { label: 'Rogue cultivator, alone', veins: 2 },
  family: { label: 'Small family (60 years, 3 members)', veins: 2, archive: { years: 60, zeal: 50, members: [{ realm: 'qi', count: 2 }, { realm: 'foundation', count: 1 }] } },
  sect: { label: 'Great sect (400 years, 20 members)', veins: 5, archive: { years: 400, zeal: 20, members: [{ realm: 'qi', count: 12 }, { realm: 'foundation', count: 6 }, { realm: 'refinement', count: 2 }] } },
  zealots: { label: 'Zealous great sect (400 years, 20 members)', veins: 5, archive: { years: 400, zeal: 85, members: [{ realm: 'qi', count: 12 }, { realm: 'foundation', count: 6 }, { realm: 'refinement', count: 2 }] } },
};

// Three crossings, each after years of cultivating (and observing) in the realm below.
export const STAGES = [
  { crossing: 'foundation', history: [['qi', 30]] },
  { crossing: 'refinement', history: [['qi', 30], ['foundation', 40]] },
  { crossing: 'yangspirit', history: [['qi', 30], ['foundation', 40], ['refinement', 60]] },
];

/** One world: each background's cultivators form beliefs and try to climb. */
export function climbWorld(world, people = 12) {
  const pick = cursor(world.seed, 'ASCENT');
  const peaks = world.laws.find((l) => l.id === 'tides').params.peaks;
  // Prefer an element the almanac is wrong about, so beliefs have something to get wrong.
  const shifted = ELEMENTS.filter((e) => peaks[e] !== ALMANAC[e]);
  const element = shifted.length ? pick.pick(shifted) : pick.pick(ELEMENTS);
  const others = ELEMENTS.filter((e) => e !== element);
  const rows = [];
  for (const [key, bg] of Object.entries(BACKGROUNDS)) {
    const veinsHeld = pick.shuffle(others).slice(0, bg.veins);
    const archive = bg.archive ? buildArchive(world, { id: key, birthsPerYear: 0, veins: veinsHeld, ...bg.archive }, element) : null;
    for (let i = 0; i < people; i++) {
      const p = { id: `${key}/${i}`, element, zeal: 40, lineage: archive, access: archive ? 'inner' : undefined, veins: veinsHeld };
      const candidate = { roots: { [element]: 2 }, method: element, elixir: 'proper' };
      let reach = 1;
      const stages = STAGES.map(({ crossing, history }) => {
        const beliefs = live(world, { ...p, history });
        const year = history.reduce((a, [, y]) => a + y, 0);
        const term = read(beliefs.tides).answer;
        const vein = beliefs.sitsOn;
        const c = applyLaws(world, candidate, { crossing, term, year, veinElement: vein, recipe: null, occupants: 0 });
        const wrongTide = termError(term, peaks[element]) > 1;
        const wrongVein = VEIN[read(beliefs.veins[vein]).answer] !== veinRelation(world, vein, element);
        const o = odds(modifiers(c).total, crossing);
        reach *= o.advance;
        return { crossing, ...o, reach, wrong: (wrongTide ? 1 : 0) + (wrongVein ? 1 : 0), sure: feeling(beliefs.tides).sure };
      });
      rows.push({ background: key, stages });
    }
  }
  return rows;
}

/**
 * Per background: how many hold right beliefs and feel convinced at each attempt,
 * and the chance to reach each realm. Then, among everyone who reaches a realm
 * (weighted by their chance), how many wrong beliefs they acted on to get there.
 */
export function summarize(rows) {
  const by = {};
  const reached = STAGES.map(() => [0, 0, 0]);
  for (const r of rows) {
    const b = (by[r.background] ??= { n: 0, right: STAGES.map(() => 0), convinced: STAGES.map(() => 0), reach: STAGES.map(() => 0) });
    b.n++;
    r.stages.forEach((s, k) => {
      if (s.wrong === 0) b.right[k]++;
      if (s.sure === 'convinced') b.convinced[k]++;
      b.reach[k] += s.reach;
      reached[k][s.wrong] += s.reach;
    });
  }
  const share = (arr) => arr.map((x) => x / (arr.reduce((a, c) => a + c, 0) || 1));
  return { by, reached: reached.map(share) };
}

const isMain = typeof process !== 'undefined' && process.argv?.[1] && import.meta.url.endsWith(process.argv[1].split('/').pop()); // safe in a browser
if (isMain) {
  const worlds = Number(process.argv[2] ?? 120);
  const rows = [];
  for (let s = 0; s < worlds; s++) rows.push(...climbWorld(generateLaws(s)));
  const { by, reached } = summarize(rows);
  const pct = (x) => (x > 0 && x < 0.005 ? '<1%' : `${Math.round(100 * x)}%`);
  const realm = { foundation: 'Foundation', refinement: 'Spirit Refinement', yangspirit: 'Yang Spirit' };
  console.log(`\n### Who climbs, over ${worlds} worlds (same double root, proper elixir and method for all)\n`);
  console.log('Beliefs right / convinced of their peak, at each attempt, then the chance to reach each realm.\n');
  console.log(`| Background | ${STAGES.map((s) => `Right · convinced, trying for ${realm[s.crossing]}`).join(' | ')} | ${STAGES.map((s) => `Reach ${realm[s.crossing]}`).join(' | ')} |`);
  console.log(`|---|${STAGES.map(() => '---:').join('|')}|${STAGES.map(() => '---:').join('|')}|`);
  for (const [k, b] of Object.entries(by))
    console.log(`| ${BACKGROUNDS[k].label} | ${b.right.map((x, i) => `${pct(x / b.n)} · ${pct(b.convinced[i] / b.n)}`).join(' | ')} | ${b.reach.map((x) => pct(x / b.n)).join(' | ')} |`);
  console.log('\nAmong those who reach each realm, how many of the two beliefs (peak season, vein) they got there on were wrong:\n');
  console.log('| Reached | Both right | One wrong | Both wrong |');
  console.log('|---|---:|---:|---:|');
  STAGES.forEach((s, k) => console.log(`| ${realm[s.crossing]} | ${reached[k].map(pct).join(' | ')} |`));
}
