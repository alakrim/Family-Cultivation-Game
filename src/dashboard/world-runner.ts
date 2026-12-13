// Child-process world runner for the tuning dashboard's "One world" page
// (docs/07 §1.4 & §3.3). Reads only the simulation surface listed in §1.4 and
// emits newline-delimited JSON samples every 10 years plus the final snapshot.
//
//   node src/dashboard/world-runner.ts "Crimson Winter" 300 [10]
//
// Unsaved tuning numbers reach this process through CULTIVATION_TUNING_OVERRIDES.

import { createWorld } from '../sim/world.ts';
import { runYears } from '../sim/step.ts';
import { alive } from '../sim/people.ts';
import { REALM_KEYS, REALM_NAMES } from '../sim/types.ts';
import type { World } from '../sim/types.ts';

const args = process.argv.slice(2);
const seed = args[0] !== undefined && args[0] !== '' ? args[0] : 'Crimson Winter';
const years = Number(args[1] ?? 300);
const stepYears = Number(args[2] ?? 10);

if (!Number.isInteger(years) || years < 1 || years > 1000) {
  console.error(`world-runner: years must be an integer between 1 and 1000, got ${JSON.stringify(args[1])}`);
  process.exit(1);
}
if (!Number.isInteger(stepYears) || stepYears < 1 || stepYears > 100) {
  console.error(`world-runner: stepYears must be an integer between 1 and 100, got ${JSON.stringify(args[2])}`);
  process.exit(1);
}

process.stdout.on('error', (err: NodeJS.ErrnoException) => {
  if (err.code === 'EPIPE') process.exit(0);
});

function emit(obj: unknown): void {
  process.stdout.write(`${JSON.stringify(obj)}\n`);
}

function deathStatsSnapshot(w: World): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(w.stats)) {
    if (k.startsWith('death.')) out[k.slice('death.'.length)] = v;
  }
  return out;
}

function sampleWorld(
  w: World,
  prevChronicleLen: number,
  prevDeaths: Record<string, number>,
  windowYears: number,
) {
  const livingAlive = w.living.filter(alive);
  const realms = [0, 1, 2, 3, 4, 5, 6].map(() => 0);
  for (const p of livingAlive) {
    if (p.realm >= 0 && p.realm < realms.length) realms[p.realm]++;
  }

  const activeFactions = w.factions.filter((f) => f.ended < 0);
  let families = 0;
  let sects = 0;
  let mercenaries = 0;
  for (const f of activeFactions) {
    if (f.kind === 'family') families++;
    else if (f.kind === 'sect') sects++;
    else if (f.kind === 'mercenary') mercenaries++;
  }

  const ownedBy = new Map<number, number>();
  let heldCounties = 0;
  for (const c of w.counties) {
    if (c.owner >= 0) {
      heldCounties++;
      ownedBy.set(c.owner, (ownedBy.get(c.owner) ?? 0) + 1);
    }
  }

  let largestCounties = 0;
  let largestFactionId = -1;
  for (const f of activeFactions) {
    const count = ownedBy.get(f.id) ?? 0;
    if (count > largestCounties) {
      largestCounties = count;
      largestFactionId = f.id;
    }
  }
  const totalCounties = w.counties.length;
  const largestShare = totalCounties > 0 ? Math.floor((largestCounties * 100) / totalCounties) : 0;

  let decadeWars = 0;
  let decadeCountiesTaken = 0;
  for (let i = prevChronicleLen; i < w.chronicle.length; i++) {
    const kind = w.chronicle[i].kind;
    if (kind === 'war.declared') decadeWars++;
    else if (kind === 'county.taken' || kind === 'peace.county' || kind === 'revolt') decadeCountiesTaken++;
  }

  const currentDeaths = deathStatsSnapshot(w);
  const decadeDeaths: Record<string, number> = {};
  for (const [cause, total] of Object.entries(currentDeaths)) {
    const delta = total - (prevDeaths[cause] ?? 0);
    if (delta > 0) decadeDeaths[cause] = delta;
  }

  return {
    type: 'sample',
    year: w.year,
    windowYears,
    totalAlive: livingAlive.length,
    cultivatorsAlive: livingAlive.length - realms[0],
    realms,
    factions: {
      total: activeFactions.length,
      family: families,
      sect: sects,
      mercenary: mercenaries,
    },
    counties: {
      total: totalCounties,
      held: heldCounties,
      largest: largestCounties,
      largestShare,
      largestFaction: largestFactionId >= 0 ? w.factions[largestFactionId].name : null,
    },
    decadeWars,
    decadeCountiesTaken,
    decadeDeaths,
    hash: w.hashes.length > 0 ? w.hashes[w.hashes.length - 1] : null,
  };
}

