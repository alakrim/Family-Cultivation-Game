// Cultivation and breakthroughs, acted out on beliefs and decided by the
// world's true laws (docs/01 §5, docs/03 §6.8).

import type { Element, Person, Realm, Vein, World } from './types.ts';
import { REALM_NAMES, CROSSING_INTO } from './types.ts';
import { cursor, div, clamp } from './util.ts';
import { t, perRealm, knobs, type Tuning } from './tuning.ts';
import { age, alive, depthIn, lifespanFor, members } from './people.ts';
import { record } from './chronicle.ts';
import { die, remember } from './life.ts';
import { useTreasure, heldTreasure, seatGate, takeSeat } from './treasures.ts';
import { chosenVein, believedVein, believedPeak, observeYear, type VeinMemo } from './knowledge.ts';
import { secluded } from './seclusion.ts';
import { undergo } from './temper.ts';
import { commitReservation, reserveStones, startAction } from './actions/index.ts';
import { teacherAtHand, teachingTime } from './masters.ts';
// @ts-ignore: plain JavaScript modules
import { applyLaws, veinRelation } from '../../tools/laws.mjs';
// @ts-ignore
import { modifiers, resolveBreakthrough } from '../../tools/breakthrough.mjs';
// @ts-ignore
import { odds } from '../../tools/ascent.mjs';

// The numbers read most here, once per tuning (engine-notes R3).
const knob = knobs([
  'cultivation.veinPerGrade',
  'cultivation.opposedVein',
  'cultivation.shortage',
  'seclusion.gains.speed',
  'journey.cultivation',
  'cultivation.minSpeed',
  'master.speed',
  'cultivation.perComprehension',
  'treasure.minRealm',
  'cultivation.qiFromAge',
  'attempt.retryYears',
  'attempt.lifeLeftOnCrossing',
  'attempt.backlash.progress',
  'attempt.backlash.heartDemons',
  'attempt.crippled.daoInjuries',
  'attempt.crippled.layers',
  'attempt.crippled.retryTimes',
  'attempt.deviation.heartDemons',
]);

const rootSpeeds = new WeakMap<Tuning, number[]>();
const ROOT_SPEED = (T: Tuning, depth: number) => {
  let v = rootSpeeds.get(T);
  if (!v) rootSpeeds.set(T, (v = [0, 1, 2, 3, 4, 5].map((d) => t(T, d ? `roots.speed.depth${d}` : 'roots.speed.neutral'))));
  return v[depth <= 0 ? 0 : Math.min(depth, 5)];
};
const LAYERS = perRealm('layers');
const YEARS_PER_LAYER = perRealm('yearsPerLayer');

/**
 * Time spent ruling, in percent (docs/05 §6.2). A leader rules the seat, more for every county
 * held, and settles the quarrels of the seat and of counties no steward holds. A steward holds
 * one county and settles its quarrels. Time spent ruling is time not spent cultivating.
 */
export function rulingShares(w: World, T: Tuning): Map<number, number> {
  const out = new Map<number, number>();
  const quarrels = (unrest: number) => div(unrest * t(T, 'rule.unrest'), 100);
  for (const f of w.factions) {
    if (f.ended >= 0 || f.leader < 0) continue;
    let share = t(T, 'rule.leader');
    let held = 0;
    for (const c of w.counties) {
      if (c.owner !== f.id) continue;
      held++;
      const steward = c.steward >= 0 && c.id !== f.seat && alive(w.people[c.steward]) && w.people[c.steward].faction === f.id;
      if (steward) out.set(c.steward, Math.min(t(T, 'rule.max'), t(T, 'rule.steward') + quarrels(c.unrest)));
      else share += quarrels(c.unrest);
    }
    share += Math.max(0, held - 1) * t(T, 'rule.perCounty');
    out.set(f.leader, Math.min(t(T, 'rule.max'), share));
  }
  // Those who worked for stones last year had that much less time to cultivate.
  for (const p of w.living) if (p.working && !out.has(p.id)) out.set(p.id, t(T, 'work.time'));
  return out;
}

/**
 * Time one person spends ruling, in percent: the same as `rulingShares` gives them, worked
 * out for them alone (cultivation runs a few people at a time, docs/02 §4).
 */
