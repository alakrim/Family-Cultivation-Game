// Reference rule for the Heavenly Examination (breakthrough resolution).
//
// Pure integer math, no Math.random: the game feeds it dice from the seeded,
// counter-based RNG; this file can also enumerate every possible roll exactly,
// which is how the lethality tables in docs/01-cultivation-system.md are produced.
//
// Every number lives in data/tuning/examination.json (with label, range and
// placeholder/calibrated status) so a balance dashboard can edit it. Each
// function takes an optional `t` (a flat id -> value map) to try other values.
//
//   node tools/examination.mjs            -> prints the calibration tables (markdown)

import { readFileSync } from 'node:fs';

export const TUNING_FILE = JSON.parse(readFileSync(new URL('../data/tuning/examination.json', import.meta.url), 'utf8'));
export const DEFAULT_TUNING = Object.fromEntries(Object.entries(TUNING_FILE.params).map(([id, p]) => [id, p.value]));

// Advancing *within* a realm (layers, stages) is not examined and cannot kill;
// only crossing into a new realm is.
export const EXAMS = {
  ordination: 'Qi Condensation 9 -> Ordination',
  foundation: 'Ordination (Upper Register) -> Foundation',
  refinement: 'Foundation Peak -> Refinement',
  investiture: 'Refinement -> Investiture (vacant seat)',
};

export const OUTCOMES = ['exemplary', 'passed', 'demerit', 'rejected', 'censured', 'struck'];

const floorDiv = (a, b) => Math.floor(a / b);

export function modifiers(c, t = DEFAULT_TUNING) {
  const parts = {
    lamp: t[`lamp.${c.lamp ?? 'candle'}`],
    mandate: floorDiv(Math.min(Math.max((c.mandate ?? 100) - 100, 0), t['mandate.overshootCap']), t['mandate.perPoint']),
    conduct: floorDiv((c.conduct ?? t['conduct.baseline']) - t['conduct.baseline'], t['conduct.perPoint']),
    dissonance: -floorDiv(Math.max((c.dissonance ?? t['dissonance.free']) - t['dissonance.free'], 0), t['dissonance.perPoint']),
    offerings: t[`offerings.${c.offerings ?? 'proper'}`],
    timing: t['timing.perStep'] * (c.timing ?? 0),
    precinct: t[`precinct.${c.precinct ?? 'neutral'}`],
    petition: -floorDiv(100 - (c.petition ?? 100), t['petition.perPoint']),
    demerits: -t['demerit.penalty'] * (c.demerits ?? 0),
    crowding: -t['crowding.penalty'] * (c.crowding ?? 0),
    seatHolder: c.seatHolder ?? 0, // the occupant's disposition: favour +6, indifferent 0, hostile -10
  };
  let total = 0;
  for (const v of Object.values(parts)) total += v;
  return { parts, total };
}

// d3x: three d20 results (1..20). unmooringDie: one d20 (1..20).
export function resolveExamination(c, exam, d3x, unmooringDie, t = DEFAULT_TUNING) {
  const intent = c.intent ?? 'standard';
  const intentDifficulty = intent === 'cautious' ? t['intent.cautious.difficulty'] : intent === 'reaching' ? t['intent.reaching.difficulty'] : 0;
  const exemplaryAt = intent === 'cautious' ? Infinity : intent === 'reaching' ? t['band.exemplaryReaching'] : t['band.exemplary'];
  const margin = modifiers(c, t).total + d3x[0] + d3x[1] + d3x[2] - t[`difficulty.${exam}`] - intentDifficulty;
  const deathLine = c.warden ? t['band.deathWarden'] : t['band.death'];

  let outcome;
  if (margin >= exemplaryAt) outcome = 'exemplary';
  else if (margin >= 0) outcome = 'passed';
  else if (margin >= t['band.demerit']) outcome = 'demerit';
  else if (margin >= t['band.rejected']) outcome = 'rejected';
  else if (margin >= deathLine) outcome = 'censured';
  else outcome = 'struck';

  // Unmooring: the office accepts the mandate but not the person.
  const k =
    floorDiv(Math.max((c.dissonance ?? t['dissonance.free']) - t['unmooring.dissonanceFree'], 0), t['unmooring.dissonancePerPoint']) +
    (c.offerings === 'living' ? t['unmooring.living'] : 0) +
    (c.remnant ? t['unmooring.remnant'] : 0);
  const unmoored = outcome !== 'struck' && unmooringDie <= k;
  return { margin, outcome, unmoored };
}

// Exact distribution over all 20^4 dice combinations.
export function distribution(c, exam, t = DEFAULT_TUNING) {
  const counts = Object.fromEntries(OUTCOMES.map((o) => [o, 0]));
  let unmoored = 0;
  let n = 0;
  for (let a = 1; a <= 20; a++)
    for (let b = 1; b <= 20; b++)
      for (let d = 1; d <= 20; d++)
        for (let u = 1; u <= 20; u++) {
          const r = resolveExamination(c, exam, [a, b, d], u, t);
          counts[r.outcome]++;
          if (r.unmoored) unmoored++;
          n++;
        }
  const pct = (x) => (100 * x) / n;
  const out = Object.fromEntries(OUTCOMES.map((o) => [o, pct(counts[o])]));
  out.pass = out.exemplary + out.passed + out.demerit;
  out.unmoored = pct(unmoored);
  return out;
}

// Reference candidates used for calibration (and, later, the balance dashboard).
export const PROFILES = {
  typical: {
    label: 'Typical, properly prepared',
    candidate: {},
  },
  hopeful: {
    label: 'Small-family hopeful',
    candidate: { lamp: 'lantern', mandate: 105, conduct: 55, dissonance: 15, offerings: 'lesser', timing: 1, petition: 85 },
  },
  desperate: {
    label: 'Desperate elder, lifespan running out',
    candidate: { conduct: 50, dissonance: 40, petition: 90, demerits: 1 },
  },
  ruthless: {
    label: 'Ruthless climber using a living offering',
    candidate: { conduct: 65, dissonance: 35, offerings: 'living' },
  },
  prodigy: {
    label: 'Great-sect prodigy',
    candidate: { lamp: 'beacon', mandate: 115, conduct: 75, dissonance: 5, offerings: 'superior', timing: 1, precinct: 'own', warden: true },
  },
};

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop());
if (isMain) {
  const f = (x) => (x < 0.05 ? '0%' : x < 1 ? '<1%' : `${Math.round(x)}%`);
  for (const intent of ['standard', 'reaching', 'cautious']) {
    console.log(`\n### Intent: ${intent}\n`);
    console.log('| Examination | Candidate | Mods | Exemplary | Passed | Demerit | Rejected | Censured | **Struck (death)** | Unmoored |');
    console.log('|---|---|---:|---:|---:|---:|---:|---:|---:|---:|');
    for (const [examId, label] of Object.entries(EXAMS)) {
      for (const p of Object.values(PROFILES)) {
        const c = { ...p.candidate, intent };
        const d = distribution(c, examId);
        console.log(`| ${label} | ${p.label} | ${modifiers(c).total} | ${f(d.exemplary)} | ${f(d.passed)} | ${f(d.demerit)} | ${f(d.rejected)} | ${f(d.censured)} | **${f(d.struck)}** | ${f(d.unmoored)} |`);
      }
    }
  }
}
