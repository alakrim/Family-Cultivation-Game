// Minds (docs/15 §3.1–3.2, M1): wit, the tiers of attention, and what people read of each
// other's minds. Over several seeds: how wit is spread among the living and by realm; who is given
// the most thought (tiers), and what they are (heads, realm, age, mortals); how close readings come
// to the truth by the watcher's wit and the watched one's hiding, and whether sureness means being
// right; heads who keep a sharp adviser; and whether houses with sharper councils fare better from
// the middle of the run to its end.
//
//   npm run minds                (4 seeds, 200 years)
//   npm run minds -- 8 300

import { createWorld } from '../src/sim/world.ts';
import { runYears } from '../src/sim/step.ts';
import { TRAITS, type World } from '../src/sim/types.ts';
import { age, alive, members } from '../src/sim/people.ts';
import { council } from '../src/sim/factions.ts';
import { advisorOf, hideOf, witBand, witOf } from '../src/sim/minds.ts';
import { DEFAULT_SIM_TUNING as T } from '../src/sim/tuning.ts';

const SEEDS = ['Crimson Winter', 'Jade Moon', 'Ashen Peak', 'Silent Pine', 'Gilded Crane', 'Cold Dew Valley', 'Moon Crane', 'Autumn Lantern', 'Broken Reed Pass', 'Mist of Red Cliff', 'Rain Over North Gorge', 'Iron Lotus'];
const [n = '4', years = '200'] = process.argv.slice(2);
const seeds = SEEDS.slice(0, Math.max(1, Math.min(SEEDS.length, Number(n))));
const Y = Math.max(20, Number(years));
const BANDS = ['brilliant', 'sharp', 'ordinary', 'dull'] as const;
const REALMS = ['Mortal', 'Body', 'Qi', 'Foundation', 'Spirit Ref.', 'Yang Spirit', 'Void'];

const mean = (a: number[]) => (a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : 0);
const pct = (a: number, b: number) => (b ? `${Math.round((a * 100) / b)}%` : '-');
const median = (a: number[]) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : 0);

const band: Record<string, number> = {};
const byRealm: number[][] = REALMS.map(() => []);
let living = 0;
const tierRows: string[] = [];
const tierOf: Record<number, { n: number; heads: number; realm: number[]; age: number[]; wit: number[]; mortals: number }> = {};
// Readings: error by watcher band and by hiding.
const err: Record<string, number[]> = {};
const aim: Record<string, [number, number]> = {};
const sureErr: Record<string, number[]> = {};
const face: Record<string, number[]> = {};
let advisers = 0;
let heads = 0;
const adviserWit: number[] = [];
const membersWit: number[] = [];
const growth: { wit: number; grew: number }[] = [];
const t0 = Date.now();

const hideBand = (h: number) => (h >= 60 ? 'hides well (60+)' : h >= 40 ? 'hides some (40–59)' : 'open (<40)');
const sureBand = (s: number) => (s >= 75 ? 'sure (75+)' : s >= 40 ? 'fairly sure (40–74)' : 'unsure (<40)');
const add = (m: Record<string, number[]>, k: string, v: number) => (m[k] ??= []).push(v);

/** The council's wit: the mean of its seats, the head's counted once. */
function councilWit(w: World, fid: number): number | null {
  const f = w.factions[fid];
  if (f.ended >= 0) return null;
  const people = members(w, fid);
  if (!people.length) return null;
  return mean(council(w, T, f, people).map((s) => witOf(w, T, s.p)));
}

