// Masters and disciples, sworn kin and rivals (docs/14 §3.2, step B3): how many there are, who
// takes whom, how teaching ends, what disciples feel for their masters, and what a master is
// worth to a climb: realm reached by those aged 60 or more (living or dead), by depth of root,
// and in what disciples believe of their own element's peak season. Also the cost: the same
// worlds with no one teaching or swearing.
//
//   npm run masters               (4 seeds, 200 years)
//   npm run masters -- 6 300

import { createWorld } from '../src/sim/world.ts';
import { step } from '../src/sim/step.ts';
import { XUN_PER_YEAR } from '../src/sim/types.ts';
import { depthIn } from '../src/sim/people.ts';
import { regard, tie } from '../src/sim/bonds.ts';
import { taughtNow } from '../src/sim/masters.ts';
import { believedPeak } from '../src/sim/knowledge.ts';
import { DEFAULT_SIM_TUNING, t, type Tuning } from '../src/sim/tuning.ts';
import type { Person, World } from '../src/sim/types.ts';

const OFF = { 'master.max': 0, 'sworn.max': 0, 'memory.rivalled': 0 };

/** Their belief about their own element's peak is right (within one solar term of the truth). */
function peakRight(w: World, p: Person): boolean | null {
  if (!p.method || p.realm < 2) return null;
  const peaks = w.laws.laws.find((l: any) => l.id === 'tides')?.params.peaks;
  const b = believedPeak(p);
  if (!peaks || b < 0) return null;
  const d = Math.abs(b - peaks[p.method]) % 24;
  return Math.min(d, 24 - d) <= 1;
}

