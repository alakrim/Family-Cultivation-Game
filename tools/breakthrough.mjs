// Reference rule for breakthroughs (crossing into a new realm).
//
// Pure integer math, no Math.random: the game feeds it dice from the seeded,
// counter-based RNG. This file can also enumerate every possible roll exactly,
// which is how the tables in docs/01-cultivation-system.md are produced.
//
// These are the TRUE odds, including hidden laws. Players never see them:
// in game they get an elder's estimate (docs/01 §5.5). The balance dashboard does.
//
// Every number lives in data/tuning/breakthrough.json. Each function takes an
// optional `t` (a flat id -> value map) so the dashboard can try other values.
//
//   node tools/breakthrough.mjs            -> prints the calibration tables (markdown)

import { withOverrides } from './tuning-overrides.mjs';

import BREAKTHROUGH_FILE from '../data/tuning/breakthrough.json' with { type: 'json' };

export const TUNING_FILE = withOverrides('breakthrough', BREAKTHROUGH_FILE);
export const DEFAULT_TUNING = Object.fromEntries(Object.entries(TUNING_FILE.params).map(([id, p]) => [id, p.value]));

export const ELEMENTS = ['metal', 'wood', 'water', 'fire', 'earth', 'wind', 'thunder', 'ice', 'void', 'light'];

// Variant roots belong to a parent phase (wind and thunder are Wood trigrams,
// ice is Water). Void and Light stand outside the five phases.
const PHASE = { metal: 'metal', wood: 'wood', water: 'water', fire: 'fire', earth: 'earth', wind: 'wood', thunder: 'wood', ice: 'water' };
const GENERATES = { wood: 'fire', fire: 'earth', earth: 'metal', metal: 'water', water: 'wood' };

// Crossings modelled as breakthroughs. Advancing *within* a realm (layers,
// stages) takes time and resources but cannot kill.
export const CROSSINGS = {
  qicondensation: 'Body Constitution 5 -> Qi Condensation',
  foundation: 'Qi Condensation 9 -> Foundation Establishment',
  refinement: 'Foundation 5 -> Spirit Refinement',
  yangspirit: 'Spirit Refinement 6 -> Yang Spirit',
  returnvoid: 'Yang Spirit -> Return to the Void',
};

export const OUTCOMES = ['perfect', 'success', 'flawed', 'backlash', 'crippled', 'death'];

const floorDiv = (a, b) => Math.floor(a / b);
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

// roots: { fire: 2, wood: 1 } means a double Fire root and a single Wood root.
// voidLight is a world law (docs/03): 'always clash' is what everyone is taught;
// 'balanced is strong' (the reference rule) and 'never clash' are the variants.
export function harmony(roots, t = DEFAULT_TUNING, voidLight = 'balanced is strong') {
  const phases = [...new Set(Object.keys(roots).filter((e) => roots[e] > 0 && PHASE[e]).map((e) => PHASE[e]))].sort();
  let score = 0;
  for (let i = 0; i < phases.length; i++)
    for (let j = i + 1; j < phases.length; j++) {
      const a = phases[i];
      const b = phases[j];
      score += GENERATES[a] === b || GENERATES[b] === a ? t['harmony.generating'] : t['harmony.overcoming'];
    }
  if ((roots.void ?? 0) > 0 && (roots.light ?? 0) > 0 && voidLight !== 'never clash')
    score += roots.void === roots.light && voidLight === 'balanced is strong' ? t['harmony.voidLightBalanced'] : t['harmony.voidLightUneven'];
  return score;
}

export function modifiers(c, t = DEFAULT_TUNING) {
  const roots = c.roots ?? { fire: 1 };
  const depth = c.method ? roots[c.method] ?? 0 : 0;
  const h = t['hidden.range'];
  // How strongly the world's laws (veins, tides, ...) weigh on this attempt, in %.
  // Set per crossing by tools/laws.mjs: the higher the realm, the more heaven
  // and earth answer, so the more it matters to know how they really work.
  const scale = c.lawScale ?? 100;
  const parts = {
    rootDepth: t[`depth.${Math.min(depth, 5)}`],
    rootHarmony: harmony(roots, t, c.voidLight),
    base: floorDiv(Math.min(Math.max((c.base ?? 100) - 100, 0), t['base.overshootCap']), t['base.perPoint']),
    heartDemons: -floorDiv(Math.max((c.heartDemons ?? t['heartDemons.free']) - t['heartDemons.free'], 0), t['heartDemons.perPoint']),
    elixir: t[`elixir.${c.elixir ?? 'proper'}`],
    vein: floorDiv(t[`vein.${c.vein ?? 'neutral'}`] * scale, 100),
    timing: t['timing.perStep'] * (c.timing ?? 0),
    method: -floorDiv(100 - (c.methodComplete ?? 100), t['method.perPoint']),
    daoInjuries: -t['daoInjury.penalty'] * (c.daoInjuries ?? 0),
    // This world's own laws (tides, comet, company, ground...): computed by
    // tools/laws.mjs from the situation, unknown to everyone in the world.
    world: floorDiv((c.world ?? 0) * scale, 100),
    // Hidden personal factors: not visible to anyone in the world.
    comprehension: clamp(c.comprehension ?? 0, -h, h),
    fortune: clamp(c.fortune ?? 0, -h, h),
  };
  let total = 0;
  for (const v of Object.values(parts)) total += v;
  return { parts, total };
}