export function rulingShare(w: World, T: Tuning, p: Person): number {
  const quarrels = (unrest: number) => div(unrest * t(T, 'rule.unrest'), 100);
  const f = p.faction >= 0 ? w.factions[p.faction] : null;
  if (f && f.ended < 0 && f.leader >= 0) {
    if (f.leader === p.id) {
      let share = t(T, 'rule.leader');
      let held = 0;
      for (const c of w.counties) {
        if (c.owner !== f.id) continue;
        held++;
        const steward = c.steward >= 0 && c.id !== f.seat && alive(w.people[c.steward]) && w.people[c.steward].faction === f.id;
        if (!steward) share += quarrels(c.unrest);
      }
      return Math.min(t(T, 'rule.max'), share + Math.max(0, held - 1) * t(T, 'rule.perCounty'));
    }
    let stewardOf = -1;
    if (alive(p)) for (const c of w.counties) if (c.owner === f.id && c.steward === p.id && c.id !== f.seat) stewardOf = c.id;
    if (stewardOf >= 0) return Math.min(t(T, 'rule.max'), t(T, 'rule.steward') + quarrels(w.counties[stewardOf].unrest));
  }
  return p.working ? t(T, 'work.time') : 0;
}

/**
 * This year's cultivation speed in percent, from roots, vein, resources, talent, the time left from
 * ruling and teaching, and a master's guidance (docs/14 §3.2).
 */
export function speed(w: World, T: Tuning, p: Person, vein: Element | null, ruling = 0): number {
  const K = knob(T);
  if (p.realm < 2) return 100;
  let s = ROOT_SPEED(T, depthIn(p, p.method));
  if (vein && p.method) {
    // The first vein of that element on land they may use (a county's veins lie in it).
    let v: Vein | undefined;
    for (const c of w.counties) {
      if (p.faction >= 0 ? c.owner !== p.faction : c.id !== p.county) continue;
      v = c.veins.find((x) => x.element === vein);
      if (v) break;
    }
    const rel = veinRelation(w.laws, vein, p.method);
    if (rel === 'matching' && v) s = div(s * (100 + v.grade * K['cultivation.veinPerGrade']), 100);
    else if (rel === 'opposed') s = div(s * K['cultivation.opposedVein'], 100);
  }
  const short = p.faction < 0 || w.factions[p.faction].shortage;
  if (short) s = div(s * K['cultivation.shortage'], 100);
  s = div(s * (100 - ruling), 100);
  if (p.disciples) s = div(s * (100 - teachingTime(w, T, p)), 100);
  if (p.master !== undefined && teacherAtHand(w, p)) s = div(s * (100 + K['master.speed']), 100);
  if (secluded(w, p) && p.secluded!.why === 'gains') s = div(s * (100 + K['seclusion.gains.speed']), 100);
  if (p.journey) s = div(s * K['journey.cultivation'], 100);
  return Math.max(K['cultivation.minSpeed'], div(s * (100 + p.comprehension * K['cultivation.perComprehension']), 100));
}

/** A year of cultivation, on each person's own xun. `who`: those whose xun it is (docs/02 §4); everyone by default. */
export function cultivate(w: World, T: Tuning, who: readonly Person[] = w.living): void {
  const K = knob(T);
  const veins: VeinMemo = new Map(); // no land changes hands here
  for (const p of who) {
    if (!alive(p) || p.realm < 1 || !p.rooted) continue;
    if (p.realm >= 6) continue;
    const vein = p.realm >= 2 && !p.journey ? chosenVein(w, p, veins) : null; // no vein on the road
    observeYear(w, T, p, vein);
    const layers = LAYERS(T)(p.realm);
    if (p.layer >= layers && p.progress >= 1000) continue; // at the wall: waiting to break through
    p.progress += div(1000 * speed(w, T, p, vein, rulingShare(w, T, p)), 100 * YEARS_PER_LAYER(T)(p.realm));
    while (p.progress >= 1000 && p.layer < layers) {
      // From Spirit Refinement up, each layer needs a rare treasure of one's element (docs/05 §6.3).
      if (p.realm >= K['treasure.minRealm'] && !useTreasure(w, p)) {
        p.progress = 1000;
        break;
      }
      p.layer++;
      p.progress -= 1000;
    }
    if (p.layer >= layers) p.progress = Math.min(p.progress, 1000);
  }
}

// ------------------------------------------------------------ breakthroughs

/**
 * Reserve the best elixir available for `p`'s crossing, holding stones in escrow under `actionId`
 * until the cultivator decides whether to attempt. If they decline, the action lifecycle releases
 * the reservation back to the faction untouched (Fix 3).
 */
