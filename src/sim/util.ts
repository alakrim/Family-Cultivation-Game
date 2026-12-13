// Small integer helpers shared by the simulation. No floating point in state.

// @ts-ignore: plain JavaScript module, no type declarations
import { rand as rawRand, cursor as rawCursor, str32 as rawStr32 } from '../../tools/rng.mjs';

export interface Cursor {
  next(): number;
  below(n: number): number;
  range(lo: number, hi: number): number;
  chance(percent: number): boolean;
  pick<T>(list: readonly T[]): T;
  weighted<T>(entries: readonly [T, number][]): T;
  shuffle<T>(list: readonly T[]): T[];
}

/** A pure hash of its context: the same keys always give the same uint32. */
export const rand: (...keys: (string | number)[]) => number = rawRand;
/** A small deterministic stream keyed by its context. */
export const cursor: (...keys: (string | number)[]) => Cursor = rawCursor;
export const str32: (s: string) => number = rawStr32;

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
export const div = (a: number, b: number): number => Math.floor(a / b);

/** Integer square root (floor). */
export function isqrt(n: number): number {
  if (n < 2) return n < 0 ? 0 : n;
  let x = Math.floor(Math.sqrt(n)); // exact for integers below 2^52; corrected below
  while (x * x > n) x--;
  while ((x + 1) * (x + 1) <= n) x++;
  return x;
}

/** Percent chance from a hashed context: roll(pct, seed, stream, ...keys). */
export const roll = (percent: number, ...keys: (string | number)[]): boolean => Math.floor((rand(...keys) * 100) / 4294967296) < percent;

/** Uniform integer in [0, n) from a hashed context: below(n, seed, stream, ...keys). */
export const below = (n: number, ...keys: (string | number)[]): number => Math.floor((rand(...keys) * n) / 4294967296);

/** Sorted insert of a number into a sorted array (no duplicates). */
export function addSorted(list: number[], v: number): void {
  let lo = 0;
  let hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid] < v) lo = mid + 1;
    else hi = mid;
  }
  if (list[lo] !== v) list.splice(lo, 0, v);
}

export function removeSorted(list: number[], v: number): void {
  const i = list.indexOf(v);
  if (i >= 0) list.splice(i, 1);
}

/** FNV-1a over a string, as 8 hex digits. Used for state hashes. */
export function hashString(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}
