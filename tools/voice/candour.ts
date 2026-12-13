// V2 measurement: how much speakers tell, keep back, and bend by opinion of the asker
// and by temperament (guile, prudence, loyalty), plus stance shares (docs/09 §3 V2).
//
//   npm run voice:candour            (4 seeds, 120 years)
//   npm run voice:candour -- 6 200

import { createWorld } from '../../src/sim/world.ts';
import { runYears } from '../../src/sim/step.ts';
import { DEFAULT_SIM_TUNING as T } from '../../src/sim/tuning.ts';
import { age, alive } from '../../src/sim/people.ts';
import { decideSpeech, frameFor } from '../../src/voice/index.ts';
import type { Stance, Topic } from '../../src/voice/index.ts';

const n = Number(process.argv[2] ?? 4);
const years = Number(process.argv[3] ?? 120);

interface Bucket {
  answers: number;
  facts: number;
  told: number;
  kept: number;
  bent: number;
  stances: Record<Stance, number>;
}
const empty = (): Bucket => ({
  answers: 0,
  facts: 0,
  told: 0,
  kept: 0,
  bent: 0,
  stances: { warm: 0, guarded: 0, curt: 0, hostile: 0 },
});

const byOpinion: Record<string, Bucket> = {
  'Hostile (<= -30)': empty(),
  'Cool (-29 to -1)': empty(),
  'Neutral (0 to 39)': empty(),
  'Warm (40 to 79)': empty(),
  'Trusted (80+)': empty(),
};

const byTemperament: Record<string, Bucket> = {
  'High guile (>= 70)': empty(),
  'Low guile (<= 30)': empty(),
  'High prudence (>= 70)': empty(),
  'Low prudence (<= 30)': empty(),
  'High loyalty (>= 70, own house secret)': empty(),
  'Low loyalty (<= 30, own house secret)': empty(),
};

function opinionBand(op: number): string {
  if (op <= -30) return 'Hostile (<= -30)';
  if (op < 0) return 'Cool (-29 to -1)';
  if (op < 40) return 'Neutral (0 to 39)';
  if (op < 80) return 'Warm (40 to 79)';
  return 'Trusted (80+)';
}

function record(b: Bucket, told: number, kept: number, bent: number, stance: Stance): void {
  b.answers++;
  b.facts += told + kept + bent;
  b.told += told;
  b.kept += kept;
  b.bent += bent;
  b.stances[stance]++;
}

for (let i = 1; i <= n; i++) {
  const w = createWorld(`Voice ${i}`);
  runYears(w, years);
  const adults = w.living.filter((p) => alive(p) && age(w, p) >= 18);
  const speakers = adults.slice(0, 60);
  const askers = adults.filter((_, idx) => idx % 5 === 0).slice(0, 12);

  for (const sp of speakers) {
    const ownF = sp.faction >= 0 ? w.factions[sp.faction] : null;
    for (const ask of askers) {
      if (sp.id === ask.id) continue;
      const topics: Topic[] = [{ kind: 'self' }, { kind: 'laws' }, { kind: 'news' }];
      if (ownF && ownF.ended < 0) topics.push({ kind: 'faction', factionId: ownF.id });

      for (const topic of topics) {
        const frame = frameFor(w, T, sp, ask, topic);
        if (frame.facts.length === 0) continue;
        const dec = decideSpeech(w, T, frame);
        record(byOpinion[opinionBand(dec.effectiveOpinion)], dec.toldCount, dec.keptCount, dec.bentCount, dec.stance);

        const q = sp.personality;
        if (q.guile >= 70) record(byTemperament['High guile (>= 70)'], dec.toldCount, dec.keptCount, dec.bentCount, dec.stance);
        if (q.guile <= 30) record(byTemperament['Low guile (<= 30)'], dec.toldCount, dec.keptCount, dec.bentCount, dec.stance);
        if (q.prudence >= 70) record(byTemperament['High prudence (>= 70)'], dec.toldCount, dec.keptCount, dec.bentCount, dec.stance);
        if (q.prudence <= 30) record(byTemperament['Low prudence (<= 30)'], dec.toldCount, dec.keptCount, dec.bentCount, dec.stance);

        // Track own-house secrets asked by outsiders for loyalty comparison.
        if (topic.kind === 'faction' && !frame.asker.sameHouse && !frame.asker.closeKin) {
          let sTold = 0;
          let sKept = 0;
          let sBent = 0;
          for (let fi = 0; fi < frame.facts.length; fi++) {
            if (!frame.facts[fi].sensitive) continue;
            const d = dec.items[fi].disposition;
            if (d === 'tell') sTold++;
            else if (d === 'keep') sKept++;
            else sBent++;
          }
          if (sTold + sKept + sBent > 0) {
            if (q.loyalty >= 70) record(byTemperament['High loyalty (>= 70, own house secret)'], sTold, sKept, sBent, dec.stance);
            if (q.loyalty <= 30) record(byTemperament['Low loyalty (<= 30, own house secret)'], sTold, sKept, sBent, dec.stance);
          }
        }
      }
    }
  }
}

const pct = (a: number, b: number) => `${Math.round((a * 100) / Math.max(1, b))}%`;

console.log(`### Candour and stance over ${n} seeds, ${years} years\n`);
console.log('| Effective opinion of asker | Answers | Facts | Told | Kept back | Bent | Warm | Guarded | Curt | Hostile |');
console.log('|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
for (const [label, b] of Object.entries(byOpinion)) {
  console.log(
    `| ${label} | ${b.answers} | ${b.facts} | ${pct(b.told, b.facts)} | ${pct(b.kept, b.facts)} | ${pct(b.bent, b.facts)} | ${pct(b.stances.warm, b.answers)} | ${pct(b.stances.guarded, b.answers)} | ${pct(b.stances.curt, b.answers)} | ${pct(b.stances.hostile, b.answers)} |`,
  );
}

console.log('\n| Speaker temperament | Facts weighed | Told | Kept back | Bent |');
console.log('|---|---:|---:|---:|---:|');
for (const [label, b] of Object.entries(byTemperament)) {
  console.log(`| ${label} | ${b.facts} | ${pct(b.told, b.facts)} | ${pct(b.kept, b.facts)} | ${pct(b.bent, b.facts)} |`);
}
