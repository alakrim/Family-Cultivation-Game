// What people owe each other (docs/14 §3.3, B4). A debt is kept by the one who owes: to whom, for
// what, how much and since when. It is made when someone is saved, helped, taken in or given a
// gift (life.ts `remember`). It fades with the years, read when needed rather than worn down each
// year. It is paid when the one owed calls it in and the debtor answers, and broken when they
// refuse (acts.ts). Debts die with the debtor; a debt to the dead is owed to no one.

import type { Debt, Person } from './types.ts';
import { t, type Tuning } from './tuning.ts';
import { clamp, div } from './util.ts';

/** How much of a debt is left in `year`. */
export const left = (T: Tuning, d: Debt, year: number): number => Math.max(0, d.weight - Math.max(0, year - d.since) * t(T, 'debt.fadePerYear'));

/** `p` now owes `d.to`: added to what they owe them already, the weakest let go past `debt.max`. */
export function owe(T: Tuning, p: Person, d: Debt): void {
  if (d.weight <= 0) return;
  const list = (p.debts ??= []);
  const had = list.find((x) => x.to === d.to);
  if (had) {
    had.weight = clamp(left(T, had, d.since) + d.weight, 0, 100);
    had.since = d.since;
    had.why = d.weight >= div(had.weight, 2) ? d.why : had.why;
  } else list.push({ ...d, weight: clamp(d.weight, 0, 100) });
  const kept = list.filter((x) => left(T, x, d.since) > 0);
  kept.sort((a, b) => left(T, b, d.since) - left(T, a, d.since) || a.to - b.to);
  kept.length = Math.min(kept.length, t(T, 'debt.max'));
  if (kept.length) p.debts = kept;
  else delete p.debts;
}

/** How much `p` owes `to` in `year` (0: nothing). */
export function owed(T: Tuning, p: Person, to: number, year: number): number {
  if (!p.debts) return 0;
  let s = 0;
  for (const d of p.debts) if (d.to === to) s += left(T, d, year);
  return s;
}

/** What `p` owes, in `year`: to whom and how much, the most first. */
export function debtsOf(T: Tuning, p: Person, year: number): { to: number; why: Debt['why']; weight: number }[] {
  return (p.debts ?? [])
    .map((d) => ({ to: d.to, why: d.why, weight: left(T, d, year) }))
    .filter((d) => d.weight > 0)
    .sort((a, b) => b.weight - a.weight || a.to - b.to);
}

/** The debt of `p` to `to` is over: paid, or broken. */
export function settle(p: Person, to: number): void {
  if (!p.debts) return;
  p.debts = p.debts.filter((d) => d.to !== to);
  if (!p.debts.length) delete p.debts;
}
