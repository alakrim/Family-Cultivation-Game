// The yearly harvest, spirit stones from veins, mortal populations and upkeep.
// Scarcity is a condition, not a script: a faction short of stones cultivates
// slower, and its people feel it.

import type { World } from './types.ts';
import { REALM_KEYS } from './types.ts';
import { div, clamp } from './util.ts';
import { t, type Tuning } from './tuning.ts';
import { alive } from './people.ts';

export function economy(w: World, T: Tuning): void {
  // Income: taxes and veins.
  for (const c of w.counties) {
    const g = w.geo.counties[c.id];
    const cap = g.area * g.fertility * t(T, 'economy.carrying');
    const raided = c.lastRaided === w.year;
    if (raided) c.mortals = c.mortals - div(c.mortals * t(T, 'economy.raidLoss'), 1000);
    else c.mortals = Math.min(cap, c.mortals + div(c.mortals * t(T, 'economy.mortalGrowth'), 1000));
    c.unrest = clamp(c.unrest + (raided ? 20 : -5), 0, 100);
    if (c.owner < 0) continue;
    const f = w.factions[c.owner];
    const harvest = div(c.mortals * g.fertility, 1000);
    f.grain += div(harvest * t(T, 'economy.taxPercent'), 100);
    for (const v of c.veins) f.stones += v.grade * v.grade * t(T, 'economy.veinStones');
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
  for (const p of w.people) {
    if (!alive(p) || p.faction < 0) continue;
    if (p.realm >= 2) upkeep.set(p.faction, (upkeep.get(p.faction) ?? 0) + t(T, `upkeep.${REALM_KEYS[Math.min(p.realm, 6)]}`));
    band.set(p.faction, (band.get(p.faction) ?? 0) + 1);
  }
  for (const f of w.factions) {
    if (f.ended >= 0) continue;
    if (f.kind === 'mercenary') f.stones += 3 * (band.get(f.id) ?? 0);
    const wars = Object.values(f.relations).filter((r) => r.war).length;
    const need = div((upkeep.get(f.id) ?? 0) * (100 + Math.min(wars, 3) * t(T, 'upkeep.warPercent')), 100);
    f.shortage = f.stones < need;
    f.stones = Math.max(0, f.stones - need);
  }
}
