// The yearly harvest, spirit stones from veins, mortal populations and upkeep.
// Scarcity is a condition, not a script: a faction short of stones cultivates
// slower, and its people feel it.
//
// Fix 3 accounting: every stone comes from a real physical source (vein yields,
// grain trade, untaxed mortal harvest surplus), moves zero-sum between identifiable
// owners (work and escort pay come from the county's mortal surplus, never thin air),
// and leaves only through real sinks (upkeep, consumption).

import { acclaim } from './standing.ts';
import type { Person, World } from './types.ts';
import { REALM_KEYS } from './types.ts';
import { div, clamp, rand } from './util.ts';
import { t, knobs, type Tuning } from './tuning.ts';
import { alive } from './people.ts';
import { record } from './chronicle.ts';
import { distanceToSeat } from './reach.ts';
import { absent } from './seclusion.ts';
import {
  balanceOf,
  burnStones,
  ensureAccounting,
  mintStones,
  transferStones,
} from './actions/index.ts';

// The numbers read most here, once per tuning (engine-notes R3).
const knob = knobs([
  'economy.carrying',
  'economy.raidLoss',
  'economy.mortalGrowth',
  'economy.mortalSurplusPercent',
  'economy.mortalReserveYears',
  'unrest.calm',
  'reach.freeDays',
  'unrest.raid',
  'unrest.perTenDays',
  'unrest.revoltAt',
  'unrest.revoltChance',
  'unrest.afterRevolt',
  'renown.revolt',
  'reach.minTax',
  'reach.taxLossPerDay',
  'economy.taxPercent',
  'unrest.taxLoss',
  'economy.veinStones',
  'economy.grainPerStone',
  'life.adultAge',
  'upkeep.mortalKin',
  'work.maxRealm',
  'work.below',
  'work.mortalsPerJob',
  'mercenary.mortalsPerJob',
  'mercenary.escortPay',
  'upkeep.county',
  'upkeep.unrest',
  'upkeep.warsCap',
  'upkeep.warPercent',
  'provision.fall',
  'provision.reserveYears',
  'provision.rise',
  'provision.drift',
]);

/** Holding land takes a person: a steward calms a county, a county no one holds grows restless. */
function stewardEffect(w: World, T: Tuning, c: World['counties'][number]): number {
  if (c.id === w.factions[c.owner].seat) return 0;
  return hasSteward(w, c) ? -t(T, 'unrest.stewardCalm') : t(T, 'unrest.noSteward');
}

export const hasSteward = (w: World, c: World['counties'][number]) => c.steward >= 0 && alive(w.people[c.steward]) && w.people[c.steward].faction === c.owner;

/**
 * What each is paid from a purse that may not cover what all have earned: in full if it does,
 * else the same part of each one's due, rounded down, so the order they are paid in matters not.
 */
export function shareOut(earned: readonly number[], purse: number): number[] {
  const owed = earned.reduce((a, b) => a + b, 0);
  if (owed <= purse) return earned.slice();
  const left = Math.max(0, purse);
  return earned.map((e) => div(e * left, owed));
}