for (const seed of seeds) {
  const w = createWorld(seed);
  runYears(w, Y >> 1, T);
  const mid = new Map<number, { wit: number; size: number }>();
  for (const f of w.factions) {
    const cw = councilWit(w, f.id);
    if (cw !== null) mid.set(f.id, { wit: cw, size: members(w, f.id).length });
  }
  runYears(w, Y - (Y >> 1), T);
  for (const [fid, m] of mid) {
    const f = w.factions[fid];
    const now = f.ended >= 0 ? 0 : members(w, fid).length;
    growth.push({ wit: m.wit, grew: Math.round(((now - m.size) * 100) / Math.max(1, m.size)) });
  }
  const live = w.living.filter((p) => alive(p) && age(w, p) >= 16);
  living += live.length;
  const counts = [0, 0, 0];
  for (const p of live) {
    const wit = witOf(w, T, p);
    band[witBand(T, wit)] = (band[witBand(T, wit)] ?? 0) + 1;
    byRealm[p.realm].push(wit);
    if (p.tier) {
      counts[p.tier - 1]++;
      const r = (tierOf[p.tier] ??= { n: 0, heads: 0, realm: [], age: [], wit: [], mortals: 0 });
      r.n++;
      if (p.faction >= 0 && w.factions[p.faction].leader === p.id) r.heads++;
      r.realm.push(p.realm);
      r.age.push(age(w, p));
      r.wit.push(wit);
      if (p.realm === 0) r.mortals++;
    }
    for (const x of p.reads ?? []) {
      const q = w.people[x.id];
      if (!alive(q)) continue;
      const e = mean(TRAITS.map((k, i) => Math.abs(x.traits[i] - q.personality[k])));
      const wb = witBand(T, wit);
      add(err, `by:${wb}`, e);
      add(err, `hide:${hideBand(hideOf(w, T, q))}`, e);
      add(sureErr, sureBand(x.sure), e);
      add(err, 'wit', Math.abs(x.wit - witOf(w, T, q)));
      // The face: how guileful and ruthless the well-hidden seem, against what they are.
      if (hideOf(w, T, q) >= 60) {
        const k = wb === 'brilliant' || wb === 'sharp' ? 'sharp or brilliant' : 'ordinary or dull';
        add(face, `${k}:guile:true`, q.personality.guile);
        add(face, `${k}:guile:seen`, x.traits[TRAITS.indexOf('guile')]);
        add(face, `${k}:ruthlessness:true`, q.personality.ruthlessness);
        add(face, `${k}:ruthlessness:seen`, x.traits[TRAITS.indexOf('ruthlessness')]);
        add(face, `${k}:loyalty:true`, q.personality.loyalty);
        add(face, `${k}:loyalty:seen`, x.traits[TRAITS.indexOf('loyalty')]);
      }
      const tw = q.wants?.[0]?.kind;
      if (tw) {
        const a = (aim[`by:${wb}`] ??= [0, 0]);
        a[1]++;
        if (x.want === tw) a[0]++;
        const h = (aim[`hide:${hideBand(hideOf(w, T, q))}`] ??= [0, 0]);
        h[1]++;
        if (x.want === tw) h[0]++;
      }
    }
  }
  for (const f of w.factions) {
    if (f.ended >= 0 || f.leader < 0) continue;
    const head = w.people[f.leader];
    if (!alive(head)) continue;
    heads++;
    const people = members(w, f.id);
    // The adviser, if any, is the last seat: the one the head chose beyond the elders.
    const seats = council(w, T, f, people);
    const last = seats[seats.length - 1];
    const a = last && last.p.id !== head.id && advisorOf(w, T, f, head, new Set(seats.slice(0, -1).map((s) => s.p.id)))?.id === last.p.id ? last.p : null;
    if (a) {
      advisers++;
      adviserWit.push(witOf(w, T, a));
      membersWit.push(mean(people.filter((q) => age(w, q) >= 16 && q.id !== head.id).map((q) => witOf(w, T, q))));
    }
  }
  tierRows.push(`| ${seed} | ${live.length} | ${counts.join(' / ')} |`);
}