export function mastersRun(seed: string, years: number, T: Tuning) {
  const w = createWorld(seed, { tuning: T });
  let living = 0;
  let ms = 0;
  // What two who contended are to each other right after (read outside the timing).
  const contests: Record<string, number> = { rival: 0, enemy: 0, kin: 0, friend: 0, none: 0 };
  let contested = 0;
  for (let i = 0; i < years * XUN_PER_YEAR; i++) {
    const t1 = process.hrtime.bigint();
    step(w, T);
    ms += Number(process.hrtime.bigint() - t1) / 1e6;
    if (i % XUN_PER_YEAR === 0) living += w.living.length;
    if ((w.stats['rivalled'] ?? 0) > contested) {
      contested = w.stats['rivalled'];
      for (const p of w.living)
        for (const m of p.memories)
          if (m.kind === 'rivalled' && m.year === w.year && m.weight === -t(T, 'memory.rivalled') && p.id < m.person && p.died < 0 && w.people[m.person].died < 0)
            contests[tie(w, p, w.people[m.person], T) ?? 'none']++;
    }
  }
  const alive = w.living.filter((p) => p.died < 0);
  const young = alive.filter((p) => p.rooted && w.year - p.born >= t(T, 'master.discipleMinAge') && w.year - p.born <= t(T, 'master.discipleMaxAge'));
  const pairs = alive.filter((d) => taughtNow(w, d)).map((d) => ({ d, m: w.people[d.master!] }));
  const able = alive.filter((p) => p.rooted && p.realm >= t(T, 'master.minRealm'));
  const kin = (a: Person, b: Person) => a.father === b.id || a.mother === b.id || b.father === a.id || b.mother === a.id || a.spouse === b.id || (a.father >= 0 && a.father === b.father);
  const feel = { affection: 0, trust: 0, respect: 0, gratitude: 0, resentment: 0 };
  for (const { d, m } of pairs) {
    const r = regard(w, d, m, T);
    for (const k of Object.keys(feel) as (keyof typeof feel)[]) feel[k] += r[k];
  }
  // Long lives: those who lived to 60 or more, the dead and the living, by whether they were ever taught and how deep their roots ran.
  const lives = w.people.filter((p) => p.rooted && p.method && (p.died >= 0 ? p.died : w.year) - p.born >= 60);
  const byDepth = [0, 1, 2, 3, 4, 5].map(() => ({ taught: { n: 0, realm: 0 }, not: { n: 0, realm: 0 } }));
  for (const p of lives) {
    const g = byDepth[Math.min(5, depthIn(p, p.method))][p.master !== undefined ? 'taught' : 'not'];
    g.n++;
    g.realm += p.realm;
  }
  // Beliefs: the living cultivators, taught now, taught before, never.
  const peak = { now: [0, 0], before: [0, 0], never: [0, 0] };
  for (const p of alive) {
    const right = peakRight(w, p);
    if (right === null) continue;
    const g = peak[taughtNow(w, p) ? 'now' : p.master !== undefined ? 'before' : 'never'];
    g[1]++;
    if (right) g[0]++;
  }
  let swornPairs = 0;
  for (const p of alive) if (p.sworn) for (const id of p.sworn) if (id > p.id && w.people[id].died < 0) swornPairs++;
  return {
    w,
    ms,
    living,
    alive: alive.length,
    stats: w.stats,
    young: young.length,
    youngTaught: young.filter((p) => taughtNow(w, p)).length,
    able: able.length,
    masters: new Set(pairs.map((x) => x.m.id)).size,
    pairs: pairs.length,
    sameElement: pairs.filter((x) => x.m.method && x.m.method === x.d.method).length,
    kin: pairs.filter((x) => kin(x.d, x.m)).length,
    leader: pairs.filter((x) => x.m.faction >= 0 && w.factions[x.m.faction].leader === x.m.id).length,
    rogue: pairs.filter((x) => x.m.faction < 0).length,
    feel,
    byDepth,
    peak,
    swornPeople: alive.filter((p) => p.sworn && p.sworn.some((id) => w.people[id].died < 0)).length,
    swornPairs,
    contests,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const n = Number(process.argv[2] ?? 4);
  const years = Number(process.argv[3] ?? 200);
  const seeds = Array.from({ length: n }, (_, i) => `Equilibrium ${i + 1}`);
  const T = DEFAULT_SIM_TUNING;
  // Alternate which runs first, so warming up does not count against one side.
  const runs: ReturnType<typeof mastersRun>[] = [];
  const none: ReturnType<typeof mastersRun>[] = [];
  seeds.forEach((s, i) => {
    const off = () => none.push(mastersRun(s, years, { ...T, ...OFF }));
    if (i % 2) off();
    runs.push(mastersRun(s, years, T));
    if (!(i % 2)) off();
  });
  const sum = (rs: typeof runs, f: (r: (typeof runs)[number]) => number) => rs.reduce((a, r) => a + f(r), 0);
  const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : '–');
  const one = (a: number, b: number) => (b ? (a / b).toFixed(1) : '–');
  const stat = (k: string) => sum(runs, (r) => r.stats[k] ?? 0);
  const pairs = sum(runs, (r) => r.pairs);
  console.log(`\nMasters, sworn kin and rivals: ${n} seeds, ${years} years (docs/14 §3.2).\n`);
  console.log('| Measure | Value |');
  console.log('|---|---|');
  const ended = ['surpassed', 'parted', 'died', 'dismissed'].map((k) => stat(`master.${k}`));
  const rows: [string, string][] = [
    ['Disciples taken', `${stat('master.taken')}`],
    ['…refused by the young one', `${stat('master.refused')}`],
    ['Teaching ended: the disciple caught up / left the house / one died / sent away', ended.join(' / ')],
    ['The young (rooted, of an age to be taken) taught now', pct(sum(runs, (r) => r.youngTaught), sum(runs, (r) => r.young))],
    ['Those able to teach who teach now', pct(sum(runs, (r) => r.masters), sum(runs, (r) => r.able))],
    ['Disciples per master now', one(pairs, sum(runs, (r) => r.masters))],
    ['Disciples of their master\'s element', pct(sum(runs, (r) => r.sameElement), pairs)],
    ['…close kin of their master', pct(sum(runs, (r) => r.kin), pairs)],
    ['…whose master leads their house', pct(sum(runs, (r) => r.leader), pairs)],
    ['…of a master with no house', pct(sum(runs, (r) => r.rogue), pairs)],
    ['People with sworn kin', pct(sum(runs, (r) => r.swornPeople), sum(runs, (r) => r.alive))],
    ['Sworn pairs, per 100 people', one(100 * sum(runs, (r) => r.swornPairs), sum(runs, (r) => r.alive))],
    ['Oaths sworn in all', `${stat('sworn')}`],
    ['Contests (heir passed over, election lost) in all', `${stat('rivalled')}`],
    ['…right after: rivals / enemies / kin / friends / none', ['rival', 'enemy', 'kin', 'friend', 'none'].map((k) => sum(runs, (r) => r.contests[k])).join(' / ')],
  ];
  for (const [k, v] of rows) console.log(`| ${k} | ${v} |`);
  console.log(`\nWhat disciples feel for the master teaching them (${pairs} pairs), on average:\n`);
  console.log('| Affection | Trust | Respect | Gratitude | Resentment |');
  console.log('|---|---|---|---|---|');
  const f = (k: keyof (typeof runs)[number]['feel']) => one(sum(runs, (r) => r.feel[k]), pairs);
  console.log(`| ${f('affection')} | ${f('trust')} | ${f('respect')} | ${f('gratitude')} | ${f('resentment')} |`);
  console.log('\nRealm reached by those who lived to 60 or more (living or dead), by the depth of their roots in their own element:\n');
  console.log('| Depth of root | Ever taught: people | …mean realm | Never taught: people | …mean realm |');
  console.log('|---|---|---|---|---|');
  for (let d = 1; d <= 5; d++) {
    const g = (k: 'taught' | 'not', x: 'n' | 'realm') => sum(runs, (r) => r.byDepth[d][k][x]);
    if (!g('taught', 'n') && !g('not', 'n')) continue;
    console.log(`| ${d}${d === 5 ? '+' : ''} | ${g('taught', 'n')} | ${one(g('taught', 'realm'), g('taught', 'n'))} | ${g('not', 'n')} | ${one(g('not', 'realm'), g('not', 'n'))} |`);
  }
  console.log('\nLiving cultivators who believe the right peak season for their element (within one solar term):\n');
  console.log('| Taught now | Taught before | Never taught |');
  console.log('|---|---|---|');
  const pk = (k: 'now' | 'before' | 'never') => `${pct(sum(runs, (r) => r.peak[k][0]), sum(runs, (r) => r.peak[k][1]))} of ${sum(runs, (r) => r.peak[k][1])}`;
  console.log(`| ${pk('now')} | ${pk('before')} | ${pk('never')} |`);
  const per100 = (rs: typeof runs) => ((100 * sum(rs, (r) => r.ms)) / sum(rs, (r) => r.living)).toFixed(2);
  console.log(`\nCost: ${per100(runs)} ms a year for every 100 people alive, against ${per100(none)} ms with no one teaching or swearing (wall time, one run each, taking turns; the worlds differ, so noisy to about 10%).`);
}