export function economy(w: World, T: Tuning): void {
  ensureAccounting(w);
  const K = knob(T);
  const heldBy = (w: World, c: World['counties'][number]) => stewardEffect(w, T, c);
  const perStone = Math.max(1, K['economy.grainPerStone']);

  // Income: taxes, veins, and each county's untaxed mortal surplus (which funds local work and escorts).
  for (const c of w.counties) {
    const g = w.geo.counties[c.id];
    const cap = g.area * g.fertility * K['economy.carrying'];
    const raided = c.lastRaided === w.year;
    if (raided) c.mortals = c.mortals - div(c.mortals * K['economy.raidLoss'], 1000);
    else c.mortals = Math.min(cap, c.mortals + div(c.mortals * K['economy.mortalGrowth'], 1000));

    const harvest = div(c.mortals * g.fertility, 1000);
    let taxedGrain = 0;

    if (c.owner < 0) {
      c.unrest = clamp(c.unrest - K['unrest.calm'], 0, 100);
    } else {
      // Rule thins with distance from the seat: far counties pay less and grow restless.
      const far = Math.max(0, distanceToSeat(w, c.id) - K['reach.freeDays']);
      c.unrest = clamp(c.unrest + (raided ? K['unrest.raid'] : 0) - K['unrest.calm'] + div(far * K['unrest.perTenDays'], 10) + heldBy(w, c), 0, 100);
      const f = w.factions[c.owner];
      if (c.unrest >= K['unrest.revoltAt'] && c.id !== f.seat && rand(w.seed, 'REVOLT', w.year, c.id) % 100 < K['unrest.revoltChance']) {
        c.owner = -1;
        c.unrest = div(c.unrest * K['unrest.afterRevolt'], 100);
        record(w, 'revolt', { factions: [f.id], county: c.id, notability: 2 });
        acclaim(T, f, -K['renown.revolt']);
      } else {
        const reach = Math.max(K['reach.minTax'], 100 - far * K['reach.taxLossPerDay']);
        taxedGrain = div(div(harvest * K['economy.taxPercent'], 100) * reach * (10000 - c.unrest * K['unrest.taxLoss']), 1000000);
        f.grain += taxedGrain;
        for (const v of c.veins) {
          const yieldStones = div(v.grade * v.grade * K['economy.veinStones'] * reach, 100);
          if (yieldStones > 0) mintStones(w, { kind: 'faction', id: f.id }, yieldStones, 'vein');
        }
      }
    }

    // Untaxed mortal harvest generates local tradeable spirit stones in the county's mortal economy.
    // A county with no mortals generates nothing and keeps no mortal reserve.
    const untaxedGrain = Math.max(0, harvest - taxedGrain);
    const mortalSurplus = div(div(untaxedGrain * K['economy.mortalSurplusPercent'], 100), perStone);
    if (mortalSurplus > 0) {
      mintStones(w, { kind: 'county', id: c.id }, mortalSurplus, 'mortal_produce');
    }
    const maxReserve = c.mortals > 0 ? mortalSurplus * K['economy.mortalReserveYears'] : 0;
    const heldMortal = balanceOf(w, { kind: 'county', id: c.id });
    if (heldMortal > maxReserve) {
      burnStones(w, { kind: 'county', id: c.id }, heldMortal - maxReserve, 'mortal_consumption');
    }
  }

  // Grain is traded for stones.
  for (const f of w.factions) {
    if (f.ended >= 0) continue;
    const traded = div(f.grain, perStone);
    if (traded > 0) mintStones(w, { kind: 'faction', id: f.id }, traded, 'grain_trade');
    f.grain %= perStone;
  }

  // Upkeep: every cultivator draws stones; when there are not enough, everyone cultivates slower.
  const upkeep = new Map<number, number>();
  const band = new Map<number, number>();
  for (const p of w.living) {
    if (!alive(p) || p.faction < 0) continue;
    if (p.realm >= 2) upkeep.set(p.faction, (upkeep.get(p.faction) ?? 0) + t(T, `upkeep.${REALM_KEYS[Math.min(p.realm, 6)]}`));
    // A household's grown mortal kin are fed and kept from its stores: mercy has a price.
    else if (p.realm === 0 && w.year - p.born >= K['life.adultAge'] && w.factions[p.faction].kind === 'family') upkeep.set(p.faction, (upkeep.get(p.faction) ?? 0) + K['upkeep.mortalKin']);
    band.set(p.faction, (band.get(p.faction) ?? 0) + 1);
  }

  // Making a living (docs/05 §4, Fix 3): while a household is not prosperous, its people up to Foundation
  // work for stones where they live. Pay comes directly from the county's mortals (`c.mortalStones`):
  // a county with no mortals or no surplus pays nothing.
  const holding = new Set(w.counties.filter((c) => c.steward >= 0).map((c) => c.steward));
  const workers = new Map<number, Person[]>();
  for (const p of w.living) {
    p.working = false;
    if (!alive(p) || p.faction < 0 || w.year - p.born < K['life.adultAge'] || p.realm > K['work.maxRealm'] || absent(w, p)) continue;
    const f = w.factions[p.faction];
    if (f.kind === 'mercenary' || f.leader === p.id || holding.has(p.id) || (f.provision ?? 0) >= K['work.below']) continue;
    (workers.get(p.county) ?? workers.set(p.county, []).get(p.county)!).push(p);
  }
  for (const county of [...workers.keys()].sort((a, b) => a - b)) {
    const ps = workers.get(county)!;
    const c = w.counties[county];
    if (c.mortals <= 0) continue;
    const jobs = div(c.mortals, K['work.mortalsPerJob']);
    if (jobs <= 0) continue;
    const share = Math.min(100, div(jobs * 100, ps.length));
    // When the county cannot pay everyone in full, each is paid the same part of what they earned,
    // so no one is paid first for being early in the list.
    const pay = shareOut(ps.map((p) => div(t(T, `work.pay.${REALM_KEYS[p.realm]}`) * share, 100)), balanceOf(w, { kind: 'county', id: county }));
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      const requested = pay[i];
      if (requested <= 0) continue;
      const paid = transferStones(w, { kind: 'county', id: county }, { kind: 'faction', id: p.faction }, requested, 'work_pay');
      if (paid > 0) p.working = p.realm >= 1;
    }
  }

  // Escort work (Fix 3): paid directly out of the mortal economy of the counties where the company operates.
  // Counties with no mortals or no remaining surplus pay nothing.
  const works = new Map<number, Set<number>>();
  for (const c of w.counties) if (c.owner >= 0 && w.factions[c.owner].kind === 'mercenary') (works.get(c.owner) ?? works.set(c.owner, new Set()).get(c.owner)!).add(c.id);
  for (const p of w.living) if (alive(p) && p.faction >= 0 && w.factions[p.faction].kind === 'mercenary' && !absent(w, p)) (works.get(p.faction) ?? works.set(p.faction, new Set()).get(p.faction)!).add(p.county);
  for (const f of w.factions) {
    if (f.ended >= 0) continue;
    if (f.kind === 'mercenary') {
      let remainingSwords = band.get(f.id) ?? 0;
      const counties = [...(works.get(f.id) ?? [])].sort((a, b) => a - b);
      for (const cid of counties) {
        if (remainingSwords <= 0) break;
        const c = w.counties[cid];
        if (c.mortals <= 0) continue;
        const jobs = Math.min(remainingSwords, div(c.mortals, K['mercenary.mortalsPerJob']));
        if (jobs <= 0) continue;
        const fee = jobs * K['mercenary.escortPay'];
        const paid = transferStones(w, { kind: 'county', id: cid }, { kind: 'faction', id: f.id }, fee, 'escort_pay');
        if (paid > 0) remainingSwords -= jobs;
      }
    }
    const wars = Object.values(f.relations).filter((r) => r.war).length;
    // Every county beyond the seat must be kept, and a restless one costs more to keep.
    let land = 0;
    for (const c of w.counties) if (c.owner === f.id && c.id !== f.seat) land += K['upkeep.county'] + div(c.unrest * K['upkeep.unrest'], 100);
    const need = div((upkeep.get(f.id) ?? 0) * (100 + Math.min(wars, K['upkeep.warsCap']) * K['upkeep.warPercent']), 100) + land;
    f.shortage = f.stones < need;
    burnStones(w, { kind: 'faction', id: f.id }, need, 'upkeep');
    // How well the house provides, as its people feel it over the years (docs/05 §2.2).
    const prov = f.provision ?? 0;
    if (f.shortage) f.provision = Math.max(-100, prov - K['provision.fall']);
    else if (f.stones >= need * K['provision.reserveYears']) f.provision = Math.min(100, prov + K['provision.rise']);
    else f.provision = prov > 0 ? Math.max(0, prov - K['provision.drift']) : Math.min(0, prov + K['provision.drift']);
  }
}
