// N3 measurement: hidden perception gift distribution, learning speed bonuses,
// hiding strength by realm, realm-gap reading ("far beyond me"), and catching
// glimpses of hidden strength (docs/08 §3 N3 & §5).
//
//   npm run news:impressions            (4 seeds, 150 years)
//   npm run news:impressions -- 6 200

import { createWorld } from '../../src/sim/world.ts';
import { runYears } from '../../src/sim/step.ts';
import { DEFAULT_SIM_TUNING } from '../../src/sim/tuning.ts';
import { REALM_NAMES } from '../../src/sim/types.ts';
import { alive } from '../../src/sim/people.ts';
import {
  PERCEPTION_TIERS,
  hidesStrength,
  impressionOf,
  perceptionLearningBonus,
  perceptionOf,
} from '../../src/sim/news/index.ts';

const n = Number(process.argv[2] ?? 4);
const years = Number(process.argv[3] ?? 150);
const T = DEFAULT_SIM_TUNING;
const realmGap = T['news.perception.realmGap'];

const tierCounts = [0, 0, 0, 0, 0];
const tierBonuses = PERCEPTION_TIERS.map(() => ({ art: 0, method: 0, set: false }));
const hideByRealm = REALM_NAMES.map(() => ({ total: 0, hiding: 0 }));
const glimpseByTier = PERCEPTION_TIERS.map(() => ({ pairs: 0, glimpsed: 0 }));
const openByGap = {
  readable: { pairs: 0, readExact: 0, farBeyond: 0 },
  beyond: { pairs: 0, readExact: 0, farBeyond: 0 },
};

for (let i = 1; i <= n; i++) {
  const w = createWorld(`News ${i}`);
  runYears(w, years);
  const living = w.living.filter(alive);
  for (const p of living) {
    const tier = perceptionOf(w, T, p);
    tierCounts[tier]++;
    if (!tierBonuses[tier].set) {
      const b = perceptionLearningBonus(w, T, p);
      tierBonuses[tier] = { art: b.artSpeedPct, method: b.methodSpeedPct, set: true };
    }
    hideByRealm[p.realm].total++;
    if (hidesStrength(T, p)) hideByRealm[p.realm].hiding++;
  }

  // Scan ALL living cultivators so Rare (1%) and Keen (7%) observers are well-represented.
  const observers = living.filter((p) => p.realm >= 1);
  const hiddenTargets = living.filter((p) => hidesStrength(T, p)).slice(0, 12);
  const openHighTargets = living.filter((p) => p.realm >= 3 && !hidesStrength(T, p)).slice(0, 12);

  for (const obs of observers) {
    const tier = perceptionOf(w, T, obs);
    for (const tgt of hiddenTargets) {
      if (obs.id === tgt.id) continue;
      const imp = impressionOf(w, T, obs, tgt, `hidden-${i}`);
      glimpseByTier[tier].pairs++;
      if (imp.glimpsedHidden) glimpseByTier[tier].glimpsed++;
    }
    for (const tgt of openHighTargets) {
      if (obs.id === tgt.id) continue;
      const imp = impressionOf(w, T, obs, tgt, `open-${i}`);
      const bucket = tgt.realm - obs.realm <= realmGap ? openByGap.readable : openByGap.beyond;
      bucket.pairs++;
      if (imp.farBeyond) bucket.farBeyond++;
      else if (imp.apparentRealm === tgt.realm) bucket.readExact++;
    }
  }
}

const totalPeople = tierCounts.reduce((a, b) => a + b, 0);
const pct = (a: number, b: number) => `${Math.round((a * 100) / Math.max(1, b))}%`;

console.log(`### Hidden perception gift & impressions over ${n} seeds, ${years} years\n`);
console.log('| Perception tier | Living people | Share | Art learning | Method learning | Hidden pairs checked | Glimpsed hidden strength |');
console.log('|---|---:|---:|---:|---:|---:|---:|');
for (let tier = 0; tier < PERCEPTION_TIERS.length; tier++) {
  const art = tierBonuses[tier].set
    ? tierBonuses[tier].art
    : tier === 0
      ? -T['news.perception.learnPenalty.dull']
      : (tier - 1) * T['news.perception.learnArt.perTier'];
  const method = tierBonuses[tier].set
    ? tierBonuses[tier].method
    : tier === 0
      ? -T['news.perception.learnPenalty.dull']
      : (tier - 1) * T['news.perception.learnMethod.perTier'];
  const g = glimpseByTier[tier];
  console.log(
    `| ${tier} · ${PERCEPTION_TIERS[tier]} | ${tierCounts[tier]} | ${pct(tierCounts[tier], totalPeople)} | ${art >= 0 ? '+' : ''}${art}% | ${method >= 0 ? '+' : ''}${method}% | ${g.pairs} | ${pct(g.glimpsed, g.pairs)} |`,
  );
}

console.log(`\n| Open cultivator realm gap (readable up to +${realmGap}) | Pairs checked | Read exact realm | Saw "far beyond me" |`);
console.log('|---|---:|---:|---:|');
console.log(
  `| Within +${realmGap} realm | ${openByGap.readable.pairs} | ${pct(openByGap.readable.readExact, openByGap.readable.pairs)} | ${pct(openByGap.readable.farBeyond, openByGap.readable.pairs)} |`,
);
console.log(
  `| More than +${realmGap} above observer | ${openByGap.beyond.pairs} | ${pct(openByGap.beyond.readExact, openByGap.beyond.pairs)} | ${pct(openByGap.beyond.farBeyond, openByGap.beyond.pairs)} |`,
);

console.log('\n| Realm | Living | Hiding strength | Share hiding |');
console.log('|---|---:|---:|---:|');
for (let r = 0; r < REALM_NAMES.length; r++) {
  const row = hideByRealm[r];
  if (row.total === 0) continue;
  console.log(`| ${REALM_NAMES[r]} | ${row.total} | ${row.hiding} | ${pct(row.hiding, row.total)} |`);
}
