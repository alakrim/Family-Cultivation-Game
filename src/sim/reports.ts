// What a faction's leader has been told (docs/05 §5.6, docs/00 §2). The world is
// a mystery: a leader learns of what happens out of their sight only when one of
// their people sees it and tells them. A report names who told it. It is not
// proof, and it fades from mind after `report.years`.
//
// The same for every faction: what the player's faction has heard is what the
// player reads.

import type { Faction, Report, World } from './types.ts';
import { t, type Tuning } from './tuning.ts';
import { render } from './chronicle.ts';

/** `f`'s leader is told something. */
export function hear(w: World, T: Tuning, f: Faction, r: Omit<Report, 'year'>): void {
  const keep = w.year - t(T, 'report.years');
  f.heard = (f.heard ?? []).filter((x) => x.year > keep);
  f.heard.push({ year: w.year, ...r });
}

/** What `f` has heard lately, as its people told it, oldest first. */
export function heardLines(w: World, f: Faction): string[] {
  return (f.heard ?? []).map((r) => `Year ${r.year}: ${render(w, `report.${r.kind}`, { people: r.people, factions: [r.faction] })}`);
}