const t0 = Date.now();
const w = createWorld(seed);

emit({
  type: 'meta',
  seed,
  seedNum: w.seed,
  years,
  stepYears,
  counties: w.counties.length,
  realmNames: [...REALM_NAMES],
  realmKeys: [...REALM_KEYS],
});

let prevChronicleLen = w.chronicle.length;
let prevDeaths = deathStatsSnapshot(w);

// Initial state at year 0.
emit(sampleWorld(w, prevChronicleLen, prevDeaths, 0));

for (let done = 0; done < years; ) {
  const n = Math.min(stepYears, years - done);
  prevChronicleLen = w.chronicle.length;
  prevDeaths = deathStatsSnapshot(w);
  runYears(w, n);
  done += n;
  emit(sampleWorld(w, prevChronicleLen, prevDeaths, n));
}

// Build final faction summary from living members, counties and active factions.
const livingAlive = w.living.filter(alive);
const membersByFaction = new Map<number, { count: number; bestRealm: number }>();
for (const p of livingAlive) {
  if (p.faction < 0) continue;
  const entry = membersByFaction.get(p.faction) ?? { count: 0, bestRealm: 0 };
  entry.count++;
  if (p.realm > entry.bestRealm) entry.bestRealm = p.realm;
  membersByFaction.set(p.faction, entry);
}

const countiesByFaction = new Map<number, number>();
for (const c of w.counties) {
  if (c.owner >= 0) countiesByFaction.set(c.owner, (countiesByFaction.get(c.owner) ?? 0) + 1);
}

const activeFactions = w.factions
  .filter((f) => f.ended < 0)
  .map((f) => {
    const m = membersByFaction.get(f.id) ?? { count: 0, bestRealm: 0 };
    const leader = f.leader >= 0 ? w.people[f.leader] : null;
    const leaderName = leader ? `${leader.surname} ${leader.name}` : 'None';
    const leaderRealm = leader ? leader.realm : 0;
    const atWarWith = Object.entries(f.relations)
      .filter(([id, rel]) => rel.war && w.factions[Number(id)]?.ended < 0)
      .map(([id]) => w.factions[Number(id)].name);
    return {
      id: f.id,
      name: f.name,
      kind: f.kind,
      founded: f.founded,
      counties: countiesByFaction.get(f.id) ?? 0,
      members: m.count,
      bestRealm: m.bestRealm,
      leaderName,
      leaderRealm,
      atWarWith,
    };
  })
  .sort((a, b) => b.counties - a.counties || b.members - a.members || a.id - b.id);

const kindCounts: Record<string, number> = {};
const chronicle = w.chronicle.map((e, index) => {
  kindCounts[e.kind] = (kindCounts[e.kind] ?? 0) + 1;
  return {
    index,
    year: e.year,
    term: e.term,
    kind: e.kind,
    text: e.text,
    why: e.why ?? '',
    notability: e.notability,
  };
});

const deathCauses = Object.keys(deathStatsSnapshot(w)).sort();

emit({
  type: 'done',
  seed,
  seedNum: w.seed,
  years: w.year,
  elapsedMs: Date.now() - t0,
  finalHash: w.hashes.length > 0 ? w.hashes[w.hashes.length - 1] : null,
  factions: activeFactions,
  endedFactionsCount: w.factions.filter((f) => f.ended >= 0).length,
  chronicle,
  chronicleKinds: Object.entries(kindCounts)
    .map(([kind, count]) => ({ kind, count }))
    .sort((a, b) => b.count - a.count || a.kind.localeCompare(b.kind)),
  deathCauses,
  stats: { ...w.stats },
});
