// The clock (docs/02 §4). One tick is one xun, ten days; 36 make a year.
// Yearly work is spread over the year so no single tick does much (docs/05 §10,
// `npm run smoothness`): each person reckons their year on their own xun, each
// faction settles its year and decides on its own xun, and the world's own yearly
// passes each have a xun of their own.

import type { World } from './types.ts';
import { XUN_PER_YEAR } from './types.ts';
import { hashString } from './util.ts';
import { dueOn } from './people.ts';
import { type Tuning, DEFAULT_SIM_TUNING } from './tuning.ts';
import { deaths, births, growUp, marriages, rogues, fadeMemories } from './life.ts';
import { cultivate, breakthroughs } from './cultivation.ts';
import { economy } from './economy.ts';
import { factionYear, factionDecisions, commonEnemies } from './factions.ts';
import { observeOthers } from './intel.ts';
import { treasureYear } from './treasures.ts';
import { seclusion } from './seclusion.ts';
import { temperYear } from './temper.ts';
import { wantsYear } from './wants.ts';
import { journeys, setOut } from './journeys.ts';
import { bondsYear } from './bonds.ts';
import { mastersYear } from './masters.ts';
import { mindsYear, readYear } from './minds.ts';
import { schemesYear } from './schemes.ts';
import { setActiveTuning } from './chronicle.ts';
import { actionsDigest, ensureAccounting, stepActions } from './actions/index.ts';
import { ensureKnowingSync, knowingDigest } from './knowing/index.ts';
import * as news from './news/index.ts';

/**
 * The news lane may spread its work over the year by exporting `newsXun(w, T, xun)`, called
 * on every xun (docs/09 V0, docs/05 §1.1). Until it does, `newsYear` runs once, at the year's end.
 */
const newsXun = (news as { newsXun?: (w: World, T: Tuning, xun: number) => void }).newsXun;

export { XUN_PER_YEAR };

/** The xun of the year on which each of the world's own yearly passes runs. */
export const WORLD_XUN = { lives: 0, minds: 2, marriages: 9, intel: 18, treasures: 22, economy: 27, news: XUN_PER_YEAR - 1 } as const;
/** The year among others (bonds.ts) is spread over four xuns, a quarter of the people on each. */
export const BOND_XUNS: readonly number[] = [4, 13, 22, 31];

/** A compact, stable picture of the state, hashed once a year to catch any drift. */
export function stateDigest(w: World): string {
  const people = w.living
    .map(
      (p) =>
        `${p.id}:${p.died}:${p.faction}:${p.county}:${p.realm}.${p.layer}.${p.progress}:${p.spouse}:${p.dissent}:${p.memories.length}${
          p.journey ? `:${p.journey.to}.${p.journey.back ? 1 : 0}.${p.journey.next}.${p.journey.road}.${p.journey.tries}` : ''
        }${p.master !== undefined ? `:m${p.master}` : ''}${p.sworn?.length ? `:sw${p.sworn.join(',')}` : ''}${
          p.bonds?.length ? `:b${p.bonds.map((b) => `${b.id}.${b.warmth}.${b.trust}.${b.seen}`).join(',')}` : ''
        }${p.debts?.length ? `:d${p.debts.map((d) => `${d.to}.${d.weight}.${d.since}`).join(',')}` : ''}${
          p.witBorn !== undefined ? `:w${p.witBorn}` : ''
        }${p.tier ? `:t${p.tier}` : ''}${p.reads?.length ? `:r${p.reads.map((r) => `${r.id}.${r.wit}.${r.sure}.${r.year}`).join(',')}` : ''}`,
    )
    .join('|');
  const factions = w.factions
    .map(
      (f) =>
        `${f.id}:${f.ended}:${f.leader}:${f.seat}:${f.stones}:${f.grain}:${f.archivist}:${
          f.policy ? `p${f.policy.course ? `${f.policy.course.kind}.${f.policy.course.target}` : ''}.${f.policy.heir ?? ''}.${f.policy.treasureTo ?? ''}.${f.policy.mortalsPerCounty ?? ''}.${f.policy.noSchemes ? 1 : 0}:` : ''
        }${Object.entries(f.relations)
          .map(([k, r]) => `${k}=${r.value}${r.war ? 'w' : ''}${r.alliance ? 'a' : ''}`)
          .join(',')}`,
    )
    .join('|');
  const counties = w.counties.map((c) => `${c.owner}:${c.mortals}:${c.unrest}:${c.mortalStones ?? 0}`).join('|');
  const treasures = (w.treasures ?? []).map((tr) => `${tr.id}:${tr.county}:${tr.holder}:${tr.keeper}:${tr.used ? 1 : 0}`).join('|');
  const schemes = (w.schemes ?? []).map((s) => `${s.id}:${s.by}:${s.kind}:${s.target}:${s.steps}:${s.clues}:${s.next}:${s.until}`).join('|');
  return `${w.year}#${w.people.length}#${w.chronicle.length}#${people}#${factions}#${counties}#${treasures}#${schemes}#${news.newsDigest(w)}#${actionsDigest(w)}#${knowingDigest(w)}`;
}

export function step(w: World, T: Tuning = DEFAULT_SIM_TUNING): void {
  ensureKnowingSync();
  setActiveTuning(w, T);
  if (w.tick === 0) ensureAccounting(w);
  const xun = w.tick % XUN_PER_YEAR;
  // The world's year, one pass to a xun.
  if (xun === WORLD_XUN.lives) {
    w.living = w.living.filter((p) => p.died < 0);
    commonEnemies(w, T);
    deaths(w, T);
    growUp(w, T);
    births(w, T);
  }
  if (xun === WORLD_XUN.minds) mindsYear(w, T);
  if (xun === WORLD_XUN.marriages) {
    marriages(w, T);
    rogues(w, T);
  }
  if (xun === WORLD_XUN.intel) observeOthers(w, T);
  if (xun === WORLD_XUN.treasures) treasureYear(w, T);
  const slice = BOND_XUNS.indexOf(xun);
  if (slice >= 0) {
    bondsYear(w, T, slice, BOND_XUNS.length);
    mastersYear(w, T, slice, BOND_XUNS.length);
  }
  if (xun === WORLD_XUN.economy) economy(w, T);
  // Each person's year, on their own xun: take in the year, let memories fade, weigh
  // wants and fears, watch the people who matter (minds with a tier), scheme, set out
  // on a journey, withdraw or come out, cultivate, try to cross.
  const due = dueOn(w, xun);
  temperYear(w, T, due);
  fadeMemories(w, T, due);
  wantsYear(w, T, due);
  readYear(w, T, due);
  schemesYear(w, T, due);
  setOut(w, T, due);
  seclusion(w, T, due);
  cultivate(w, T, due);
  breakthroughs(w, T, due);
  // Those on the road take their next step, every xun.
  journeys(w, T);
  // Advance multi-xun actions and check interruptions (death, faction end, custom hooks).
  stepActions(w, T);
  // Each faction's year, on its own xun: settle its house, then decide.
  factionYear(w, T, xun);
  factionDecisions(w, T, xun);
  if (newsXun) newsXun(w, T, xun);
  else if (xun === WORLD_XUN.news) news.newsYear(w, T); // last, so it sees the whole year
  w.tick++;
  if (w.tick % XUN_PER_YEAR === 0) {
    w.hashes.push(hashString(stateDigest(w)));
    w.year++;
  }
}

export function runYears(w: World, years: number, T: Tuning = DEFAULT_SIM_TUNING): void {
  for (let i = 0; i < years * XUN_PER_YEAR; i++) step(w, T);
}
