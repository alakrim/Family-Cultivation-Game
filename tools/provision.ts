// A family's ability to provide (owner's answer, docs/05 §2.2). Follows every family every
// year, grouped by how well it has provided of late, and counts who is born, who marries in,
// who leaves and what members think of the head. Then runs the same worlds with provision
// having no effect on marriage or leaving, to see what it changes.
//
//   npm run provision            (8 seeds, 300 years)
//   npm run provision -- 4 200

import { createWorld } from '../src/sim/world.ts';
import { runYears } from '../src/sim/step.ts';
import { opinion } from '../src/sim/factions.ts';
import { DEFAULT_SIM_TUNING, type Tuning } from '../src/sim/tuning.ts';

const BANDS: [string, number, number][] = [
  ['Prosperous (50 or more)', 50, 100],
  ['Comfortable (0 to 49)', 0, 49],
  ['Lean (−1 to −49)', -49, -1],
  ['Hard times (−50 or less)', -100, -50],
];

const blank = () => ({ years: 0, members: 0, born: 0, wedIn: 0, left: 0, regard: 0, regardN: 0 });

export function provision(seed: string, years: number, T: Tuning) {
  const w = createWorld(seed, { tuning: T });
  const rows = BANDS.map(blank);
  const end = { familyMembers: 0, alive: 0, families: 0 };
  for (let y = 0; y < years; y++) {
    const before = new Map<number, { band: number; ids: Set<number> }>();
    for (const f of w.factions) {
      if (f.ended >= 0 || f.kind !== 'family') continue;
      const prov = f.provision ?? 0;
      const band = BANDS.findIndex(([, lo, hi]) => prov >= lo && prov <= hi);
      const ids = new Set(w.living.filter((p) => p.died < 0 && p.faction === f.id).map((p) => p.id));
      before.set(f.id, { band, ids });
      const r = rows[band];
      r.years++;
      r.members += ids.size;
      if (y % 10 === 0 && f.leader >= 0) {
        const head = w.people[f.leader];
        for (const id of ids) if (id !== head.id && w.year - w.people[id].born >= 16) {
          r.regard += opinion(w, w.people[id], head);
          r.regardN++;
        }
      }
    }
    runYears(w, 1, T);
    for (const [fid, { band, ids }] of before) {
      const r = rows[band];
      for (const p of w.living) {
        if (p.died >= 0 || p.faction !== fid || ids.has(p.id)) continue;
        if (p.born >= w.year - 1) r.born++;
        else r.wedIn++;
      }
      for (const id of ids) {
        const p = w.people[id];
        if (p.died < 0 && p.faction !== fid) r.left++;
      }
    }
  }
  for (const f of w.factions) if (f.ended < 0 && f.kind === 'family') {
    end.families++;
    end.familyMembers += w.living.filter((p) => p.died < 0 && p.faction === f.id).length;
  }
  end.alive = w.living.filter((p) => p.died < 0).length;
  return { rows, end };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const n = Number(process.argv[2] ?? 8);
  const years = Number(process.argv[3] ?? 300);
  const seeds = Array.from({ length: n }, (_, i) => `Equilibrium ${i + 1}`);
  const off: Tuning = { ...DEFAULT_SIM_TUNING };
  // What members think of the head reads the default tuning (opinion), so that effect stays on in both arms.
  for (const k of ['marriage.namePride', 'marriage.commonerPride', 'marriage.commonerHunger', 'marriage.prosperityPull', 'leave.hardship']) off[k] = 0;
  const per100 = (a: number, b: number) => (b ? (Math.round((a * 1000) / b) / 10).toFixed(1) : '-');
  console.log(`${n} seeds, ${years} years; every family followed every year.\n`);
  const ends: string[] = [];
  for (const [label, T] of [['As tuned', DEFAULT_SIM_TUNING], ['No effect on marriage or leaving', off]] as [string, Tuning][]) {
    const rows = BANDS.map(blank);
    const end = { familyMembers: 0, alive: 0, families: 0 };
    for (const seed of seeds) {
      const r = provision(seed, years, T);
      r.rows.forEach((x, i) => {
        for (const k of Object.keys(x) as (keyof typeof x)[]) rows[i][k] += x[k];
      });
      for (const k of Object.keys(end) as (keyof typeof end)[]) end[k] += r.end[k];
    }
    console.log(`**${label}**\n`);
    console.log('| How well the family has provided | Family-years | Births per 100 members a year | Married in, per 100 members a year | Left, per 100 members a year | What grown members think of the head |');
    console.log('|---|---|---|---|---|---|');
    BANDS.forEach(([name], i) => {
      const r = rows[i];
      console.log(`| ${name} | ${r.years} | ${per100(r.born, r.members)} | ${per100(r.wedIn, r.members)} | ${per100(r.left, r.members)} | ${r.regardN ? Math.round(r.regard / r.regardN) : '-'} |`);
    });
    console.log('');
    ends.push(`| ${label} | ${end.families} | ${end.familyMembers} | ${end.alive} |`);
  }
  console.log(`| At year ${years}, all seeds | Families | Their members | Everyone alive |`);
  console.log('|---|---|---|---|');
  for (const e of ends) console.log(e);
}
