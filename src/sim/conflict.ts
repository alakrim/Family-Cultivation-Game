// Battles, raids and conquest (docs/02 §7.7). Abstract: power is dominated by
// realm, each realm about four times the one below; numbers and home ground help.

import type { Faction, Person, World } from './types.ts';
import { REALM_KEYS } from './types.ts';
import { cursor, div, clamp, rand } from './util.ts';
import { t, type Tuning } from './tuning.ts';
import { age, alive, members, fullName } from './people.ts';
import { record } from './chronicle.ts';
import { die, relation, remember } from './life.ts';
import { learnFromBattle } from './intel.ts';
import { acclaim, acclaimBattle } from './standing.ts';
import { personPower } from './power.ts';
import { travelDays } from './reach.ts';
import { absent, secluded } from './seclusion.ts';
import { undergo } from './temper.ts';

export interface Force {
  fighters: Person[];
  total: number;
  best: number; // highest realm among fighters
}

/** Where a fight is, and who is in it: without it, a faction's whole strength. */
export interface Muster {
  county: number;
  side: 'attack' | 'defend';
  willing?: Set<number>; // experts who chose this fight themselves
}

/**
 * Who can fight. With a muster, only those who can be there (docs/05 §6.2): defenders who live
 * within a few days of the battle, attackers who can march to it, but not the stewards who hold
 * their counties. Experts keep to their cultivation: they defend only the county they live in,
 * and march only to a fight they chose. Levies come from the side's counties near the battle.
 */
