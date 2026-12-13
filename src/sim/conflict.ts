// Battles, raids and conquest (docs/02 §7.7). Abstract: power is dominated by
// realm, each realm about four times the one below; numbers and home ground help.

import type { Faction, Person, World } from './types.ts';
import { REALM_KEYS } from './types.ts';
import { cursor, div, clamp, rand } from './util.ts';
import { t, type Tuning } from './tuning.ts';
import { age, alive } from './people.ts';
import { record } from './chronicle.ts';
import { die, relation, remember } from './life.ts';
import { learnFromBattle } from './intel.ts';
import { acclaim, acclaimBattle } from './standing.ts';

export interface Force {
  fighters: Person[];
  total: number;
  best: number; // highest realm among fighters
}

export function force(w: World, T: Tuning, f: number): Force {
  const fighters = w.living.filter((p) => p.faction === f && alive(p) && p.realm >= 1 && age(w, p) >= 16);
  let total = 0;
  let best = 0;
  for (const p of fighters) {
    total += t(T, `power.${REALM_KEYS[p.realm]}`);
    if (p.realm > best) best = p.realm;
  }
  for (const c of w.counties) if (c.owner === f) total += div(c.mortals, t(T, 'combat.levyPerMortals'));
  return { fighters, total, best };
}

export const powerOf = (w: World, T: Tuning, f: number) => force(w, T, f).total;

/** Allies who come to a defender's aid: sworn allies not at war with the attacker. */
function allyPower(w: World, T: Tuning, defender: Faction, attacker: number): number {
  let s = 0;
  for (const [k, r] of Object.entries(defender.relations)) {
    const id = Number(k);
    if (!r.alliance || w.factions[id].ended >= 0 || w.factions[id].relations[attacker]?.alliance) continue;
    s += div(powerOf(w, T, id) * t(T, 'combat.allyShare'), 100);
  }
  return s;
}

function casualties(w: World, T: Tuning, side: Force, lost: boolean, enemy: Force, enemyFaction: number, county: number, key: number): number {
  let dead = 0;
  const killer = enemy.fighters.slice().sort((a, b) => b.realm - a.realm || a.id - b.id)[0];
  for (const p of side.fighters) {
    let chance = t(T, lost ? 'combat.deathLoser' : 'combat.deathWinner') * 100; // in hundredths of a percent
    for (let r = enemy.best; r < p.realm; r++) chance = div(chance * (100 - t(T, 'combat.realmShield')), 100);
    if (p.realm < enemy.best) chance = Math.min(6000, chance * (1 + enemy.best - p.realm));
    if (rand(w.seed, 'COMBAT/death', key, p.id) % 10000 < chance) {
      die(w, T, p, 'battle', { killer: killer?.id, enemy: enemyFaction, county });
      dead++;
    }
  }
  return dead;
}

export interface BattleResult {
  won: boolean;
  attackerDead: number;
  defenderDead: number;
}

export function battle(w: World, T: Tuning, a: Faction, d: Faction, county: number, kind: 'raid' | 'war', why: string): BattleResult {
  const key = rand(w.seed, 'BATTLE', w.year, w.tick, a.id, d.id, county);
  const A = force(w, T, a.id);
  const D = force(w, T, d.id);
  const home = w.counties[county].owner === d.id ? 100 + t(T, 'combat.defence') : 100;
  const attack = Math.max(1, A.total);
  const defend = Math.max(1, div(D.total * home, 100) + allyPower(w, T, d, a.id));
  const aChance = div(attack * 1000, attack + defend);
  const won = rand(w.seed, 'BATTLE/roll', key) % 1000 < aChance;
  learnFromBattle(w, a, d, A.total, D.total);
  const attackerDead = casualties(w, T, A, !won, D, d.id, county, key);
  const defenderDead = casualties(w, T, D, won, A, a.id, county, key + 1);
  acclaimBattle(T, a, d, won, kind, aChance, attackerDead, defenderDead);
  // Each side thinks worse of the other, and worse still for its own dead.
  for (const [x, y, ownDead] of [
    [a, d, attackerDead],
    [d, a, defenderDead],
  ] as [Faction, Faction, number][]) {
    const r = relation(w, x.id, y.id);
    r.value = clamp(r.value + (kind === 'raid' ? t(T, 'relation.raid') : 0) + ownDead * t(T, 'relation.death'), -100, 100);
  }
  // The defenders' people remember who came for them.
  for (const p of D.fighters) if (alive(p)) remember(p, { year: w.year, kind: 'humiliated', person: a.leader, faction: a.id, weight: won ? -25 : -10 });
  const dead = attackerDead + defenderDead;
  const toll = dead ? `; ${dead} ${dead === 1 ? 'cultivator' : 'cultivators'} died` : '';
  const notability = kind === 'war' ? 2 : attackerDead + defenderDead > 0 ? 2 : 1;
  w.counties[county].lastRaided = w.year;
  if (kind === 'raid') {
    if (won) {
      const loot = div(d.stones * t(T, 'combat.loot'), 100);
      d.stones -= loot;
      a.stones += loot;
      record(w, 'raid', { factions: [a.id, d.id], county, x: loot ? `, carrying off ${loot} spirit stones${toll}` : toll, why, notability });
    } else record(w, 'raid.repelled', { factions: [a.id, d.id], county, why, notability });
    return { won, attackerDead, defenderDead };
  }
  if (won) {
    record(w, 'battle.won', { factions: [a.id, d.id], county, x: toll, why, notability });
    if (w.counties[county].owner === d.id) takeCounty(w, T, a, d, county);
  } else record(w, 'battle.lost', { factions: [a.id, d.id], county, x: toll, why, notability });
  return { won, attackerDead, defenderDead };
}

export function takeCounty(w: World, T: Tuning, a: Faction, d: Faction, county: number): void {
  w.counties[county].owner = a.id;
  w.counties[county].unrest = Math.max(w.counties[county].unrest, t(T, 'unrest.conquest'));
  if (a.seat < 0) a.seat = county;
  record(w, 'county.taken', { factions: [a.id, d.id], county, notability: 2 });
  acclaim(T, a, t(T, 'renown.county'));
  acclaim(T, d, -t(T, 'renown.county'));
  if (d.seat === county) {
    const rest = w.counties.filter((c) => c.owner === d.id).map((c) => c.id);
    d.seat = rest.length ? rest[0] : -1;
    for (const p of w.living) if (alive(p) && p.faction === d.id && p.county === county) p.county = d.seat >= 0 ? d.seat : county;
  }
  // A faction with no land and no one left who can fight is finished.
  const left = force(w, T, d.id);
  if (d.seat < 0 && left.fighters.length === 0) {
    d.ended = w.year;
    d.endReason = `destroyed by ${a.name}`;
    for (const p of w.living) if (alive(p) && p.faction === d.id) p.faction = -1;
    record(w, 'absorbed', { factions: [d.id, a.id], county, notability: 3 });
  }
}

export { cursor };
