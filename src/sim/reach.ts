// How far a county is from the seat that rules it, in days of travel along the
// map's edges. Rule thins with distance: far counties pay less and grow restless.
// Derived from the geography, so it is cached, never saved.

import type { World } from './types.ts';

const cache = new WeakMap<object, Map<number, number[]>>();
const roadCache = new WeakMap<object, [number, number][][]>();

/** Farther than any road leads: a county that cannot be reached. */
export const UNREACHABLE = 1 << 30;

/** Each county's roads: the neighbour at the other end, and the days it takes. */
export function roads(w: World): [number, number][][] {
  const hit = roadCache.get(w.geo);
  if (hit) return hit;
  const links: [number, number][][] = w.geo.counties.map(() => []);
  for (const e of w.geo.edges) {
    links[e.a].push([e.b, e.days]);
    links[e.b].push([e.a, e.days]);
  }
  for (const l of links) l.sort((x, y) => x[0] - y[0]);
  roadCache.set(w.geo, links);
  return links;
}

/** Days of travel from `from` to every county (Dijkstra over the map's edges). */
export function travelDays(w: World, from: number): number[] {
  let byGeo = cache.get(w.geo);
  if (!byGeo) cache.set(w.geo, (byGeo = new Map()));
  const hit = byGeo.get(from);
  if (hit) return hit;
  const n = w.geo.counties.length;
  const days = new Array<number>(n).fill(UNREACHABLE);
  const links = roads(w);
  days[from] = 0;
  const done = new Array<boolean>(n).fill(false);
  for (;;) {
    let u = -1;
    for (let i = 0; i < n; i++) if (!done[i] && days[i] < UNREACHABLE && (u < 0 || days[i] < days[u])) u = i;
    if (u < 0) break;
    done[u] = true;
    for (const [v, d] of links[u]) if (days[u] + d < days[v]) days[v] = days[u] + d;
  }
  byGeo.set(from, days);
  return days;
}

/**
 * The next county on a shortest road from `at` to `to`, and the days to it. Ties go to the
 * lower county id. `at` and 0 days when already there; -1 when `to` cannot be reached.
 */
export function nextCounty(w: World, at: number, to: number): [number, number] {
  if (at === to) return [at, 0];
  const left = travelDays(w, to);
  let best = -1;
  let bestDays = 0;
  let bestTotal = UNREACHABLE;
  for (const [v, d] of roads(w)[at]) {
    if (left[v] >= UNREACHABLE) continue;
    if (d + left[v] < bestTotal) {
      best = v;
      bestDays = d;
      bestTotal = d + left[v];
    }
  }
  return [best, bestDays];
}

/** Days from a county to its ruler's seat; 0 for the seat or an unruled county. */
export function distanceToSeat(w: World, county: number): number {
  const owner = w.counties[county].owner;
  if (owner < 0) return 0;
  const seat = w.factions[owner].seat;
  if (seat < 0 || seat === county) return 0;
  return travelDays(w, seat)[county];
}
