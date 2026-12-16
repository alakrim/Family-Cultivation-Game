// E3: Measure save size breakdown and save/load speed at years 100 and 300
// (docs/11-engine-brief.md §2 E3). E5: the compressed save, its time to compress and
// decompress, and the text a browser keeps (base64). The world uses the map's geography, as
// the game does.
//
//   npm run engine:save
//   npm run engine:save -- "Crimson Winter"

import { performance } from 'node:perf_hooks';
import { gzipSync } from 'node:zlib';

import { createMapWorld } from '../../src/map/adapter.ts';
import { runYears } from '../../src/sim/step.ts';
import { DEFAULT_SIM_TUNING as T } from '../../src/sim/tuning.ts';
import { bytesToBase64, loadCompressed, loadWorld, saveCompressed, saveWorld } from '../../src/engine/save.ts';
import type { World } from '../../src/sim/types.ts';

function kb(bytes: number): string {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function mb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function pct(part: number, total: number): string {
  return `${((part / total) * 100).toFixed(1)}%`;
}

function measureWorld(w: World, iters = 5) {
  // Warmup once, then average save/load time.
  const sample = saveWorld(w);
  loadWorld(sample);

  let saveMsTotal = 0;
  let loadMsTotal = 0;
  let text = sample;
  for (let i = 0; i < iters; i++) {
    const t0 = performance.now();
    text = saveWorld(w);
    const t1 = performance.now();
    loadWorld(text);
    const t2 = performance.now();
    saveMsTotal += t1 - t0;
    loadMsTotal += t2 - t1;
  }

  const totalBytes = Buffer.byteLength(text, 'utf8');
  const gzipBytes = gzipSync(text).length;

  // Per-field byte breakdown of the serialized world object.
  const fields: [string, unknown][] = [
    ['chronicle', w.chronicle],
    ['people', w.people],
    ['news', w.news ?? null],
    ['factions', w.factions],
    ['geo', w.geo],
    ['counties', w.counties],
    ['laws', w.laws],
    ['treasures', w.treasures ?? []],
    ['hashes', w.hashes],
    ['adjacency', w.adjacency],
    ['stats', w.stats],
  ];

  const breakdown = fields
    .map(([name, val]) => ({ name, bytes: Buffer.byteLength(JSON.stringify(val), 'utf8') }))
    .sort((a, b) => b.bytes - a.bytes);

  const accounted = breakdown.reduce((a, b) => a + b.bytes, 0);
  breakdown.push({ name: 'envelope/other', bytes: Math.max(0, totalBytes - accounted) });

  // Sub-breakdown of people (dead vs living) and news (witnesses vs byFaction).
  const livingPeople = w.people.filter((p) => p.died < 0);
  const deadPeople = w.people.filter((p) => p.died >= 0);
  const livingBytes = Buffer.byteLength(JSON.stringify(livingPeople), 'utf8');
  const deadBytes = Buffer.byteLength(JSON.stringify(deadPeople), 'utf8');

  const newsWitnessBytes = w.news ? Buffer.byteLength(JSON.stringify(w.news.witnesses), 'utf8') : 0;
  const newsByFactionBytes = w.news ? Buffer.byteLength(JSON.stringify(w.news.byFaction), 'utf8') : 0;
  const chronTextBytes = Buffer.byteLength(JSON.stringify(w.chronicle.map((e) => e.text)), 'utf8');

  return {
    year: w.year,
    totalBytes,
    gzipBytes,
    saveMs: saveMsTotal / iters,
    loadMs: loadMsTotal / iters,
    breakdown,
    counts: {
      people: w.people.length,
      living: livingPeople.length,
      dead: deadPeople.length,
      factions: w.factions.length,
      chronicle: w.chronicle.length,
      witnesses: w.news?.witnesses.length ?? 0,
      newsItems: w.news ? Object.values(w.news.byFaction).reduce((a, arr) => a + arr.length, 0) : 0,
    },
    sub: { livingBytes, deadBytes, newsWitnessBytes, newsByFactionBytes, chronTextBytes },
  };
}

/** E5: the compressed save, averaged over a few runs after a warm-up. */
async function measureCompressed(w: World, iters = 5) {
  let bytes = await saveCompressed(w);
  await loadCompressed(bytes);
  let packMs = 0;
  let unpackMs = 0;
  for (let i = 0; i < iters; i++) {
    const t0 = performance.now();
    bytes = await saveCompressed(w);
    const t1 = performance.now();
    await loadCompressed(bytes);
    unpackMs += performance.now() - t1;
    packMs += t1 - t0;
  }
  return { year: w.year, bytes: bytes.length, base64: bytesToBase64(bytes).length, packMs: packMs / iters, unpackMs: unpackMs / iters };
}

const seed = process.argv[2] ?? 'Crimson Winter';
const w = createMapWorld(seed, { tuning: T });

runYears(w, 100, T);
const at100 = measureWorld(w);
const gz100 = await measureCompressed(w);

runYears(w, 200, T);
const at300 = measureWorld(w);
const gz300 = await measureCompressed(w);

console.log(`### Save and load measurements (\`${seed}\`)\n`);
console.log('| Year | Raw JSON | Gzipped | Save (ms) | Load (ms) | People (living / dead) | Chronicle events | News items |');
console.log('|---:|---:|---:|---:|---:|---|---:|---:|');
for (const m of [at100, at300]) {
  console.log(
    `| ${m.year} | ${mb(m.totalBytes)} (${kb(m.totalBytes)}) | ${mb(m.gzipBytes)} (${kb(m.gzipBytes)}) | ${m.saveMs.toFixed(1)} | ${m.loadMs.toFixed(1)} | ${m.counts.people} (${m.counts.living} / ${m.counts.dead}) | ${m.counts.chronicle} | ${m.counts.newsItems} |`,
  );
}

console.log('\n#### Compressed saves (E5: `saveCompressed`, `loadCompressed`)\n');
console.log('| Year | Raw JSON, characters | Compressed | As base64 text (what a browser keeps) | Compress, with saving (ms) | Decompress, with loading (ms) |');
console.log('|---:|---:|---:|---:|---:|---:|');
for (const [m, g] of [[at100, gz100], [at300, gz300]] as const) {
  console.log(`| ${g.year} | ${m.totalBytes.toLocaleString('en')} | ${kb(g.bytes)} | ${g.base64.toLocaleString('en')} | ${g.packMs.toFixed(1)} | ${g.unpackMs.toFixed(1)} |`);
}

for (const m of [at100, at300]) {
  console.log(`\n#### Size breakdown at year ${m.year} (${mb(m.totalBytes)} raw, ${mb(m.gzipBytes)} gzipped)\n`);
  console.log('| Part | Size | Share | Detail |');
  console.log('|---|---:|---:|---|');
  for (const row of m.breakdown) {
    let detail = '';
    if (row.name === 'people') detail = `living ${kb(m.sub.livingBytes)}, dead ${kb(m.sub.deadBytes)}`;
    else if (row.name === 'chronicle') detail = `${m.counts.chronicle} events (rendered text alone: ${kb(m.sub.chronTextBytes)})`;
    else if (row.name === 'news') detail = `witnesses ${kb(m.sub.newsWitnessBytes)} (${m.counts.witnesses} records), byFaction ${kb(m.sub.newsByFactionBytes)}`;
    else if (row.name === 'geo') detail = `${w.geo.counties.length} counties, ${w.geo.edges.length} edges`;
    console.log(`| ${row.name} | ${kb(row.bytes)} | ${pct(row.bytes, m.totalBytes)} | ${detail} |`);
  }
}
