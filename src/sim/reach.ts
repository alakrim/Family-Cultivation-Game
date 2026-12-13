// How far a county is from the seat that rules it, in days of travel along the
// map's edges. Rule thins with distance: far counties pay less and grow restless.
// Derived from the geography, so it is cached, never saved.

import type { World } from './types.ts';

const cache = new WeakMap<object, Map<number, number[]>>();

/** Days of travel from `from` to every county (Dijkstra over the map's edges). */
export function travelDays(w: World, from: number): number[] {
  let byGeo = cache.get(w.geo);
  if (!byGeo) cache.set(w.geo, (byGeo = new Map()));
  const hit = byGeo.get(from);
  if (hit) return hit;
  const n = w.geo.counties.length;
  const days = new Array<number>(n).fill(1 << 30);
  const links: [number, number][][] = w.geo.counties.map(() => []);
  for (const e of w.geo.edges) {
    links[e.a].push([e.b, e.days]);
    links[e.b].push([e.a, e.days]);
  }
  days[from] = 0;
  const done = new Array<boolean>(n).fill(false);
  for (;;) {
    let u = -1;
    for (let i = 0; i < n; i++) if (!done[i] && days[i] < (1 << 30) && (u < 0 || days[i] < days[u])) u = i;
    if (u < 0) break;
    done[u] = true;
    for (const [v, d] of links[u]) if (days[u] + d < days[v]) days[v] = days[u] + d;
  }
  byGeo.set(from, days);
  return days;
}

/** Days from a county to its ruler's seat; 0 for the seat or an unruled county. */
export function distanceToSeat(w: World, county: number): number {
  const owner = w.counties[county].owner;
  if (owner < 0) return 0;
  const seat = w.factions[owner].seat;
  if (seat < 0 || seat === county) return 0;
  return travelDays(w, seat)[county];
}