export function force(w: World, T: Tuning, f: number, at?: Muster): Force {
  // The secluded and those on the road fight in no battle: their people are without them (docs/06 §3.5–3.6).
  const grown = t(T, 'life.adultAge');
  let fighters = members(w, f).filter((p) => p.realm >= 1 && age(w, p) >= grown && !absent(w, p));
  const near = at ? travelDays(w, at.county) : null;
  if (at && near) {
    const expert = t(T, 'duel.minRealm');
    const holding = new Set(w.counties.filter((c) => c.owner === f && c.steward >= 0).map((c) => c.steward));
    const reach = t(T, at.side === 'defend' ? 'muster.days' : 'muster.marchDays');
    fighters = fighters.filter((p) => {
      if (p.realm >= expert) return at.side === 'defend' ? p.county === at.county : !!at.willing?.has(p.id) && near[p.county] <= reach;
      if (at.side === 'attack' && holding.has(p.id)) return false;
      return near[p.county] <= reach;
    });
  }
  let total = 0;
  let best = 0;
  for (const p of fighters) {
    total += personPower(w, T, p);
    if (p.realm > best) best = p.realm;
  }
  const levyReach = t(T, 'muster.days');
  for (const c of w.counties) if (c.owner === f && (!near || near[c.id] <= levyReach)) total += div(c.mortals, t(T, 'combat.levyPerMortals'));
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
    if (p.realm < enemy.best) chance = Math.min(t(T, 'combat.deathOutmatchedMax') * 100, chance * (1 + enemy.best - p.realm));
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

/** The strongest fighter on a side. */
const champion = (w: World, T: Tuning, side: Force) => side.fighters.slice().sort((x, y) => personPower(w, T, y) - personPower(w, T, x) || x.id - y.id)[0];

/**
 * When both sides field a cultivator of Spirit Refinement or above, the two best
 * meet first. Strength decides, with luck; within a realm the odds are close.
 * The land around is laid waste. Unless the winner clearly outclassed the loser,
 * the winner is wounded too. The loser dies or flees badly hurt, and is out of
 * the battle.
 */
function highDuel(w: World, T: Tuning, a: Faction, d: Faction, A: Force, D: Force, county: number, key: number): void {
  const r = duel(w, T, champion(w, T, A), champion(w, T, D), county, key);
  const lf = r.loser.faction === a.id ? a : d;
  // The loser is out of this battle, dead or fled.
  for (const side of [A, D]) {
    if (!side.fighters.includes(r.loser)) continue;
    side.fighters = side.fighters.filter((p) => p !== r.loser);
    side.total = side.fighters.reduce((s, p) => s + personPower(w, T, p), 0) + levy(w, T, lf.id, county);
    side.best = side.fighters.reduce((m, p) => Math.max(m, p.realm), 0);
  }
  record(w, 'duel.high', { people: [r.winner.id, r.loser.id], factions: [r.winner.faction, r.loser.faction], county, x: r.outcome, notability: 3 });
}

/**
 * Two experts fight (docs/05 §6.1). Strength decides, with luck; within a realm the odds are close.
 * The land around is laid waste. Unless the winner clearly outclassed the loser, the winner is
 * wounded too. The loser dies or flees badly hurt. Used in battles and in contests over treasures.
 */
export function duel(w: World, T: Tuning, x: Person, y: Person, county: number, key: number): { winner: Person; loser: Person; fatal: boolean; outcome: string } {
  const px = Math.max(1, personPower(w, T, x));
  const py = Math.max(1, personPower(w, T, y));
  const xWins = rand(w.seed, 'DUEL', key) % 1000 < div(px * 1000, px + py);
  const [win, lose] = xWins ? [x, y] : [y, x];
  const clear = Math.max(px, py) * 100 >= Math.min(px, py) * t(T, 'duel.clearPercent');
  const fatal = rand(w.seed, 'DUEL/death', key) % 100 < t(T, clear ? 'duel.deathClear' : 'duel.deathClose');
  const wound = (p: Person) => {
    p.daoInjuries++;
    p.woundedUntil = w.year + t(T, 'duel.woundYears');
    undergo(p, 'wounded');
  };
  if (!clear) wound(win);
  if (fatal) die(w, T, lose, 'duel', { killer: win.id, enemy: win.faction, county });
  else wound(lose);
  devastate(w, T, county, key);
  const outcome = `${fatal ? `${fullName(lose)} fell` : `${fullName(lose)} fled, gravely hurt`}${clear ? '' : `, and ${fullName(win)} was wounded`}`;
  return { winner: win, loser: lose, fatal, outcome };
}

const levy = (w: World, T: Tuning, f: number, county: number) => {
  const near = travelDays(w, county);
  return w.counties.reduce((s, c) => (c.owner === f && near[c.id] <= t(T, 'muster.days') ? s + div(c.mortals, t(T, 'combat.levyPerMortals')) : s), 0);
};

/** A fight between experts lays waste to the land: the county most, its neighbours less; its veins may be broken. */
function devastate(w: World, T: Tuning, county: number, key: number): void {
  for (const id of [county, ...w.adjacency[county]]) {
    const c = w.counties[id];
    const pct = t(T, id === county ? 'duel.devastation' : 'duel.devastationNear');
    c.mortals -= div(c.mortals * pct, 100);
    c.unrest = clamp(c.unrest + div(t(T, 'duel.unrest') * pct, 100), 0, 100);
  }
  for (const v of w.counties[county].veins) if (v.grade > 1 && rand(w.seed, 'DUEL/vein', key, v.element) % 100 < t(T, 'duel.veinBreak')) v.grade--;
}

export function battle(w: World, T: Tuning, a: Faction, d: Faction, county: number, kind: 'raid' | 'war', why: string, willing: Set<number> = new Set()): BattleResult {
  const key = rand(w.seed, 'BATTLE', w.year, w.tick, a.id, d.id, county);
  const A = force(w, T, a.id, { county, side: 'attack', willing });
  const D = force(w, T, d.id, { county, side: 'defend' });
  if (w.living.some((p) => p.faction === d.id && p.county === county && p.realm >= t(T, 'duel.minRealm') && secluded(w, p) && alive(p))) w.stats['battle.expertSecluded'] = (w.stats['battle.expertSecluded'] ?? 0) + 1;
  const minRealm = t(T, 'duel.minRealm');
  const aBest = A.best;
  const dBest = D.best;
  if (A.best >= minRealm && D.best >= minRealm) highDuel(w, T, a, d, A, D, county, key);
  const home = w.counties[county].owner === d.id ? 100 + t(T, 'combat.defence') : 100;
  const attack = Math.max(1, A.total);
  const defend = Math.max(1, div(D.total * home, 100) + allyPower(w, T, d, a.id));
  const aChance = div(attack * 1000, attack + defend);
  const won = rand(w.seed, 'BATTLE/roll', key) % 1000 < aChance;
  learnFromBattle(w, a, d, A.total, D.total, aBest, dBest, T);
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
  // Those who fought and lived carry it with them.
  for (const p of A.fighters) if (alive(p)) undergo(p, won ? 'battle.won' : 'battle.lost');
  for (const p of D.fighters) if (alive(p)) undergo(p, won ? 'battle.lost' : 'battle.won');
  // The defenders' people remember who came for them.
  for (const p of D.fighters) if (alive(p)) remember(T, p, { year: w.year, kind: 'humiliated', person: a.leader, faction: a.id, weight: -t(T, won ? 'memory.defeated' : 'memory.repelled') });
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