function reserveElixirFor(
  w: World,
  T: Tuning,
  p: Person,
  crossing: string,
  actionId: number,
  reservationIds: number[],
): string {
  const cost = t(T, `elixirCost.${crossing}`);
  if (p.faction >= 0) {
    const proper = reserveStones(w, { kind: 'faction', id: p.faction }, cost, actionId, 'elixir');
    if (proper) {
      reservationIds.push(proper.id);
      return 'proper';
    }
    const lesser = div(cost, t(T, 'elixirCost.lesserShare'));
    const partial = reserveStones(w, { kind: 'faction', id: p.faction }, lesser, actionId, 'elixir');
    if (partial) {
      reservationIds.push(partial.id);
      return 'lesser';
    }
    return 'none';
  }
  return cursor(w.seed, 'ELIXIR/rogue', p.id, w.year).chance(t(T, 'elixirCost.rogueLesserPercent')) ? 'lesser' : 'none';
}

/** What the cultivator expects: visible modifiers, the vein as they believe it, and the timing bonus they were taught. */
function believedChance(T: Tuning, p: Person, crossing: string, elixir: string, vein: Element | null): number {
  const c = {
    roots: p.roots,
    method: p.method,
    heartDemons: p.heartDemons,
    daoInjuries: p.daoInjuries,
    elixir,
    vein: vein ? believedVein(p, vein) : 'neutral',
    voidLight: 'always clash',
    timing: div(t(T, 'attempt.taughtTiming') * t(T, 'attempt.timingFaith'), 100),
  };
  return Math.floor(odds(modifiers(c).total, crossing).advance * 100);
}

function wantsToTry(w: World, T: Tuning, p: Person, chance: number): boolean {
  const left = p.lifespan - age(w, p);
  if (left * 100 <= p.lifespan * t(T, 'attempt.desperate')) return true;
  const need = t(T, 'attempt.base') + div(p.personality.prudence * t(T, 'attempt.prudence'), 100) - div(p.personality.ambition * t(T, 'attempt.ambition'), 100);
  return chance >= need;
}

