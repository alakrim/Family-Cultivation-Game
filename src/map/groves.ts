import type { District } from './district.ts';
import type { Ground } from './architecture.ts';
import { cursor } from '../sim/util.ts';

type V = [number, number, number];
// Emit instance positions plus coarse, opaque geometry for casting shadows.
// The instanced crowns themselves are painted once by brushTrees().
export function trees(plan: District, ground: Ground, low: boolean) {
  const instances: number[] = [];
  const data: number[] = [];

  const rng = cursor(plan.key, 'garden');
  const r = () => rng.next() / 4294967296;
  function tree(x: number, z: number, h: number, kind: 'pine' | 'maple' | 'cypress' | 'plum') {
    const base = ground(x, z) - 0.35;
    const lean = (r() - 0.5) * 0.24;
    const type = kind === 'plum' ? 10 : kind === 'maple' ? 8 : kind === 'cypress' ? 4 : 0;
    instances.push(x, base, z, h, type + Math.floor(r() * (type >= 8 ? 2 : 4)), 0.84 + r() * 0.36);
    function triangle(a: V, b: V, c: V, ink: number, k: number) {
      for (const [u, y, v] of [a, b, c]) {
        data.push(
          x + (u + y * lean) * h,
          base + y * h,
          z + v * h,
          ((ink >> 16) * k) / 255,
          (((ink >> 8) & 255) * k) / 255,
          ((ink & 255) * k) / 255,
        );
      }
    }
    const bark = 0x533923;
    for (const side of [-1, 1]) {
      const a: V = [side * 0.038, 0, 0.03],
        b: V = [-side * 0.038, 0, -0.03],
        c: V = [0, 0.93, 0];
      triangle(a, b, c, bark, 1);
      triangle([a[0], 0, -0.03], [b[0], 0, 0.03], c, bark, 0.72);
    }
    const colour =
      kind === 'plum'
        ? 0xe79688
        : kind === 'maple'
          ? 0xb24820
          : kind === 'cypress'
            ? 0x275549
            : r() < 0.5
              ? 0x316244
              : 0x406436;
    const rings = kind === 'cypress' ? 3 : 4;
    for (let i = 0; i < rings; i++) {
      const tall = kind === 'cypress';
      const y = 0.38 + i * 0.165;
      const radius = tall ? 0.15 - i * 0.022 : (0.38 - i * 0.044) * (0.8 + 0.34 * r());
      const dx = (tall ? 0.04 : 0.22) * (r() - 0.5),
        dz = (tall ? 0.04 : 0.24) * (r() - 0.5);
      const n = low ? 5 : 7;
      const edge: V[] = [];
      for (let j = 0; j < n; j++) {
        const a = (6.283 * (j + 0.32 * i)) / n;
        const rad = radius * (0.75 + 0.39 * r());
        edge.push([dx + rad * Math.cos(a), y + 0.08 * r(), dz + rad * Math.sin(a)]);
      }
      const top: V = [dx * 0.6, y + (tall ? 0.4 : 0.19 + r() * 0.09), dz * 0.6];
      for (let j = 0; j < n; j++) {
        const a = edge[j],
          b = edge[(j + 1) % n];
        triangle(a, b, top, colour, 0.82 + 0.31 * r() + i * 0.09 + (a[2] - a[0]) * 0.37);
        triangle(b, a, [dx, y - 0.068, dz], colour, 0.55 + i * 0.06);
      }
    }
  }
  if (plan.court) {
    for (const side of [-1, 1]) {
      for (const k of [1, 10]) {
        const x = side * 9.15;
        tree(
          x * Math.cos(plan.angle) - k * Math.sin(plan.angle),
          x * Math.sin(plan.angle) + k * Math.cos(plan.angle),
          k === 1 ? 8.6 : 5.3,
          k === 1 ? (side < 0 ? 'plum' : 'maple') : 'cypress',
        );
      }
    }
  }
  for (const p of plan.lots) {
    if (p.role !== 'house' || r() < 0.1) continue;
    const u = p.width * 0.5 + 1.6,
      v = (r() - 0.5) * p.depth;
    tree(
      p.x + u * Math.cos(p.rotation) - v * Math.sin(p.rotation),
      p.z + u * Math.sin(p.rotation) + v * Math.cos(p.rotation),
      4.4 + r() * 6.1,
      r() < 0.09 ? 'maple' : r() < 0.6 ? 'cypress' : 'pine',
    );
  }
  // Scattered groups around the outskirts. Clear the roads and roofs.
  for (let i = 0; i < (low ? 51 : 98); i++) {
    const a = 6.283 * r(),
      radius = 22 + 96 * r();
    const cx = Math.cos(a) * radius,
      cz = Math.sin(a) * radius;
    const kind = r() < 0.1 ? 'maple' : r() < 0.2 ? 'cypress' : 'pine';
    for (let j = 0; j < 6; j++) {
      const x = cx + (r() - 0.5) * 22,
        z = cz + (r() - 0.5) * 22;
      if (plan.court && Math.hypot(x, z) < 25) continue;
      if (
        plan.lots.some(
          (p) => Math.abs(p.x - x) < p.width * 0.58 + 3 && Math.abs(p.z - z) < p.depth * 0.58 + 3,
        )
      )
        continue;
      if (
        plan.lanes.some((l) =>
          l.points.some((p, k) => {
            if (k === 0) return false;
            const b = l.points[k - 1],
              dx = b.x - p.x,
              dz = b.z - p.z;
            const t = Math.max(0, Math.min(1, ((x - p.x) * dx + (z - p.z) * dz) / (dx * dx + dz * dz || 1)));
            return Math.hypot(x - p.x - t * dx, z - p.z - t * dz) < 3.1;
          }),
        )
      )
        continue;
      tree(x, z, 6 + r() * 9.5, kind);
    }
  }
  return { instances: new Float32Array(instances), mesh: new Float32Array(data) };
}