console.log(`# Minds: ${seeds.length} seeds, ${Y} years (${Date.now() - t0} ms)\n`);
console.log(`## Wit among the grown living (${living})\n`);
console.log(`| ${BANDS.join(' | ')} |\n|${BANDS.map(() => '---|').join('')}`);
console.log(`| ${BANDS.map((b) => `${band[b] ?? 0} (${pct(band[b] ?? 0, living)})`).join(' | ')} |`);
console.log(`\n| Realm | ${REALMS.join(' | ')} |\n|---|${REALMS.map(() => '---|').join('')}`);
console.log(`| People | ${byRealm.map((a) => a.length).join(' | ')} |`);
console.log(`| Mean wit | ${byRealm.map(mean).join(' | ')} |`);
console.log(`| Sharp or better | ${byRealm.map((a) => pct(a.filter((v) => v >= 72).length, a.length)).join(' | ')} |`);
console.log(`\n## Tiers at the end (tier 1 / 2 / 3)\n\n| Seed | Grown living | Tiers |\n|---|---|---|`);
for (const r of tierRows) console.log(r);
console.log(`\n| Tier | People | Heads of houses | Mortals | Mean realm | Median age | Mean wit |\n|---|---|---|---|---|---|---|`);
for (const k of [1, 2, 3]) {
  const r = tierOf[k];
  if (r) console.log(`| ${k} | ${r.n} | ${r.heads} | ${r.mortals} | ${(r.realm.reduce((a, b) => a + b, 0) / r.n).toFixed(1)} | ${median(r.age)} | ${mean(r.wit)} |`);
}
console.log(`\n## Readings: how far from the truth\n\nMean miss per trait (0..100 scale) and how often the strongest want was read rightly, for readings held at the end.\n`);
console.log('| Watcher | Readings | Miss per trait | Want read rightly |\n|---|---|---|---|');
for (const b of BANDS) if (err[`by:${b}`]) console.log(`| ${b} | ${err[`by:${b}`].length} | ${mean(err[`by:${b}`])} | ${aim[`by:${b}`] ? pct(...aim[`by:${b}`]) : '-'} |`);
console.log('\n| The one watched | Readings | Miss per trait | Want read rightly |\n|---|---|---|---|');
for (const h of ['open (<40)', 'hides some (40–59)', 'hides well (60+)']) if (err[`hide:${h}`]) console.log(`| ${h} | ${err[`hide:${h}`].length} | ${mean(err[`hide:${h}`])} | ${aim[`hide:${h}`] ? pct(...aim[`hide:${h}`]) : '-'} |`);
console.log('\n| Sureness | Readings | Miss per trait |\n|---|---|---|');
for (const s of ['sure (75+)', 'fairly sure (40–74)', 'unsure (<40)']) if (sureErr[s]) console.log(`| ${s} | ${sureErr[s].length} | ${mean(sureErr[s])} |`);
console.log(`\nWit read of others: miss ${mean(err.wit ?? [])} on average.`);
console.log('\nThe well-hidden (guile and wit together 60 or more): what they are, and what they seem.\n\n| Watchers | Readings | Guile: is / seems | Ruthlessness: is / seems | Loyalty: is / seems |\n|---|---|---|---|---|');
for (const k of ['ordinary or dull', 'sharp or brilliant']) if (face[`${k}:guile:true`]) console.log(`| ${k} | ${face[`${k}:guile:true`].length} | ${['guile', 'ruthlessness', 'loyalty'].map((tr) => `${mean(face[`${k}:${tr}:true`])} / ${mean(face[`${k}:${tr}:seen`])}`).join(' | ')} |`);
console.log(`\n## The sharp at the head's side\n\n${advisers} of ${heads} living heads keep an adviser beyond the elders; the adviser's true wit ${mean(adviserWit)}, against ${mean(membersWit)} for their house's grown members.`);
const sorted = [...growth].sort((a, b) => a.wit - b.wit);
const half = sorted.length >> 1;
const low = sorted.slice(0, half);
const high = sorted.slice(half);
console.log(`\n## Sharper councils (from year ${Y >> 1} to ${Y})\n\n| Councils | Houses | Mean council wit | Median change in members | Ended |\n|---|---|---|---|---|`);
console.log(`| Duller half | ${low.length} | ${mean(low.map((g) => g.wit))} | ${median(low.map((g) => g.grew))}% | ${low.filter((g) => g.grew === -100).length} |`);
console.log(`| Sharper half | ${high.length} | ${mean(high.map((g) => g.wit))} | ${median(high.map((g) => g.grew))}% | ${high.filter((g) => g.grew === -100).length} |`);