// d3x: three d20 results (1..20). deviationDie: one d20 (1..20).
export function resolveBreakthrough(c, crossing, d3x, deviationDie, t = DEFAULT_TUNING) {
  // World law (capacity): above Spirit Refinement a region sustains only so
  // many; with no room left, heaven and earth do not answer.
  if (c.noRoom && (crossing === 'yangspirit' || crossing === 'returnvoid')) return { margin: -Infinity, outcome: 'death', deviated: false };

  const intent = c.intent ?? 'standard';
  const intentDifficulty = intent === 'steady' ? t['intent.cautious.difficulty'] : intent === 'reaching' ? t['intent.reaching.difficulty'] : 0;
  const perfectAt = intent === 'steady' ? Infinity : intent === 'reaching' ? t['band.perfectReaching'] : t['band.perfect'];
  const margin = modifiers(c, t).total + d3x[0] + d3x[1] + d3x[2] - t[`difficulty.${crossing}`] - intentDifficulty;
  const deathLine = c.protector ? t['band.deathProtected'] : t['band.death'];

  let outcome;
  if (margin >= perfectAt) outcome = 'perfect';
  else if (margin >= 0) outcome = 'success';
  else if (margin >= t['band.flawed']) outcome = 'flawed';
  else if (margin >= t['band.backlash']) outcome = 'backlash';
  else if (margin >= deathLine) outcome = 'crippled';
  else outcome = 'death';

  // Qi deviation: the breakthrough "works", but the mind and the qi go astray.
  const k =
    floorDiv(Math.max((c.heartDemons ?? t['heartDemons.free']) - t['deviation.heartDemonsFree'], 0), t['deviation.heartDemonsPerPoint']) +
    (c.elixir === 'blood' ? t['deviation.blood'] : 0) +
    (c.relic ? t['deviation.relic'] : 0);
  const deviated = outcome !== 'death' && !c.noDeviation && deviationDie <= k;
  return { margin, outcome, deviated };
}

// Exact distribution over all 20^4 dice combinations.
export function distribution(c, crossing, t = DEFAULT_TUNING) {
  const counts = Object.fromEntries(OUTCOMES.map((o) => [o, 0]));
  let deviated = 0;
  let n = 0;
  for (let a = 1; a <= 20; a++)
    for (let b = 1; b <= 20; b++)
      for (let d = 1; d <= 20; d++)
        for (let u = 1; u <= 20; u++) {
          const r = resolveBreakthrough(c, crossing, [a, b, d], u, t);
          counts[r.outcome]++;
          if (r.deviated) deviated++;
          n++;
        }
  const pct = (x) => (100 * x) / n;
  const out = Object.fromEntries(OUTCOMES.map((o) => [o, pct(counts[o])]));
  out.advanced = out.perfect + out.success + out.flawed;
  out.deviated = pct(deviated);
  return out;
}

// Reference candidates used for calibration (and, later, the balance dashboard).
export const PROFILES = {
  typical: {
    label: 'Single Fire root, properly prepared',
    candidate: { roots: { fire: 1 }, method: 'fire' },
  },
  hopeful: {
    label: 'Small-family hopeful, double Fire root',
    candidate: { roots: { fire: 2 }, method: 'fire', base: 105, heartDemons: 15, elixir: 'lesser', timing: 1, methodComplete: 85 },
  },
  fivephase: {
    label: 'Five-phase roots ("worthless")',
    candidate: { roots: { metal: 1, wood: 1, water: 1, fire: 1, earth: 1 }, method: 'fire' },
  },
  desperate: {
    label: 'Desperate elder, lifespan running out',
    candidate: { roots: { fire: 1 }, method: 'fire', heartDemons: 40, methodComplete: 90, daoInjuries: 1 },
  },
  ruthless: {
    label: 'Ruthless climber using a blood elixir',
    candidate: { roots: { fire: 1 }, method: 'fire', heartDemons: 35, elixir: 'blood' },
  },
  prodigy: {
    label: 'Great-sect prodigy, quadruple Fire root',
    candidate: { roots: { fire: 4 }, method: 'fire', base: 115, heartDemons: 5, elixir: 'superior', timing: 1, vein: 'matching', protector: true, comprehension: 2 },
  },
};

const isMain = typeof process !== 'undefined' && process.argv?.[1] && import.meta.url.endsWith(process.argv[1].split('/').pop()); // safe in a browser
if (isMain) {
  const f = (x) => (x < 0.05 ? '0%' : x < 1 ? '<1%' : `${Math.round(x)}%`);
  for (const intent of ['standard', 'reaching', 'steady']) {
    console.log(`\n### Intent: ${intent}\n`);
    console.log('| Crossing | Candidate | Mods | Perfect | Success | Flawed | Backlash | Crippled | **Death** | Qi deviation |');
    console.log('|---|---|---:|---:|---:|---:|---:|---:|---:|---:|');
    for (const [id, label] of Object.entries(CROSSINGS)) {
      for (const p of Object.values(PROFILES)) {
        const c = { ...p.candidate, intent };
        const d = distribution(c, id);
        console.log(`| ${label} | ${p.label} | ${modifiers(c).total} | ${f(d.perfect)} | ${f(d.success)} | ${f(d.flawed)} | ${f(d.backlash)} | ${f(d.crippled)} | **${f(d.death)}** | ${f(d.deviated)} |`);
      }
    }
  }
}
