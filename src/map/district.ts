import type { ProjectedSettlement } from '../contracts/map.ts';
import { rand } from '../sim/util.ts';

// Local metres, +Z points down the screen at north-up. This is a visual plan,
// never a claim about a particular household, its wealth or its inventory.
export const METRE = 0.00026;
export const SPAN = 248;
export interface Site {
  x: number;
  z: number;
}
export interface Plot extends Site {
  width: number;
  depth: number;
  rotation: number;
  seed: number;
  role: 'hall' | 'wing' | 'house' | 'gate' | 'remnant';
  thatch: boolean;
  storeys: number;
}
export interface Lane {
  points: Site[];
  width: number;
}

export function footprint(s: ProjectedSettlement) {
  if (s.kind === 'ruin') return 0;
  // Small increases in reported population open additional plots. The
  // projection does not currently contain a measure of building investment.
  return Math.min(78, 3 + Math.floor(Math.max(0, s.population) / 1150));
}
export function district(seed: number, s: ProjectedSettlement, exits: Site[]) {
  const key = rand(seed, 'street plan', s.county, s.id);
  const fraction = (i: number, axis: number) => rand(key, 'plot', i, axis) / 4294967296;
  const count = footprint(s);
  const formal = s.kind === 'sect_gate' || s.kind === 'fortress';
  const court = formal || count >= 21;
  const size = count / 78;
  const angle = (fraction(0, 1) - 0.5) * 0.8;
  const rotate = (x: number, z: number) => ({
    x: x * Math.cos(angle) - z * Math.sin(angle),
    z: x * Math.sin(angle) + z * Math.cos(angle),
  });
  const lots: Plot[] = [],
    lanes: Lane[] = [];
  const place = (
    role: Plot['role'],
    i: number,
    x: number,
    z: number,
    width: number,
    depth: number,
    rotation: number,
  ) => {
    const main = role === 'hall';
    const thatch = !formal && (!main || !court) && fraction(i, 2) > 0.14 + 0.74 * size;
    const storeys = main
      ? s.kind === 'sect_gate'
        ? 3
        : court
          ? 2
          : 1
      : role === 'house' && !thatch && fraction(i, 3) < size * 0.34
        ? 2
        : 1;
    lots.push({
      ...rotate(x, z),
      role,
      width,
      depth,
      rotation: rotation + angle,
      seed: rand(key, 'joinery', i),
      thatch,
      storeys,
    });
  };
  if (count) {
    place('hall', 0, 0, court ? -7 : -2, court ? 21 : 12, court ? 11 : 8, 0);
    if (court) {
      place('wing', 1, -14, 5, 11, 6, -Math.PI / 2);
      place('wing', 2, 14, 5, 11, 6, Math.PI / 2);
      place('gate', 3, 0, 15, 10, 5, 0);
    }
  } else {
    for (let i = 0; i < 9; i++)
      place(
        'remnant',
        i,
        (fraction(i, 7) - 0.5) * 45,
        (fraction(i, 8) - 0.5) * 43,
        3 + fraction(i, 4) * 10,
        1.3,
        (Math.floor(fraction(i, 5) * 2) * Math.PI) / 2,
      );
  }

  // Follow the directions of the roads the observer knows. Merge coincident
  // trunks and bend around the main courtyard instead of cutting through it.
  const approach = rotate(0, court ? 20 : 7);
  for (const e of exits) {
    const len = Math.hypot(e.x, e.z);
    if (!len) continue;
    const end = { x: (100 * e.x) / len, z: (100 * e.z) / len };
    if (lanes.some((l) => Math.hypot(l.points.at(-1)!.x - end.x, l.points.at(-1)!.z - end.z) < 8)) continue;
    const side = end.x * Math.cos(angle) + end.z * Math.sin(angle) > 0 ? 1 : -1;
    const north = end.z * Math.cos(angle) - end.x * Math.sin(angle) < -15;
    const points = [approach];
    if (north) points.push(rotate(22 * side, approach.z), rotate(22 * side, -18));
    const a = points.at(-1)!;
    points.push({ x: a.x * 0.54 + end.x * 0.46, z: a.z * 0.54 + end.z * 0.46 }, end);
    lanes.push({ width: 3.6, points });
  }
  const along = (a: Site, b: Site, p: Site) => {
    const dx = b.x - a.x,
      dz = b.z - a.z;
    const u = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(p.x - a.x - dx * u, p.z - a.z - dz * u);
  };
  const bend = fraction(3, 10) * 8 - 4;
  const candidates = [];
  for (let row = -4; row <= 4; row++)
    for (let col = -5; col <= 5; col++) {
      const i = 100 + row * 11 + col;
      const x = col * 15.8 + (fraction(i, 4) - 0.5) * 3 + row * bend;
      const z = row * 16.5 + (fraction(i, 5) - 0.5) * 2.5;
      if (Math.abs(x) < (court ? 24 : 13) && Math.abs(z) < (court ? 24 : 13)) continue;
      const w = 7.1 + fraction(i, 6) * 4.6,
        d = 5.1 + fraction(i, 7) * 2.6;
      const site = rotate(x, z);
      if (lanes.some((l) => l.points.some((p, j) => j > 0 && along(l.points[j - 1], p, site) < w * 0.5 + 2)))
        continue;
      const score = Math.hypot(x * (0.75 + fraction(11, 11) * 0.5), z) + fraction(i, 9) * 26;
      candidates.push({ i, x, z, w, d, row, score });
    }
  const rows = new Set<number>();
  const built = new Set<number>();
  for (const { i, x, z, w, d, row } of candidates.sort((a, b) => a.score - b.score)) {
    if (lots.length >= count) break;
    place('house', i, x, z, w, d, (fraction(i, 8) - 0.5) * 0.28 + (row > 0 ? Math.PI : 0));
    rows.add(row);
    built.add(i);
  }
  for (const row of rows) {
    const line = candidates.filter((p) => p.row === row && built.has(p.i)).sort((a, b) => a.x - b.x);
    const sign = row > 0 ? -1 : 1;
    const points = line.map(({ x, z }) => rotate(x, z + sign * 7));
    // Keep side lanes out of the ancestral court.
    if (court && Math.abs(row) <= 1) {
      for (const side of [-1, 1]) {
        const edge = points.filter((_, j) => line[j].x * side > 0);
        if (edge.length)
          lanes.push({
            width: 1.75,
            points: [rotate(21 * side, row * 16.5 + 7 * sign), ...edge.sort((a, b) => (a.x - b.x) * side)],
          });
      }
    } else if (points.length > 1) lanes.push({ width: 1.85, points });
  }
  return { key, lots, lanes, court: court && count > 0, angle, approach, count };
}
export type District = ReturnType<typeof district>;
