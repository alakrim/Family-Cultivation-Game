// The yearly harvest, spirit stones from veins, mortal populations and upkeep.
// Scarcity is a condition, not a script: a faction short of stones cultivates
// slower, and its people feel it.

import { acclaim } from './standing.ts';
import type { Person, World } from './types.ts';
import { REALM_KEYS } from './types.ts';
import { div, clamp, rand } from './util.ts';
import { t, type Tuning } from './tuning.ts';
import { alive } from './people.ts';
import { record } from './chronicle.ts';
import { distanceToSeat } from './reach.ts';
import { secluded } from './seclusion.ts';

/** Holding land takes a person: a steward calms a county, a county no one holds grows restless. */
function stewardEffect(w: World, T: Tuning, c: World['counties'][number]): number {
  if (c.id === w.factions[c.owner].seat) return 0;
  return hasSteward(w, c) ? -t(T, 'unrest.stewardCalm') : t(T, 'unrest.noSteward');
}

export const hasSteward = (w: World, c: World['counties'][number]) => c.steward >= 0 && alive(w.people[c.steward]) && w.people[c.steward].faction === c.owner;

export function economy(w: World, T: Tuning): void {
  const heldBy = (w: World, c: World['counties'][number]) => stewardEffect(w, T, c);
  // Income: taxes and veins.
  for (const c of w.counties) {
    const g = w.geo.counties[c.id];
    const cap = g.area * g.fertility * t(T, 'economy.carrying');
    const raided = c.lastRaided === w.year;
    if (raided) c.mortals = c.mortals - div(c.mortals * t(T, 'economy.raidLoss'), 1000);
    else c.mortals = Math.min(cap, c.mortals + div(c.mortals * t(T, 'economy.mortalGrowth'), 1000));
    if (c.owner < 0) {
      c.unrest = clamp(c.unrest - t(T, 'unrest.calm'), 0, 100);
      continue;
    }
    // Rule thins with distance from the seat: far counties pay less and grow restless.
    const far = Math.max(0, distanceToSeat(w, c.id) - t(T, 'reach.freeDays'));
    c.unrest = clamp(c.unrest + (raided ? t(T, 'unrest.raid') : 0) - t(T, 'unrest.calm') + div(far * t(T, 'unrest.perTenDays'), 10) + heldBy(w, c), 0, 100);
    const f = w.factions[c.owner];
    if (c.unrest >= t(T, 'unrest.revoltAt') && c.id !== f.seat && rand(w.seed, 'REVOLT', w.year, c.id) % 100 < t(T, 'unrest.revoltChance')) {
      c.owner = -1;
      c.unrest = div(c.unrest * t(T, 'unrest.afterRevolt'), 100);
      record(w, 'revolt', { factions: [f.id], county: c.id, notability: 2 });
      acclaim(T, f, -t(T, 'renown.revolt'));
      continue;
    }
    const harvest = div(c.mortals * g.fertility, 1000);
    const reach = Math.max(t(T, 'reach.minTax'), 100 - far * t(T, 'reach.taxLossPerDay'));
    f.grain += div(div(harvest * t(T, 'economy.taxPercent'), 100) * reach * (10000 - c.unrest * t(T, 'unrest.taxLoss')), 1000000);
    for (const v of c.veins) f.stones += div(v.grade * v.grade * t(T, 'economy.veinStones') * reach, 100);
  }
  // Grain is traded for stones; mercenaries earn from escort work.
  for (const f of w.factions) {
    if (f.ended >= 0) continue;
    const per = t(T, 'economy.grainPerStone');
    f.stones += div(f.grain, per);
    f.grain %= per;
  }
  // Upkeep: every cultivator draws stones; when there are not enough, everyone cultivates slower.
  const upkeep = new Map<number, number>();
  const band = new Map<number, number>();
  for (const p of w.living) {
    if (!alive(p) || p.faction < 0) continue;
    if (p.realm >= 2) upkeep.set(p.faction, (upkeep.get(p.faction) ?? 0) + t(T, `upkeep.${REALM_KEYS[Math.min(p.realm, 6)]}`));
    // A household's grown mortal kin are fed and kept from its stores: mercy has a price.
    else if (p.realm === 0 && w.year - p.born >= t(T, 'life.adultAge') && w.factions[p.faction].kind === 'family') upkeep.set(p.faction, (upkeep.get(p.faction) ?? 0) + t(T, 'upkeep.mortalKin'));
    band.set(p.faction, (band.get(p.faction) ?? 0) + 1);
  }
  // Making a living (docs/05 §4): while a household is not prosperous, its people up to Foundation
  // work for stones where they live. Work is as plentiful as the mortals there, shared by everyone
  // working in that county; more hands than work earn nothing more. Leaders, stewards and experts
  // do not; companies earn by escort instead. A cultivator who works cultivates less.
  const holding = new Set(w.counties.filter((c) => c.steward >= 0).map((c) => c.steward));
  const workers = new Map<number, Person[]>();
  for (const p of w.living) {
    p.working = false;
    if (!alive(p) || p.faction < 0 || w.year - p.born < t(T, 'life.adultAge') || p.realm > t(T, 'work.maxRealm') || secluded(w, p)) continue;
    const f = w.factions[p.faction];
    if (f.kind === 'mercenary' || f.leader === p.id || holding.has(p.id) || (f.provision ?? 0) >= t(T, 'work.below')) continue;
    (workers.get(p.county) ?? workers.set(p.county, []).get(p.county)!).push(p);
  }
  for (const [county, ps] of workers) {
    const jobs = div(w.counties[county].mortals, t(T, 'work.mortalsPerJob'));
    const share = Math.min(100, div(jobs * 100, ps.length));
    for (const p of ps) {
      w.factions[p.faction].stones += div(t(T, `work.pay.${REALM_KEYS[p.realm]}`) * share, 100);
      p.working = p.realm >= 1;
    }
  }
  // Escort work is as plentiful as the mortals where a company works: its own counties and wherever
  // its people are. More swords than jobs earn nothing more.
  const works = new Map<number, Set<number>>();
  for (const c of w.counties) if (c.owner >= 0 && w.factions[c.owner].kind === 'mercenary') (works.get(c.owner) ?? works.set(c.owner, new Set()).get(c.owner)!).add(c.id);
  for (const p of w.living) if (alive(p) && p.faction >= 0 && w.factions[p.faction].kind === 'mercenary') (works.get(p.faction) ?? works.set(p.faction, new Set()).get(p.faction)!).add(p.county);
  for (const f of w.factions) {
    if (f.ended >= 0) continue;
    if (f.kind === 'mercenary') {
      let mortals = 0;
      for (const c of works.get(f.id) ?? []) mortals += w.counties[c].mortals;
      f.stones += Math.min(band.get(f.id) ?? 0, div(mortals, t(T, 'mercenary.mortalsPerJob'))) * t(T, 'mercenary.escortPay');
    }
    const wars = Object.values(f.relations).filter((r) => r.war).length;
    // Every county beyond the seat must be kept, and a restless one costs more to keep.
    let land = 0;
    for (const c of w.counties) if (c.owner === f.id && c.id !== f.seat) land += t(T, 'upkeep.county') + div(c.unrest * t(T, 'upkeep.unrest'), 100);
    const need = div((upkeep.get(f.id) ?? 0) * (100 + Math.min(wars, t(T, 'upkeep.warsCap')) * t(T, 'upkeep.warPercent')), 100) + land;
    f.shortage = f.stones < need;
    f.stones = Math.max(0, f.stones - need);
    // How well the house provides, as its people feel it over the years (docs/05 §2.2).
    const prov = f.provision ?? 0;
    if (f.shortage) f.provision = Math.max(-100, prov - t(T, 'provision.fall'));
    else if (f.stones >= need * t(T, 'provision.reserveYears')) f.provision = Math.min(100, prov + t(T, 'provision.rise'));
    else f.provision = prov > 0 ? Math.max(0, prov - t(T, 'provision.drift')) : Math.min(0, prov + t(T, 'provision.drift'));
  }
}
