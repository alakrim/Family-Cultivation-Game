// Browser-safe simulation runner (docs/11-engine-brief.md §2 E2).
// Runs in both a browser (after tools/engine/build.mjs strips types) and Node.
// Zero Node-only imports: uses only the standard global `performance`.

import { createWorld } from '../sim/world.ts';
import { runYears } from '../sim/step.ts';
import { DEFAULT_SIM_TUNING } from '../sim/tuning.ts';

export interface BrowserRunResult {
  seed: string;
  years: number;
  hashes: string[];
  finalHash: string;
  totalMs: number;
  msPerYear: number;
  peopleCount: number;
  livingCount: number;
  chronicleCount: number;
}

/** Create a world from `seed`, run it for `years` years, and return its yearly hashes and timing. */
export function runWorldInBrowser(seed: string, years: number): BrowserRunResult {
  const t0 = performance.now();
  const w = createWorld(seed, { tuning: DEFAULT_SIM_TUNING });
  runYears(w, years, DEFAULT_SIM_TUNING);
  const totalMs = performance.now() - t0;
  return {
    seed,
    years,
    hashes: w.hashes.slice(),
    finalHash: w.hashes[w.hashes.length - 1] ?? '',
    totalMs,
    msPerYear: years > 0 ? totalMs / years : 0,
    peopleCount: w.people.length,
    livingCount: w.living.length,
    chronicleCount: w.chronicle.length,
  };
}
