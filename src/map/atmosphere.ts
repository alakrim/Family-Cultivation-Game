import { airKinds, airMeshes } from '../../vendor/atlas/src/renderer/air.js';
import type { InstanceBatch, Placement } from './places.ts';
import { unit } from './streets.ts';

type Wash = keyof typeof airMeshes;
type Anchor = { x: number; y: number; z: number; size: number; variant: number };
const budget = { curl: 3, steam: 9, leaf: 9, glow: 28, ripple: 5 };
const empty = () => ({ curl: [], steam: [], leaf: [], glow: [], ripple: [] }) as Record<Wash, number[]>;

// A plume is anchored to the lip of a real flue. Use a separate material
// choice from the house layout so adding hearths cannot move a single lot.
export function hearths(buildings: Placement[], watched: boolean) {
  const stacks: Placement[] = [];
  for (const a of buildings) {
    if (!['lime', 'plank', 'reed', 'river', 'loft'].includes(a.model)) continue;
    const seed = (a.tint - 0.87) / 0.21;
    const select = (seed * 173.37) % 1;
    if (select > 0.32) continue;
    const dx = (seed < 0.5 ? -1 : 1) * 2.65,
      dz = -1.52;
    const x = a.x + a.size * (Math.cos(a.yaw) * dx - Math.sin(a.yaw) * dz);
    const z = a.z + a.size * (Math.sin(a.yaw) * dx + Math.cos(a.yaw) * dz);
    const h = a.model === 'loft' ? 14.67 : a.model === 'river' ? 10.07 : 9.33;
    if (stacks.some((b) => (b.x - x) ** 2 + (b.z - z) ** 2 < (12 * unit) ** 2)) continue;
    stacks.push({
      model: 'chimney',
      x,
      y: a.y + h * a.size,
      z,
      yaw: a.yaw,
      size: a.size,
      tint: 0.8 + 0.24 * seed,
      variant: watched ? seed : 0,
    });
  }
  return stacks;
}

// Build the visible lists alongside the existing instance buffers. Only
// time and wind uniforms change when the player is watching a still map.
export class Atmosphere {
  private rows = empty();
  private gusts: ({ tree: Placement; depth: number; score: number } | undefined)[] = [];
  private previous: (Placement | undefined)[];
  constructor(previous: (Placement | undefined)[] = []) {
    this.previous = previous;
  }
  get anchors() {
    return this.gusts.map((g) => g?.tree);
  }
  private put(name: Wash, a: Anchor, size: number, opacity: number, phase = a.variant, mirror = 1) {
    const rows = this.rows[name];
    if (rows.length >= budget[name] * 8) return;
    rows.push(a.x, a.y, a.z, size, mirror, 0, opacity, phase);
  }
  private lantern(a: Placement, dx: number, h: number, dz: number, size: number) {
    const x = a.x + (dx * Math.cos(a.yaw) - dz * Math.sin(a.yaw)) * a.size;
    const z = a.z + (dx * Math.sin(a.yaw) + dz * Math.cos(a.yaw)) * a.size;
    this.put(
      'glow',
      { ...a, x, z, y: a.y + h * a.size },
      size * a.size,
      0.61,
      (Math.abs(dx + dz * 1.72) * 0.43) % 1,
    );
  }
  add(a: Placement, depth: number, nx: number, ny: number, watched: boolean) {
    const { model, size, variant } = a;
    if (model === 'pine' || model === 'orchard') {
      // Prefer visible canopies away from the screen centre. One stroke
      // per sector, staggered to leave pauses between successive gusts.
      if (depth < 0.72 && Math.abs(nx) < 0.86 && Math.abs(ny) < 0.82) {
        // A camera pan must not keep restarting a stroke on the next
        // nearest tree. Reuse an anchor only if this visibility pass
        // encounters the same tree, even if it has crossed a sector line.
        const held = this.previous.indexOf(a);
        const sector = held >= 0 ? held : ny < -0.21 ? 2 : nx < 0 ? 0 : 1;
        const score =
          held >= 0
            ? -1
            : (Math.abs(nx) - 0.42) ** 2 + (ny - (sector === 2 ? -0.49 : 0.42)) ** 2 + 0.023 * variant;
        if (score < (this.gusts[sector]?.score ?? Infinity)) {
          this.gusts[sector] = { score, tree: a, depth };
        }
      }
      if (model === 'orchard' && depth < 0.11 && variant < 0.32 && Math.abs(nx) < 0.84 && Math.abs(ny) < 0.88)
        this.put('leaf', a, size, 0.92 * Math.min(1, (0.11 - depth) / 0.04), variant * 3);
      return;
    }
    if (!watched) return;
    if (model === 'chimney' && variant > 0.19 && depth < 0.107) {
      const steam = this.rows.steam;
      for (let i = 0; i < steam.length; i += 8)
        if ((steam[i] - a.x) ** 2 + (steam[i + 2] - a.z) ** 2 < (unit * 23) ** 2) return;
      this.put('steam', a, size * (13 + 5 * variant), 0.77 * Math.min(1, (0.107 - depth) / 0.032));
    } else if (model === 'lanterns') {
      for (let i = -3; i <= 3; i++) {
        const x = i * 1.38;
        this.lantern(a, x, 4.07 + x * x * 0.046, 0, 2.4);
      }
    } else if ((model === 'awning' || model === 'indigo') && variant > 0.35) {
      for (const side of [-1, 1]) this.lantern(a, side * 4.1, 2.58, 7, 2.35);
    } else if (model === 'span' && depth < 0.14 && variant < 0.39) {
      const x = a.x - 1.6 * size * Math.sin(a.yaw),
        z = a.z + 1.6 * size * Math.cos(a.yaw);
      this.put('ripple', { ...a, x, z, y: a.y - size * 0.89 }, size * 4.8, 0.59);
    }
  }
  batches(): InstanceBatch[] {
    for (const [i, g] of this.gusts.entries()) {
      if (!g) continue;
      const { tree, depth } = g;
      this.put(
        'curl',
        { ...tree, y: tree.y + Math.max(tree.size * 1.04, depth * 0.038) },
        depth * (0.171 + 0.058 * tree.variant),
        0.71 * Math.min(1, (0.72 - depth) / 0.16),
        (1 - i / 3 + tree.variant * 0.041) % 1,
        i % 2 ? -1 : 1,
      );
    }
    return (Object.keys(this.rows) as Wash[])
      .filter((k) => this.rows[k].length)
      .map((k) => ({
        kind: airKinds[k],
        mesh: airMeshes[k],
        rows: new Float32Array(this.rows[k]),
      }));
  }
}
