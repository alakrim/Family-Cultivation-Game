import {
  buildStructureWithWindows,
  bakeHeightShadow,
  bakeLightField,
} from '../../vendor/atlas/src/renderer/structure.js';
import { METRE, SPAN, type District } from './district.ts';
import { trees } from './groves.ts';
import { rand } from '../sim/util.ts';

export type Ground = (x: number, z: number) => number;
type Lamp = { x: number; z: number; radius: number; power: number; nx?: number; nz?: number };

// One interleaved batch per neighbourhood. Store lit panes separately until
// packing so we can shade the same mesh at noon and dusk without regenerating.
export function architecture(plan: District, ground: Ground, near: boolean, low: boolean) {
  const chunks: Float32Array[] = [],
    lamps: Lamp[] = [];
  const glow: { start: number; end: number }[] = [];
  let length = 0;
  function add(mesh: Float32Array) {
    chunks.push(mesh);
    length += mesh.length;
  }
  for (const plot of plan.lots) {
    const { x, z, role, rotation, width, depth, thatch, storeys, seed } = plot;
    const hall = role === 'hall' && plan.court,
      gate = role === 'gate';
    const cos = Math.cos(rotation),
      sin = Math.sin(rotation);
    const location = (u: number, v: number) => ({ x: x + u * cos - v * sin, z: z + u * sin + v * cos });
    const floor = ground(x, z) + 0.16;
    const props: number[] = [];
    function box(
      u: number,
      y: number,
      v: number,
      w: number,
      h: number,
      d: number,
      colour: number,
      lit = false,
    ) {
      const first = length + props.length;
      const nodes = Array.from({ length: 8 }, (_, i) => {
        const p = location(u + (i & 1 ? w : -w) / 2, v + (i & 2 ? d : -d) / 2);
        return [p.x, floor + y + (i & 4 ? h : 0), p.z];
      });
      function face(a: number, b: number, c: number, d: number, k: number) {
        for (const j of [a, b, c, a, c, d])
          props.push(
            ...nodes[j],
            ((colour >> 16) * k) / 255,
            (((colour >> 8) & 255) * k) / 255,
            ((colour & 255) * k) / 255,
          );
      }
      face(4, 5, 7, 6, 1);
      face(0, 1, 5, 4, 0.63);
      face(1, 3, 7, 5, 0.69);
      face(3, 2, 6, 7, 0.93);
      face(2, 0, 4, 6, 0.83);
      if (lit) glow.push({ start: first, end: length + props.length });
    }
    if (role === 'remnant') {
      box(0, -1, 0, width, 1.3 + (seed % 17) / 10, depth, 0x847963);
      box(-width * 0.31, 0, 0, width * 0.37, 2.4, depth, 0x748063);
      add(new Float32Array(props));
      continue;
    }
    // Stepped stone plinths anchor the timber frame on small changes in slope.
    box(0, -4, 0, width + 1, 4.23, depth + 0.7, 0x867c68);
    if (hall) {
      for (let step = 0; step < 4; step++)
        box(0, 0, depth / 2 + step * 0.55, 6, 0.95 - step * 0.21, 1, 0xcac0a4);
      for (const side of [-1, 1]) {
        box(side * 7.5, 0, depth * 0.51, 8, 0.95, 0.26, 0x963c26);
        for (let j = 0; j < 6; j++)
          box(side * (3.45 + j * 1.6), 0.85, depth * 0.51, 0.32, 0.6, 0.32, 0xc99851);
      }
    }
    if (role === 'house') {
      // Kitchen yards, plank fencing and cloth sunshades face the lane.
      const eave = depth * 0.51;
      if (seed % 4 !== 0) {
        const fabric = [0x934032, 0x446268, 0xbb923f, 0x727249, 0xc0ad85][seed % 5];
        for (const side of [-1, 1]) box(width * 0.31 * side, 0, eave + 1.48, 0.13, 2.55, 0.13, 0x4e3122);
        for (let i = 0; i < 5; i++)
          box(
            (i - 2) * width * 0.134,
            2.47,
            eave + 0.68,
            width * 0.135,
            0.17,
            2.14,
            i % 2 ? fabric : 0xc2a976,
          );
        box(0, 0.15, eave + 1.37, width * 0.6, 0.72, 0.68, 0x774627);
        box(0, 0.88, eave + 1.37, width * 0.62, 0.13, 0.81, 0xd1a773);
      }
      if (seed % 3 === 0) {
        for (let j = 0; j <= 4; j++) box(width * 0.55, 0, -depth * 0.51 + j * 2, 0.15, 1.34, 0.15, 0x72583c);
        for (const y of [0.53, 1.03]) box(width * 0.55, y, -depth * 0.51 + 4, 0.12, 0.19, 8, 0x9d7d4d);
      }
      if (storeys === 2) {
        box(-width * 0.36, 2.25, eave + 0.1, 0.9, 1.52, 0.17, 0x812d22);
        box(-width * 0.36, 3.8, eave + 0.1, 1.34, 0.13, 0.3, 0xab8438);
      }
    }
    if (gate && near) {
      // Low stone garden lamps frame the approach. The flared caps are
      // several overlapping courses, each narrower than the last.
      for (const side of [-1, 1])
        for (const v of [4.1, -5.7]) {
          const u = side * 5.6;
          box(u, 0.08, v, 1.28, 0.27, 1.28, 0x8e876f);
          box(u, 0.32, v, 0.5, 1.35, 0.5, 0xa69b7a);
          box(u, 1.61, v, 1.13, 0.14, 1.13, 0x596059);
          box(u, 1.75, v, 0.82, 0.69, 0.82, 0xeab760, true);
          for (let j = 0; j < 4; j++)
            box(u, 2.44 + j * 0.14, v, 1.6 - 0.4 * j, 0.16, 1.6 - 0.4 * j, 0x414f49);
          lamps.push({ ...location(u, v), radius: 4.7, power: 0.84 });
        }
    }
    if (gate) {
      for (const side of [-1, 1]) {
        for (const offset of [6, 12, 18.75]) {
          box(offset * side, -0.2, 0, 0.92, 2.71, 1, 0x897a64);
          box(offset * side, 2.48, 0, 1.44, 0.28, 1.44, 0x365353);
        }
        box(11.9 * side, -0.55, 0, 14.2, 2.65, 0.7, 0xdec89c);
        box(11.9 * side, 2.06, 0, 14.35, 0.42, 1.14, 0x2d4646);
        box(18.8 * side, -0.6, -14, 0.72, 2.7, 28, 0xdac6a0);
        box(18.8 * side, 2.08, -14, 1.14, 0.42, 28, 0x344c4b);
      }
    }
    if (hall || gate) {
      const plaqueZ = depth * 0.49;
      box(0, gate ? 2.95 : 4.04, plaqueZ, 3.22, 0.95, 0.18, 0xad843c);
      box(0, gate ? 3.04 : 4.13, plaqueZ + 0.12, 3, 0.77, 0.14, 0x273c39);
      for (const side of [-1, 1]) {
        const u = (gate ? 2.95 : 5.4) * side,
          v = depth * 0.51;
        box(u, 2.2, v, 0.68, 1.05, 0.68, 0xcf3a18, true);
        box(u, 3.21, v, 0.76, 0.14, 0.76, 0x473326);
        box(u, 1.8, v, 0.09, 0.43, 0.09, 0xb38a38);
        lamps.push({ ...location(u, v), radius: 6, power: 0.88 });
      }
    }
    add(new Float32Array(props));
    const { mesh, windows } = buildStructureWithWindows({
      seed,
      width,
      depth,
      height: hall ? 5.4 : gate ? 3.85 : 3.25 + (seed % 15) * 0.055,
      bays: hall ? 5 : 3,
      storeys,
      wear: (seed % 97) / 110,
      detail: near && (hall || (!low && (gate || role === 'wing'))) ? 1 : 0,
      roof: thatch || (!hall && !gate && seed % 3 === 0) ? 'gable' : 'hip',
      cover: thatch ? 'thatch' : 'tile',
      sweep: thatch ? 0.035 : hall ? 0.38 : gate ? 0.29 : 0.12 + (seed % 12) * 0.009,
      pitch: hall ? 0.42 : thatch ? 0.52 : 0.35,
      overhang: hall ? 0.19 : 0.14,
      surface: thatch
        ? [0x967446, 0xa58451, 0xb49360][seed % 3]
        : hall
          ? 0x255053
          : [0x34484b, 0x3e5554, 0x363e43, 0x3c545b, 0x535553][seed % 5],
      trim: hall ? 0xe0aa59 : 0x9e7750,
      wall: thatch ? 0xc1a478 : 0xffe7ba,
      frame: hall || gate ? 0xa63721 : 0x733e29,
      window: 0x513927,
    });
    for (let j = 0; j < mesh.length; j += 6) {
      const u = mesh[j],
        v = mesh[j + 2];
      mesh[j] = x + u * cos - v * sin;
      mesh[j + 1] += floor + 0.2;
      mesh[j + 2] = z + u * sin + v * cos;
    }
    for (const w of windows) {
      if (rand(seed, 'lamp', w.first) % 100 > (hall ? 94 : thatch ? 28 : 61)) continue;
      glow.push({ start: length + w.first * 6, end: length + (w.first + w.count) * 6 });
      lamps.push({
        ...location(w.x, w.z),
        nx: w.nx * cos - w.nz * sin,
        nz: w.nx * sin + w.nz * cos,
        radius: 5.8,
        power: 0.58,
      });
    }
    add(mesh);
  }
  const grove = trees(plan, ground, low);
  const treeStart = length / 6;
  add(grove.mesh);
  const mesh = new Float32Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    mesh.set(chunk, offset);
    offset += chunk.length;
  }
  const size = low ? 256 : 512,
    span = SPAN;
  const { intensity } = bakeLightField(lamps, { size, span });
  // Shift every height by a constant before projecting, so downhill lots
  // also cast shadows. Undo the same translation at sampling time.
  const rise = 32;
  for (let i = 1; i < mesh.length; i += 6) mesh[i] += rise;
  const { heights } = bakeHeightShadow(mesh, { size, span, dx: 0.65, dz: -0.55 });
  for (let i = 1; i < mesh.length; i += 6) mesh[i] -= rise;
  const mask = new Uint8Array(size * size * 2);
  for (let i = 0; i < heights.length; i++) {
    mask[2 * i] = Math.min(255, Math.round(heights[i] * 3));
    mask[2 * i + 1] = intensity[i];
  }
  // XYZ in metres and four normalized bytes for pigment and emission.
  const vertices = new Float32Array(treeStart * 4);
  const bytes = new Uint8ClampedArray(vertices.buffer);
  for (let i = 0, j = 0; i < treeStart * 6; i += 6, j += 4) {
    vertices[j] = mesh[i];
    vertices[j + 1] = mesh[i + 1];
    vertices[j + 2] = mesh[i + 2];
    for (let k = 0; k < 3; k++) bytes[4 * j + 12 + k] = mesh[i + 3 + k] * 255;
  }
  for (const { start, end } of glow) for (let i = start; i < end; i += 6) bytes[(i / 6) * 16 + 15] = 255;
  return { vertices, mask, size, rise, instances: grove.instances };
}

export function heightAt(
  sample: (u: number, v: number) => number,
  sea: number,
  relief: number,
  u: number,
  v: number,
) {
  const height = (x: number, z: number) =>
    (relief *
      Math.pow(Math.max(0, (sample(u + (x * METRE) / 2, v + (z * METRE) / 2) - sea) / (1 - sea)), 1.22)) /
    METRE;
  const base = height(0, 0);
  return { base: base * METRE, ground: (x: number, z: number) => height(x, z) - base + 0.72 };
}
