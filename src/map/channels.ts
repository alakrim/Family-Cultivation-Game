import type { Geography } from '../contracts/map.ts';
import { createRng } from '../../vendor/atlas/src/core/rng.js';
import type { watershed } from './geography.ts';
import type { Point } from './landscape.ts';

const clamp = (x: number) => Math.min(1, Math.max(0, x));

// One RGBA field for the whole watershed. Distance downstream sets phase,
// so tributaries meet the main current without a seam at each cell edge.
export function channels(g: Geography, basin: ReturnType<typeof watershed>) {
  const scale = 16,
    width = scale * g.width,
    height = scale * g.height;
  const bytes = new Uint8Array(width * height * 4);
  const rng = createRng(g.seed + '/riverbank');
  const knots = Array.from(basin.outlet, (_, i) => ({
    x: ((i % g.width) + 0.5 + rng.range(-0.32, 0.32)) * scale,
    y: (Math.floor(i / g.width) + 0.5 + rng.range(-0.32, 0.32)) * scale,
  }));
  const distance = new Int32Array(knots.length).fill(-1);
  function downstream(i: number): number {
    if (i < 0) return 0;
    if (distance[i] < 0) distance[i] = 1 + downstream(basin.outlet[i]);
    return distance[i];
  }
  for (const i of basin.cells) {
    const j = basin.outlet[i],
      flow = basin.flow[i];
    if (flow < 12 || j < 0) continue;
    const a = knots[i],
      b = knots[j],
      c = knots[basin.outlet[j]] ?? b;
    const radius = Math.min(3.55, 0.63 + 0.18 * Math.sqrt(flow));
    const steps = 32;
    for (let k = 0; k <= steps; k++) {
      const t = k / steps,
        p = (1 - t) ** 2 * 0.5,
        q = t * t * 0.5;
      const x = p * a.x + (1 - p - q) * b.x + q * c.x;
      const y = p * a.y + (1 - p - q) * b.y + q * c.y;
      const angle = (t - downstream(i)) * 5.3;
      const red = Math.round(127.5 + 127.5 * Math.cos(angle)),
        green = Math.round(127.5 + 127.5 * Math.sin(angle));
      const bank = radius * (1 + 0.11 * Math.sin(angle * 1.8) + 0.06 * Math.sin(0.53 * x + 0.42 * y));
      for (let v = Math.floor(y - bank - 1); v <= y + bank + 1; v++)
        for (let u = Math.floor(x - bank - 1); u <= x + bank + 1; u++) {
          if (u < 0 || v < 0 || u >= width || v >= height) continue;
          const d2 = (u + 0.5 - x) ** 2 + (v + 0.5 - y) ** 2;
          if (d2 > (bank + 0.75) ** 2) continue;
          const d = Math.sqrt(d2);
          const coverage = Math.round(255 * clamp(0.48 + 0.64 * (bank - d)));
          const o = 4 * (u + v * width);
          const depth = Math.round(255 * clamp(1 - d / (bank + 0.4)));
          if (coverage < bytes[o + 3] || (coverage === bytes[o + 3] && depth <= bytes[o + 2])) continue;
          bytes[o] = red;
          bytes[o + 1] = green;
          bytes[o + 2] = depth;
          bytes[o + 3] = coverage;
        }
    }
  }
  // Keep the family's foundation dry, even when a county centre is
  // immediately beside a confluence. Retain the old bed in the soil.
  for (const county of g.counties) {
    const x = (county.x + 0.5) * scale,
      y = (county.y + 0.5) * scale;
    for (let v = y - 5; v < y + 5; v++)
      for (let u = x - 6; u < x + 6; u++) {
        const r = Math.hypot((u + 0.5 - x) / width, (v + 0.5 - y) / height);
        bytes[4 * (u + width * v) + 3] *= clamp((r - 0.00255) / 0.00125);
      }
  }
  return { bytes, width, height };
}

// Within the saved corridor choose a smooth bank on either side. Costs
// favour staying on the same bank and crossing narrow reaches directly.
// The resulting polyline is shared with the traveller projection.
export function followBanks(
  points: Point[],
  river: (u: number, v: number) => number,
  height: (u: number, v: number) => number,
) {
  const n = points.length;
  if (n < 4) return points;
  // Only allocate alternative alignments within a few samples of an
  // obstacle. Most of the map is dry and already follows its corridor.
  const detour = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const p = points[i];
    if (river(p.x, p.y) > 0.01 || height(p.x, p.y) < 0.36) detour.fill(1, Math.max(0, i - 5), i + 6);
  }
  const paths: Point[][] = [],
    prev: number[][] = [];
  let costs = [0];
  for (let i = 0; i < n; i++) {
    const p = points[i],
      a = points[i - 1] ?? p,
      b = points[i + 1] ?? p;
    const dx = b.x - a.x,
      dy = b.y - a.y,
      len = Math.hypot(dx, dy) || 1;
    const count = detour[i] ? Math.min(5, i, n - 1 - i) : 0;
    const row: Point[] = [],
      parents: number[] = [],
      next: number[] = [];
    for (let k = -count; k <= count; k++) {
      const offset = k * 0.00136;
      const x = p.x - (offset * dy) / len,
        y = p.y + (offset * dx) / len;
      row.push({ x, y });
      let cost = Infinity,
        pick = 0;
      if (!i) cost = 0;
      else
        for (let j = 0; j < costs.length; j++) {
          const last = paths[i - 1][j];
          const distance = ((last.x - x) ** 2 + (last.y - y) ** 2) * 1e6;
          const change = (x - last.x - (p.x - a.x)) ** 2 + (y - last.y - (p.y - a.y)) ** 2;
          const step = costs[j] + distance * 0.21 + change * 1.24e6;
          if (step < cost) {
            cost = step;
            pick = j;
          }
        }
      parents.push(pick);
      next.push(cost + k * k * 0.113 + river(x, y) * 16 + Math.max(0, 0.36 - height(x, y)) * 680);
    }
    paths.push(row);
    prev.push(parents);
    costs = next;
  }
  let pick = 0;
  let result = new Array<Point>(n);
  for (let i = n - 1; i >= 0; i--) {
    result[i] = paths[i][pick];
    pick = prev[i][pick];
  }
  for (let k = 0; k < 2; k++) {
    result = result.map((p, i) => {
      if (!i || i === n - 1) return p;
      const a = result[i - 1],
        b = result[i + 1];
      const candidate = { x: (a.x + 2 * p.x + b.x) * 0.25, y: (a.y + 2 * p.y + b.y) * 0.25 };
      return river(candidate.x, candidate.y) > river(p.x, p.y) + 0.1 ? p : candidate;
    });
  }
  return result;
}
