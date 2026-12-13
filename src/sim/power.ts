// What one cultivator counts for in a fight (owner's answer, docs/05 §6.1).
// Each realm is about four times the one below. Within a realm, each layer adds
// a little; from Spirit Refinement up, very little, so experts of one realm are
// close to each other. A wound halves it for a while. A lesser seat counts for
// less than the main one (docs/05 §6.3).

import type { Person, World } from './types.ts';
import { REALM_KEYS } from './types.ts';
import { div } from './util.ts';
import { t, type Tuning } from './tuning.ts';

// Realm power and layer step, read once per tuning: this is asked for every fighter in every reckoning.
const tables = new WeakMap<Tuning, { base: number[]; step: number[]; wound: number; lesser: number }>();
function table(T: Tuning) {
  let tb = tables.get(T);
  if (!tb) {
    const base = REALM_KEYS.map((k, r) => (r < 1 ? 0 : t(T, `power.${k}`)));
    const step = REALM_KEYS.map((k, r) => (r < 1 ? 0 : t(T, `power.layerPercent.${k}`)));
    tb = { base, step, wound: t(T, 'duel.woundPower'), lesser: t(T, 'seat.lesserPower') };
    tables.set(T, tb);
  }
  return tb;
}

export function personPower(w: World, T: Tuning, p: Person): number {
  if (p.realm < 1) return 0;
  const tb = table(T);
  let base = div(tb.base[p.realm] * (100 + (p.layer - 1) * tb.step[p.realm]), 100);
  if (p.seat === 1) base = div(base * tb.lesser, 100); // a lesser seat stands below the main one
  if (p.arts) base = div(base * (100 + p.arts), 100); // arts honed in seclusion
  return (p.woundedUntil ?? -1) > w.year ? div(base * tb.wound, 100) : base;
}