/** Those at the wall try to cross, on their own xun, after cultivating. `who`: as for `cultivate`. */
export function breakthroughs(w: World, T: Tuning, who: readonly Person[] = w.living): void {
  const K = knob(T);
  const veins: VeinMemo = new Map(); // no land changes hands here
  for (const p of who) {
    if (!alive(p) || !p.rooted || p.realm < 1 || p.realm >= 6 || p.journey) continue; // no crossing on the road
    const layers = LAYERS(T)(p.realm);
    if (p.layer < layers || p.progress < 1000 || w.year < p.nextAttempt) continue;
    const target = (p.realm + 1) as Realm;
    const crossing = CROSSING_INTO[target]!;
    if (target === 2 && age(w, p) < K['cultivation.qiFromAge']) continue;
    // Above Spirit Refinement, a crossing needs a rare treasure of one's element, and a seat (docs/05 §6.3).
    const needsItem = p.realm >= K['treasure.minRealm'];
    if (needsItem && !heldTreasure(w, p)) continue;
    const seat = seatGate(w, T, p, target);
    if (seat === null) {
      p.nextAttempt = w.year + K['attempt.retryYears'];
      continue;
    }
    const vein = p.realm >= 2 ? chosenVein(w, p, veins) : null;
    let elixir = 'none';

    startAction(
      w,
      T,
      {
        kind: 'breakthrough',
        actorKind: 'person',
        actorId: p.id,
        targetKind: 'county',
        targetId: p.county,
        durationXun: 0,
        data: { targetRealm: target, crossing },
      },
      {
        reserve(world, tuning, rec) {
          elixir = reserveElixirFor(world, tuning, p, crossing, rec.id, rec.reservationIds);
          return true;
        },
        evaluate(world, tuning) {
          const believed = believedChance(tuning, p, crossing, elixir, vein);
          if (!wantsToTry(world, tuning, p, believed)) {
            p.nextAttempt = world.year + 1;
            return false;
          }
          return true;
        },
        resolve(world, tuning, rec) {
          // Commit the reserved elixir stones into a real consumption sink only now that the attempt proceeds.
          for (const resId of rec.reservationIds) commitReservation(world, resId, 'burn', 'elixir');
          rec.reservationIds.length = 0;

          // Acted out on beliefs: at the solar term they believe is their peak, on the vein they chose.
          if (needsItem) useTreasure(world, p); // spent, whatever comes of it
          const term = believedPeak(p) >= 0 ? believedPeak(p) : 0;
          const region = world.geo.counties[p.county].region;
          const occupants = world.living.filter((q) => alive(q) && q.realm >= target && world.geo.counties[q.county].region === region).length;
          const kin = [p.father, p.mother, p.spouse, ...p.children].some((k) => k >= 0 && alive(world.people[k]) && world.people[k].county === p.county);
          // One's master stands guard if they are there; otherwise a stronger housemate who is.
          const guard =
            teacherAtHand(world, p) ?? (p.faction >= 0 ? members(world, p.faction).find((q) => q.realm > p.realm && q.county === p.county && q.id !== p.id) : undefined);
          const candidate = { roots: p.roots, method: p.method ?? 'earth', elixir, heartDemons: p.heartDemons, daoInjuries: p.daoInjuries, comprehension: p.comprehension, fortune: p.fortune, protector: guard ? guard.method ?? 'earth' : undefined };
          const c = applyLaws(world.laws, candidate, { crossing, term, year: world.year, veinElement: vein, recipe: null, occupants, kin, protector: candidate.protector });
          const d = cursor(world.seed, 'BREAKTHROUGH', p.id, world.year);
          const r = resolveBreakthrough(c, crossing, [d.range(1, 20), d.range(1, 20), d.range(1, 20)], d.range(1, 20));
          world.stats[`attempt.${crossing}`] = (world.stats[`attempt.${crossing}`] ?? 0) + 1;
          world.stats[`attempt.${crossing}.${r.outcome}`] = (world.stats[`attempt.${crossing}.${r.outcome}`] ?? 0) + 1;
          const notability = target >= 5 ? 3 : target === 4 ? 2 : target === 3 ? 1 : 0;
          const realmName = REALM_NAMES[target];
          if (r.outcome === 'death') {
            die(world, tuning, p, 'breakthrough', { crossing: realmName });
            return r.outcome;
          }
          if (r.outcome === 'perfect' || r.outcome === 'success' || r.outcome === 'flawed') {
            p.realm = target;
            p.layer = 1;
            p.progress = 0;
            p.lifespan = Math.max(p.lifespan, age(world, p) + K['attempt.lifeLeftOnCrossing'], lifespanFor(world, tuning, target, p.id, 'ascend'));
            if (r.outcome === 'flawed') p.daoInjuries++;
            if (seat === 'main' || seat === 'lesser') takeSeat(world, p, seat);
            undergo(p, 'breakthrough.crossed');
            // A stronger housemate stood guard: remembered with gratitude (docs/14 §4).
            if (guard) remember(tuning, p, { year: world.year, kind: 'helped', person: guard.id, faction: guard.faction, weight: t(tuning, 'memory.guarded') });
            if (notability) record(world, r.outcome === 'flawed' ? 'breakthrough.flawed' : r.outcome === 'perfect' ? 'breakthrough.perfect' : 'breakthrough.success', { people: [p.id], county: p.county, x: realmName, y: target >= 4 ? 'Heaven and earth stirred for days.' : '', notability });
          } else if (r.outcome === 'backlash') {
            p.progress = K['attempt.backlash.progress'];
            p.heartDemons = clamp(p.heartDemons + K['attempt.backlash.heartDemons'], 0, 100);
            p.nextAttempt = world.year + K['attempt.retryYears'];
            undergo(p, 'breakthrough.failed');
            if (notability) record(world, 'breakthrough.backlash', { people: [p.id], county: p.county, x: realmName, notability: notability - 1 || 1 });
          } else {
            p.daoInjuries += K['attempt.crippled.daoInjuries'];
            p.layer = Math.max(1, p.layer - K['attempt.crippled.layers']);
            p.progress = 0;
            p.nextAttempt = world.year + K['attempt.crippled.retryTimes'] * K['attempt.retryYears'];
            undergo(p, 'breakthrough.crippled');
            if (notability) record(world, 'breakthrough.crippled', { people: [p.id], county: p.county, x: realmName, notability });
          }
          if (r.deviated) {
            p.heartDemons = clamp(p.heartDemons + K['attempt.deviation.heartDemons'], 0, 100);
            undergo(p, 'deviation'); // the mind goes astray: harder and rasher (temper.deviation.*)
            world.stats.deviations = (world.stats.deviations ?? 0) + 1;
          }
          return r.outcome;
        },
      },
    );
  }
}
