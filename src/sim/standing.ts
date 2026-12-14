// A leader's standing among their own people (owner's answer, docs/05 §5.6).
// Renown is the leader's record: victories raise it, defeats and the dead lower
// it, and it fades. Each member feels it in their own opinion of the leader, the
// young and the zealous most. Nothing here names a leader: the player's renown
// comes from the same battles as anyone's.

import type { Faction, Person, World } from './types.ts';
import { clamp, div } from './util.ts';
import { t, knobs, type Tuning } from './tuning.ts';
import { age } from './people.ts';

// The numbers read most here, once per tuning (engine-notes R3).
const knob = knobs([
  'admire.base',
  'admire.youthAge',
  'admire.zealPercent',
]);

/** Add to (or take from) the current leader's renown. */
export function acclaim(T: Tuning, f: Faction, delta: number): void {
  if (!f.tenure || !delta) return;
  const max = t(T, 'renown.max');
  f.tenure.renown = clamp((f.tenure.renown ?? 0) + delta, -max, max);
}

/** Renown fades a little each year, toward nothing. */
export function fadeRenown(T: Tuning, f: Faction): void {
  const r = f.tenure?.renown ?? 0;
  if (r) f.tenure!.renown = r > 0 ? Math.max(0, r - t(T, 'renown.fade')) : Math.min(0, r + t(T, 'renown.fade'));
}

/** How strongly `p` feels their leader's renown, in percent: the young and the zealous most. */
export function admiration(w: World, T: Tuning, p: Person): number {
  const K = knob(T);
  return K['admire.base'] + Math.max(0, K['admire.youthAge'] - age(w, p)) + div(p.personality.zeal * K['admire.zealPercent'], 100);
}

/** What the leader's renown adds to `p`'s opinion of them. */
export const renownRegard = (w: World, T: Tuning, p: Person, f: Faction): number => div((f.tenure?.renown ?? 0) * admiration(w, T, p), 100);

/**
 * A battle's outcome, felt by both leaders' people. Glory is measured against the odds:
 * beating a stronger foe is glorious, crushing a weak one is not, and losing when
 * favoured is shameful. `aChance` is the attacker's chance of winning, in permille.
 * Raids count for less; each of one's own dead counts against.
 */
export function acclaimBattle(T: Tuning, a: Faction, d: Faction, won: boolean, kind: 'raid' | 'war', aChance: number, attackerDead: number, defenderDead: number): void {
  const scale = kind === 'raid' ? t(T, 'renown.raidPercent') : 100;
  // Twice the surprise: an even fight gives the full amount, a sure thing nothing.
  const glory = (chanceOfWinner: number) => div(t(T, 'renown.win') * scale * (1000 - chanceOfWinner) * 2, 100 * 1000);
  const shame = (chanceOfLoser: number) => div(t(T, 'renown.loss') * scale * chanceOfLoser * 2, 100 * 1000);
  const dChance = 1000 - aChance;
  acclaim(T, a, (won ? glory(aChance) : -shame(aChance)) - attackerDead * t(T, 'renown.perDeath'));
  acclaim(T, d, (won ? -shame(dChance) : glory(dChance)) - defenderDead * t(T, 'renown.perDeath'));
}
