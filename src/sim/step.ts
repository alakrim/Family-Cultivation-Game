// The clock (docs/02 §4). One tick is one xun, ten days; 36 make a year.
// Yearly work is spread over the year so no single tick does everything.

import type { World } from './types.ts';
import { hashString } from './util.ts';
import { type Tuning, DEFAULT_SIM_TUNING } from './tuning.ts';
import { deaths, births, growUp, marriages, rogues, fadeMemories } from './life.ts';
import { cultivate, breakthroughs } from './cultivation.ts';
import { economy } from './economy.ts';
import { factionYear, factionDecisions } from './factions.ts';
import { observeOthers } from './intel.ts';
import { treasureYear } from './treasures.ts';
import { seclusion } from './seclusion.ts';
import { temperYear } from './temper.ts';
import { wantsYear } from './wants.ts';
import { newsYear, newsDigest } from './news/index.ts';

export const XUN_PER_YEAR = 36;

/** A compact, stable picture of the state, hashed once a year to catch any drift. */
export function stateDigest(w: World): string {
  const people = w.living.map((p) => `${p.id}:${p.died}:${p.faction}:${p.county}:${p.realm}.${p.layer}.${p.progress}:${p.spouse}:${p.dissent}:${p.memories.length}`).join('|');
  const factions = w.factions.map((f) => `${f.id}:${f.ended}:${f.leader}:${f.seat}:${f.stones}:${f.grain}:${f.archivist}:${Object.entries(f.relations).map(([k, r]) => `${k}=${r.value}${r.war ? 'w' : ''}${r.alliance ? 'a' : ''}`).join(',')}`).join('|');
  const counties = w.counties.map((c) => `${c.owner}:${c.mortals}:${c.unrest}`).join('|');
  const treasures = (w.treasures ?? []).map((tr) => `${tr.id}:${tr.county}:${tr.holder}:${tr.keeper}:${tr.used ? 1 : 0}`).join('|');
  return `${w.year}#${w.people.length}#${w.chronicle.length}#${people}#${factions}#${counties}#${treasures}#${newsDigest(w)}`;
}

export function step(w: World, T: Tuning = DEFAULT_SIM_TUNING): void {
  const xun = w.tick % XUN_PER_YEAR;
  if (xun === 0) {
    w.living = w.living.filter((p) => p.died < 0);
    temperYear(w, T);
    deaths(w, T);
    growUp(w, T);
    births(w, T);
    marriages(w, T);
    rogues(w, T);
    fadeMemories(w, T);
    factionYear(w, T);
    observeOthers(w, T);
    wantsYear(w, T);
  }
  factionDecisions(w, T, xun);
  if (xun === 24) {
    seclusion(w, T);
    treasureYear(w, T);
    cultivate(w, T);
    breakthroughs(w, T);
  }
  if (xun === 27) economy(w, T);
  if (xun === XUN_PER_YEAR - 1) newsYear(w, T); // last, so it sees the whole year
  w.tick++;
  if (w.tick % XUN_PER_YEAR === 0) {
    w.hashes.push(hashString(stateDigest(w)));
    w.year++;
  }
}

export function runYears(w: World, years: number, T: Tuning = DEFAULT_SIM_TUNING): void {
  for (let i = 0; i < years * XUN_PER_YEAR; i++) step(w, T);
}
