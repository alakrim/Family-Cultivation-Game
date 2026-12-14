// E4: Where the time goes — V8 CPU profiler breakdown by file and function,
// plus early (years 1-50) vs late (years 250-300) scaling comparison
// (docs/11-engine-brief.md §2 E4).
//
//   npm run engine:profile
//   npm run engine:profile -- "Crimson Winter" 300

import { Session } from 'node:inspector/promises';
import { performance } from 'node:perf_hooks';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createWorld } from '../../src/sim/world.ts';
import { runYears } from '../../src/sim/step.ts';
import { DEFAULT_SIM_TUNING as T } from '../../src/sim/tuning.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

interface CallFrame {
  functionName: string;
  scriptId: string;
  url: string;
  lineNumber: number;
  columnNumber: number;
}

interface ProfileNode {
  id: number;
  callFrame: CallFrame;
  hitCount?: number;
  children?: number[];
}

interface CpuProfile {
  nodes: ProfileNode[];
  startTime: number;
  endTime: number;
  samples?: number[];
  timeDeltas?: number[];
}

interface AggregatedProfile {
  wallMs: number;
  activeUs: number;
  sampleCount: number;
  byFile: Map<string, number>; // file -> self microseconds
  byFn: Map<string, { name: string; file: string; line: number; us: number }>;
}

function normalizeFile(frame: CallFrame): string {
  const fn = frame.functionName;
  if (fn === '(garbage collector)') return '(garbage collector)';
  if (fn === '(program)') return '(V8 runtime)';
  if (fn === '(idle)') return '(idle)';
  const url = frame.url || '';
  if (!url) return '(V8 / built-in)';
  if (url.startsWith('node:')) return url;
  if (url.startsWith('file://')) {
    try {
      const abs = fileURLToPath(url);
      const rel = relative(ROOT, abs);
      return rel.startsWith('..') ? abs : rel;
    } catch {
      return url;
    }
  }
  return url;
}

function aggregate(profile: CpuProfile, wallMs: number): AggregatedProfile {
  const nodeById = new Map<number, ProfileNode>();
  for (const n of profile.nodes) nodeById.set(n.id, n);

  const samples = profile.samples ?? [];
  const deltas = profile.timeDeltas ?? [];
  const byFile = new Map<string, number>();
  const byFn = new Map<string, { name: string; file: string; line: number; us: number }>();
  let activeUs = 0;

  for (let i = 0; i < samples.length; i++) {
    const node = nodeById.get(samples[i]);
    if (!node) continue;
    const us = deltas[i] ?? 0;
    if (us <= 0) continue;
    const frame = node.callFrame;
    if (frame.functionName === '(idle)') continue;

    const file = normalizeFile(frame);
    if (file === 'node:inspector' || file.startsWith('node:inspector/') || file === 'tools/engine/profile.ts') continue;

    activeUs += us;
    byFile.set(file, (byFile.get(file) ?? 0) + us);

    const name = frame.functionName || '(anonymous)';
    const line = frame.lineNumber >= 0 ? frame.lineNumber + 1 : 0;
    const key = `${file}:${line}:${name}`;
    const prev = byFn.get(key);
    if (prev) prev.us += us;
    else byFn.set(key, { name, file, line, us });
  }

  return { wallMs, activeUs, sampleCount: samples.length, byFile, byFn };
}

async function profileSection(session: Session, fn: () => void): Promise<AggregatedProfile> {
  await session.post('Profiler.start');
  const t0 = performance.now();
  fn();
  const wallMs = performance.now() - t0;
  const { profile } = (await session.post('Profiler.stop')) as { profile: CpuProfile };
  return aggregate(profile, wallMs);
}

const ms = (us: number) => (us / 1000).toFixed(1);
const pct = (us: number, total: number) => (total > 0 ? `${((us / total) * 100).toFixed(1)}%` : '0.0%');
const ratio = (lateUs: number, earlyUs: number) => (earlyUs > 0 ? `${(lateUs / earlyUs).toFixed(1)}x` : 'new');

const args = process.argv.slice(2);
const seed = args[0] ?? 'Crimson Winter';
const years = args[1] && /^\d+$/.test(args[1]) ? Number(args[1]) : 300;
const sliceYears = Math.min(50, Math.floor(years / 2));

const session = new Session();
session.connect();
await session.post('Profiler.enable');
await session.post('Profiler.setSamplingInterval', { interval: 200 });

