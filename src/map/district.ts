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
  // Split lanes from the visible approaches. Each ribbon has a bend and
  // an uneven end. Front doors turn towards their nearest lane tangent.
  if (count) {
    const spineCount = lanes.length;
    const spread = 2 + Math.floor(Math.sqrt(count) * 0.8);
    const segments: { a: Site; b: Site }[] = [];
    const offset = court ? 20 : 11;
    const branches: Lane[] = [];
    for (let arm = 0; arm < spread; arm++) {
      const side = arm % 2 ? 1 : -1;
      const bearing = ((arm + 0.5) * Math.PI * 2) / spread + (fraction(arm, 17) - 0.5) * 0.51;
      const dx = Math.cos(bearing),
        dz = Math.sin(bearing);
      const elbow = offset / Math.max(Math.abs(dx), Math.abs(dz));
      const points = [rotate(dx * elbow, dz * elbow)];
      const meander = (fraction(arm, 18) - 0.5) * 0.81;
      let x = dx * elbow,
        z = dz * elbow;
      for (let j = 0; j < 5; j++) {
        const theta = bearing + meander * Math.sin(j + arm) + 0.13 * side * j;
        x += Math.cos(theta) * 14;
        z += Math.sin(theta) * 14;
        points.push(rotate(x, z));
      }
      branches.push({ points, width: 1.55 + fraction(arm, 19) * 0.83 });
    }
    const all = [...lanes, ...branches];
    for (const lane of all)
      for (let k = 1; k < lane.points.length; k++)
        segments.push({ a: lane.points[k - 1], b: lane.points[k] });
    const sites = [];
    for (const [arm, line] of all.entries()) {
      for (let j = 1; j < line.points.length; j++) {
        const a = line.points[j - 1],
          b = line.points[j];
        const d = Math.hypot(b.x - a.x, b.z - a.z);
        if (d < 5) continue;
        const ux = (b.x - a.x) / d,
          uz = (b.z - a.z) / d;
        for (const side of [-1, 1])
          for (let n = 0; n < Math.max(1, Math.floor(d / 10)); n++) {
            const i = 500 + arm * 1000 + j * 40 + n * 2 + (side + 1) / 2;
            const w = 6.1 + fraction(i, 6) * 5.8,
              h = 4.8 + fraction(i, 7) * 3.3;
            const s = ((n + 0.22 + fraction(i, 8) * 0.55) * d) / Math.max(1, Math.floor(d / 10));
            const curb = side * (h * 0.5 + 3.1 + fraction(i, 11) * 3.7);
            const x = a.x + ux * s - uz * curb,
              z = a.z + uz * s + ux * curb;
            const r = Math.hypot(x, z);
            const rx = x * Math.cos(angle) + z * Math.sin(angle),
              rz = -x * Math.sin(angle) + z * Math.cos(angle);
            if (r > 99 || (Math.abs(rx) < offset + 5 && Math.abs(rz) < offset + 4)) continue;
            if (segments.some(({ a, b }) => along(a, b, { x, z }) < Math.min(5.5, h * 0.52 + 1.6))) continue;
            const theta = Math.atan2(uz, ux) + (side > 0 ? Math.PI : 0) + (fraction(i, 4) - 0.5) * 0.31;
            const score = r * (0.75 + fraction(arm, 81) * 0.44) + fraction(i, 9) * 24;
            sites.push({ rx, rz, x, z, theta, w, h, i, score, arm, j });
          }
      }
    }
    const ends = new Map<number, number>();
    for (const p of sites.sort((a, b) => a.score - b.score)) {
      if (lots.length >= count) break;
      if (lots.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < (p.w + q.width) * 0.53 + 1.5)) continue;
      place('house', p.i, p.rx, p.rz, p.w, p.h, p.theta - angle);
      ends.set(p.arm, Math.max(p.j, ends.get(p.arm) ?? 0));
    }
    for (const [i, branch] of branches.entries()) {
      const n = ends.get(i + spineCount);
      if (!n) continue;
      const start = branch.points[0];
      const anchor = lanes
        .flatMap((l) => l.points)
        .filter((p) => Math.hypot(p.x, p.z) < 34)
        .sort(
          (a, b) => Math.hypot(a.x - start.x, a.z - start.z) - Math.hypot(b.x - start.x, b.z - start.z),
        )[0];
      const path = branch.points.slice(0, n + 1);
      if (anchor && Math.hypot(anchor.x - start.x, anchor.z - start.z) < 19) path.unshift(anchor);
      lanes.push({ width: branch.width, points: path });
    }
  }
  return { key, lots, lanes, court: court && count > 0, angle, approach, count };
}
export type District = ReturnType<typeof district>;
