// N1 measurement: who sees what happens, by event kind and by notability, and
// how many events go unseen (docs/08-news-brief.md §3 N1).
//
//   npm run news:witnesses            (4 seeds, 200 years)
//   npm run news:witnesses -- 6 300

import { createWorld } from '../../src/sim/world.ts';
import { runYears } from '../../src/sim/step.ts';
import type { NewsState } from '../../src/sim/news/types.ts';

const n = Number(process.argv[2] ?? 4);
const years = Number(process.argv[3] ?? 200);

let totalEvents = 0;
let totalSeen = 0;
let totalUnseen = 0;
let totalWitnesses = 0;
let totalDirectReports = 0;

const byNotability: Record<number, { seen: number; unseen: number }> = {};
const byKind: Record<string, { seen: number; unseen: number }> = {};

for (let i = 1; i <= n; i++) {
  const w = createWorld(`News ${i}`);
  runYears(w, years);
  const st = (w.news as NewsState).stats;
  totalEvents += st.eventsProcessed;
  totalSeen += st.eventsSeen;
  totalUnseen += st.eventsUnseen;
  totalWitnesses += st.witnessTotal;
  totalDirectReports += st.directReports;

  for (const [k, v] of Object.entries(st.byNotabilitySeen)) {
    const row = (byNotability[Number(k)] ??= { seen: 0, unseen: 0 });
    row.seen += v;
  }
  for (const [k, v] of Object.entries(st.byNotabilityUnseen)) {
    const row = (byNotability[Number(k)] ??= { seen: 0, unseen: 0 });
    row.unseen += v;
  }
  for (const [k, v] of Object.entries(st.byKindSeen)) {
    const row = (byKind[k] ??= { seen: 0, unseen: 0 });
    row.seen += v;
  }
  for (const [k, v] of Object.entries(st.byKindUnseen)) {
    const row = (byKind[k] ??= { seen: 0, unseen: 0 });
    row.unseen += v;
  }
}

const pct = (a: number, b: number) => `${Math.round((a * 100) / Math.max(1, b))}%`;

console.log(`### Witnesses over ${n} seeds, ${years} years\n`);
console.log(
  `Processed ${totalEvents.toLocaleString()} chronicle events: **${pct(totalSeen, totalEvents)}** seen by at least one person (${totalSeen.toLocaleString()} seen, ${totalUnseen.toLocaleString()} unseen), average ${(totalWitnesses / Math.max(1, totalSeen)).toFixed(1)} witnesses per seen event, ${totalDirectReports.toLocaleString()} first-hand reports reaching a faction leader.\n`,
);

console.log('| Notability | Events | Seen | Unseen | Seen (%) |');
console.log('|---|---:|---:|---:|---:|');
for (const level of Object.keys(byNotability)
  .map(Number)
  .sort((a, b) => a - b)) {
  const r = byNotability[level];
  const tot = r.seen + r.unseen;
  console.log(`| ${level} | ${tot} | ${r.seen} | ${r.unseen} | ${pct(r.seen, tot)} |`);
}

console.log('\n| Event kind (top 18 by count) | Events | Seen | Unseen | Seen (%) |');
console.log('|---|---:|---:|---:|---:|');
const topKinds = Object.entries(byKind)
  .map(([kind, r]) => ({ kind, seen: r.seen, unseen: r.unseen, total: r.seen + r.unseen }))
  .sort((a, b) => b.total - a.total || a.kind.localeCompare(b.kind))
  .slice(0, 18);
for (const r of topKinds) {
  console.log(`| ${r.kind} | ${r.total} | ${r.seen} | ${r.unseen} | ${pct(r.seen, r.total)} |`);
}