try {
  // 1. Full run: createWorld + years 1..N
  let fullWorld: ReturnType<typeof createWorld> | null = null;
  const full = await profileSection(session, () => {
    fullWorld = createWorld(seed, { tuning: T });
    runYears(fullWorld, years, T);
  });

  console.log(`### Simulation CPU profile (\`${seed}\`, ${years} years)\n`);
  console.log(
    `- Wall time: **${(full.wallMs / 1000).toFixed(2)}s** (**${(full.wallMs / years).toFixed(1)} ms/yr**), ` +
      `sampled active CPU: ${(full.activeUs / 1000).toFixed(0)} ms (${full.sampleCount} samples at 200 us)`,
  );
  console.log(
    `- End state (year ${fullWorld!.year}): ${fullWorld!.people.length} people (${fullWorld!.living.length} living), ` +
      `${fullWorld!.factions.filter((f) => f.ended < 0).length}/${fullWorld!.factions.length} living factions, ` +
      `${fullWorld!.chronicle.length} chronicle events, hash \`${fullWorld!.hashes[fullWorld!.hashes.length - 1]}\`\n`,
  );

  // Share by file
  console.log('#### Self time by file (full run)\n');
  console.log('| File | Self ms | Share |');
  console.log('|---|---:|---:|');
  const fileRows = [...full.byFile.entries()].sort((a, b) => b[1] - a[1]);
  for (const [file, us] of fileRows) {
    if (us / full.activeUs < 0.002) continue; // skip <0.2% noise
    console.log(`| \`${file}\` | ${ms(us)} | ${pct(us, full.activeUs)} |`);
  }

  // Top 20 functions
  console.log('\n#### Top 20 functions by self time (full run)\n');
  console.log('| # | Function | Location | Self ms | Share |');
  console.log('|---:|---|---|---:|---:|');
  const fnRows = [...full.byFn.values()].sort((a, b) => b.us - a.us).slice(0, 20);
  fnRows.forEach((r, idx) => {
    const loc = r.line > 0 ? `${r.file}:${r.line}` : r.file;
    console.log(`| ${idx + 1} | \`${r.name}\` | \`${loc}\` | ${ms(r.us)} | ${pct(r.us, full.activeUs)} |`);
  });

  // 2. Early vs late growth comparison (years 1..50 vs years (N-50)..N)
  if (years >= 100) {
    const w2 = createWorld(seed, { tuning: T });
    const early = await profileSection(session, () => runYears(w2, sliceYears, T));
    const earlyLiving = w2.living.length;
    const earlyPeople = w2.people.length;
    const earlyChron = w2.chronicle.length;

    const midYears = years - 2 * sliceYears;
    if (midYears > 0) runYears(w2, midYears, T);

    const lateStart = years - sliceYears;
    const late = await profileSection(session, () => runYears(w2, sliceYears, T));
    const lateLiving = w2.living.length;
    const latePeople = w2.people.length;
    const lateChron = w2.chronicle.length;

    console.log(`\n#### Early (years 1–${sliceYears}) vs Late (years ${lateStart + 1}–${years})\n`);
    console.log('| Slice | Wall time | ms/yr | Living at end | Total people | Chronicle events |');
    console.log('|---|---:|---:|---:|---:|---:|');
    console.log(
      `| Years 1–${sliceYears} | ${(early.wallMs / 1000).toFixed(2)}s | ${(early.wallMs / sliceYears).toFixed(1)} | ${earlyLiving} | ${earlyPeople} | ${earlyChron} |`,
    );
    console.log(
      `| Years ${lateStart + 1}–${years} | ${(late.wallMs / 1000).toFixed(2)}s | ${(late.wallMs / sliceYears).toFixed(1)} | ${lateLiving} | ${latePeople} | ${lateChron} |`,
    );

    console.log(`\n#### Growth by file (years 1–${sliceYears} vs ${lateStart + 1}–${years})\n`);
    console.log('| File | Early ms | Early % | Late ms | Late % | Late / Early |');
    console.log('|---|---:|---:|---:|---:|---:|');
    const allFiles = new Set([...early.byFile.keys(), ...late.byFile.keys()]);
    const growthFiles = [...allFiles]
      .map((file) => ({
        file,
        e: early.byFile.get(file) ?? 0,
        l: late.byFile.get(file) ?? 0,
      }))
      .filter((r) => r.e / early.activeUs >= 0.005 || r.l / late.activeUs >= 0.005)
      .sort((a, b) => b.l - a.l);

    for (const r of growthFiles) {
      console.log(
        `| \`${r.file}\` | ${ms(r.e)} | ${pct(r.e, early.activeUs)} | ${ms(r.l)} | ${pct(r.l, late.activeUs)} | ${ratio(r.l, r.e)} |`,
      );
    }

    console.log(`\n#### Top 15 functions in late slice (years ${lateStart + 1}–${years}) vs early\n`);
    console.log('| # | Function | Location | Early ms | Late ms | Late % | Late / Early |');
    console.log('|---:|---|---|---:|---:|---:|---:|');
    const lateTopFns = [...late.byFn.values()].sort((a, b) => b.us - a.us).slice(0, 15);
    lateTopFns.forEach((r, idx) => {
      const key = `${r.file}:${r.line}:${r.name}`;
      const eUs = early.byFn.get(key)?.us ?? 0;
      const loc = r.line > 0 ? `${r.file}:${r.line}` : r.file;
      console.log(
        `| ${idx + 1} | \`${r.name}\` | \`${loc}\` | ${ms(eUs)} | ${ms(r.us)} | ${pct(r.us, late.activeUs)} | ${ratio(r.us, eUs)} |`,
      );
    });
  }
} finally {
  await session.post('Profiler.disable');
  session.disconnect();
}
