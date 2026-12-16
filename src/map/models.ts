// Models share ATLAS's Y-up, XYZ RGB layout. Local units are common to
// every adjoining part, from a gate post to the cap of a garden wall.
import { createRng } from '../../vendor/atlas/src/core/rng.js';
import { bakeHeightShadow, buildStructureWithWindows } from '../../vendor/atlas/src/renderer/structure.js';

type Vec = [number, number, number];
class Brush {
  data: number[] = [];
  triangle(a: Vec, b: Vec, c: Vec, colour: number, value = 1) {
    const r = ((colour >> 16) * value) / 255,
      g = (((colour >> 8) & 255) * value) / 255,
      blue = ((colour & 255) * value) / 255;
    for (const v of [a, b, c]) this.data.push(...v, r, g, blue);
  }
  quad(a: Vec, b: Vec, c: Vec, d: Vec, colour: number, value = 1) {
    this.triangle(a, b, c, colour, value);
    this.triangle(c, d, a, colour, value);
  }
  slab(x: number, y: number, z: number, w: number, h: number, d: number, colour: number) {
    const ring = (level: number): Vec[] => [
      [x - w / 2, level, z - d / 2],
      [x + w / 2, level, z - d / 2],
      [x + w / 2, level, z + d / 2],
      [x - w / 2, level, z + d / 2],
    ];
    const bottom = ring(y),
      top = ring(y + h);
    this.quad(top[0], top[1], top[2], top[3], colour);
    if (!h) return;
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      this.quad(bottom[i], bottom[j], top[j], top[i], colour, [0.62, 0.76, 0.88, 0.68][i]);
    }
  }
  // Negative colour channels are motion and lighting flags for ATLAS.
  mark(start: number, channel: 0 | 1 | 2, below = Infinity) {
    for (let i = start; i < this.data.length; i += 6)
      if (this.data[i + 1] < below) this.data[i + 3 + channel] *= -1;
  }
  finish() {
    return new Float32Array(this.data);
  }
}

// Tile and joinery traditions vary independently of the size of the town.
const buildings = {
  reed: {
    width: 10,
    depth: 7,
    height: 4,
    cover: 'thatch',
    roof: 'gable',
    pitch: 0.51,
    sweep: 0,
    wall: 0xbe985e,
    frame: 0x593626,
    surface: 0xc79554,
    wear: 0.92,
  },
  plank: {
    width: 9,
    depth: 7,
    height: 4.7,
    cover: 'board',
    roof: 'gable',
    pitch: 0.42,
    sweep: 0.03,
    wall: 0xc9976b,
    frame: 0x522f1e,
    surface: 0x855a3f,
    wear: 0.66,
  },
  lime: {
    width: 12,
    depth: 7,
    height: 5,
    roof: 'gable',
    pitch: 0.36,
    sweep: 0.055,
    wall: 0xffedc9,
    frame: 0x69402d,
    surface: 0x354752,
    wear: 0.38,
  },
  river: {
    width: 11,
    depth: 8,
    height: 5.1,
    roof: 'hip',
    pitch: 0.41,
    sweep: 0.13,
    wall: 0xe5d4ac,
    frame: 0x743420,
    surface: 0x275754,
    wear: 0.36,
  },
  loft: {
    width: 11,
    depth: 8,
    height: 4.8,
    storeys: 2,
    roof: 'gable',
    pitch: 0.42,
    sweep: 0.08,
    wall: 0xe3bd8f,
    frame: 0x613326,
    surface: 0x324350,
  },
  tower: {
    width: 10,
    depth: 10,
    height: 5.7,
    storeys: 3,
    roof: 'hip',
    pitch: 0.49,
    sweep: 0.19,
    wall: 0xf3ddad,
    frame: 0x89332b,
    surface: 0x254953,
  },
  hall: {
    width: 17,
    depth: 10,
    height: 6,
    bays: 5,
    roof: 'hip',
    pitch: 0.4,
    sweep: 0.17,
    wall: 0xefdaad,
    frame: 0x8e3724,
    surface: 0x243b45,
    trim: 0xd9a355,
    overhang: 0.19,
    foundation: 0.19,
  },
  gate: {
    width: 8,
    depth: 5,
    height: 4.4,
    roof: 'hip',
    pitch: 0.43,
    sweep: 0.16,
    wall: 0xebd2a3,
    frame: 0x8b321f,
    surface: 0x28484c,
    overhang: 0.22,
  },
};
export type Building = keyof typeof buildings;
const cache = new Map<string, Float32Array>();
export function dwelling(name: Building, close: boolean) {
  const key = name + Number(close);
  let result = cache.get(key);
  if (!result) {
    const { mesh, windows } = buildStructureWithWindows({
      ...buildings[name],
      seed: createRng(name).seed,
      detail: Number(close),
    });
    // Retain cool shadow beneath the eaves as the camera turns.
    // The light field is baked once per roof type and level of detail.
    const { size, span, heights, dx, dz } = bakeHeightShadow(mesh, {
      size: 96,
      span: 42,
      dx: 0.51,
      dz: -0.35,
    });
    for (let i = 0; i < mesh.length; i += 6) {
      const h = mesh[i + 1];
      const u = Math.floor((0.5 + (mesh[i] + h * dx) / span) * size);
      const v = Math.floor((0.5 + (mesh[i + 2] + h * dz) / span) * size);
      const cover = Math.min(1, Math.max(0, ((heights[v * size + u] ?? 0) - h - 0.55) / 2.1));
      mesh[i + 3] *= 1 - 0.34 * cover;
      mesh[i + 4] *= 1 - 0.29 * cover;
      mesh[i + 5] *= 1 - 0.16 * cover;
    }
    for (const row of windows) for (let j = row.first; j < row.first + row.count; j++) mesh[6 * j + 3] *= -1;
    result = mesh;
    cache.set(key, mesh);
  }
  return result!;
}

// The trunk bends away from the heavy side of the crown. Each bough
// ends in a spreading, torn-edged pad of needles or a cluster of leaves.
function tree(seed: number, deciduous: boolean, simplified = false) {
  const b = new Brush(),
    rng = createRng(seed);
  function stem(a: Vec, c: Vec, r: number) {
    const offset = b.data.length;
    const ring = ([x, y, z]: Vec, i: number, s: number): Vec => [
      x + s * Math.cos(i * 2.094),
      y,
      z + s * Math.sin(i * 2.094),
    ];
    for (let i = 0; i < 3; i++)
      b.quad(
        ring(a, i, r),
        ring(a, i + 1, r),
        ring(c, i + 1, r * 0.59),
        ring(c, i, r * 0.59),
        0x554331,
        0.59 + 0.23 * i,
      );
    // Negative green tells the leaf shader to leave the bark alone.
    for (let i = offset + 4; i < b.data.length; i += 6) b.data[i] *= -1;
  }
  const split: Vec = [0.036, 0.32, -0.027],
    elbow: Vec = [-0.074, 0.61, 0.013],
    top: Vec = [0.042, 0.91, 0.024];
  stem([0, -0.17, 0], split, 0.047);
  stem(split, elbow, 0.036);
  stem(elbow, top, 0.025);
  const count = deciduous ? 7 : 6;
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1),
      a = i * 2.4;
    const r = (deciduous ? 0.26 : 0.3) * (1 - t * 0.43);
    const reach = deciduous ? 0.26 * (1 - t * t) : 0.31 * (1 - t);
    const x = Math.cos(a) * reach,
      z = Math.sin(a) * reach;
    const y = (deciduous ? 0.43 : 0.34) + t * (deciduous ? 0.42 : 0.57) + rng.range(-0.045, 0.045);
    const h = (deciduous ? 0.234 : 0.12) * rng.range(0.84, 1.22);
    const root: Vec = [x, y, z];
    if (!simplified && i < count - 1) stem(t < 0.48 ? split : elbow, root, 0.016);
    const colour = deciduous ? (i < 3 ? 0x4c6b39 : 0x749151) : i < 4 ? 0x1d4b42 : 0x326954;
    const ring: Vec[] = [],
      upper: Vec[] = [];
    const sides = 6;
    for (let j = 0; j < sides; j++) {
      const radius = r * rng.range(0.78, 1.22),
        theta = (j * Math.PI * 2) / sides;
      const dx = radius * Math.cos(theta),
        dz = radius * Math.sin(theta);
      ring.push([x + dx, y + h * rng.range(-0.32, 0.19), z + dz]);
      upper.push([x + dx * 0.7, y + h * rng.range(0.42, 0.82), z + dz * 0.73]);
    }
    const tip: Vec = [x - 0.042, y + h, z + 0.029];
    for (let j = 0; j < sides; j++) {
      const k = (j + 1) % sides;
      if (simplified) {
        b.triangle(tip, ring[j], ring[k], colour, 0.72 + 0.06 * j);
        continue;
      }
      b.triangle([x, y - h * 0.31, z], ring[j], ring[k], colour, rng.range(0.44, 0.67));
      b.quad(ring[j], upper[j], upper[k], ring[k], colour, rng.range(0.57, 0.98));
      b.triangle(tip, upper[j], upper[k], colour, rng.range(0.88, 1.29));
    }
  }
  return b.finish();
}

// Small projected crowns keep their colour and silhouette with 16 faces.
function distantTree(deciduous: boolean) {
  const b = new Brush();
  const tint = deciduous ? 0x839843 : 0x295a4d;
  for (let tier = 0; tier < 2; tier++) {
    const r = (deciduous ? 0.42 : 0.31) - tier * 0.08,
      y = (deciduous ? 0.39 : 0.18) + tier * 0.28;
    const ring = (i: number): Vec => [
      Math.cos((i * Math.PI) / 4) * r,
      y + 0.038 * Math.cos(i * 2.35),
      Math.sin((i * Math.PI) / 4) * r,
    ];
    for (let i = 0; i < 8; i++)
      b.triangle(
        ring(i),
        ring(i + 1),
        [tier ? -0.075 : 0.09, y + (deciduous ? 0.35 : 0.51), 0.08],
        tint,
        0.62 + 0.08 * i,
      );
  }
  return b.finish();
}

function enclosure() {
  const b = new Brush();
  // Flagstones, shaded galleries and a tiled garden wall.
  const rng = createRng('paving');
  b.slab(0, -0.65, 0, 31, 0.85, 31, 0xb89c74);
  for (let i = -6; i <= 6; i++)
    for (let j = 0; j < 12; j++) {
      const x = i * 2.22,
        z = j * 2.28 - 12;
      const edge = Math.abs(x) > 8 || z < -2.5;
      const shadow = (x > 8 && z < 4) || (x < -7 && z < 4) || (x > -0.5 && z > 8);
      b.slab(
        x,
        0.2,
        z,
        2.17,
        0.027,
        2.23,
        shadow ? 0x887a61 : edge ? 0xae9570 : rng.pick([0xd6bc87, 0xceb581, 0xc0ad86]),
      );
    }
  b.slab(0, 0.23, -8, 20, 0.14, 12, 0x897964);
  b.slab(0, 0.24, -1.7, 7, 0.17, 1.3, 0x70695c);
  b.slab(0, 0.41, -2.14, 6.6, 0.18, 1.07, 0xb4a18c);
  for (let i = 0; i < 10; i++) b.slab(0, 0.2, i * 1.6 - 2, 3.8, 0.12, 1.52, i % 3 ? 0xb7ac94 : 0xaea694);
  for (const s of [-1, 1]) {
    for (const [x, z, w, d] of [
      [s * 14.8, 0, 0.65, 30],
      [s * 9.5, 14.7, 11, 0.65],
      [s * 7.5, -14.7, 15, 0.65],
    ]) {
      b.slab(x, 0.2, z, w, 2.1, d, 0xecdcb6);
      b.slab(x, 2.3, z, w + 0.45, 0.39, d + 0.45, 0x34454a);
    }
    b.slab(s * 6, 0.23, 5, 5.6, 0.19, 7.6, 0x71664d);
    b.slab(s * 6, 0.42, 5, 5.1, 0.04, 7.1, 0x677849);
    for (let k = 0; k < 8; k++) {
      const x = s * 6 + rng.range(-2, 2),
        z = 5 + rng.range(-3, 3);
      b.slab(x, 0.46, z, 0.6, rng.range(0.2, 0.7), 0.58, rng.pick([0x526047, 0x758644, 0x898273]));
    }
    for (let j = 0; j < 25; j++) b.slab(s * 14.8, 2.69, j * 1.19 - 14.4, 1.23, 0.13, 0.19, 0x475858);
    b.slab(s * 3, 0.3, 16, 0.22, 4, 0.22, 0x722f20);
    b.slab(s * 3, 3.1, 16, 0.87, 1.24, 0.87, 0xc34020);
    b.slab(s * 3, 4.34, 16, 1, 0.17, 1, 0x392722);
  }
  return b.finish();
}
// Follow one shared curve for adjacent paddies. Packed-earth bunds
// remain visible after the rice is harvested or the fields frost over.
function field(seed: number, banks: boolean) {
  const b = new Brush(),
    rng = createRng(seed);
  const bend = rng.range(-2.7, 2.7);
  const strips = rng.int(3, 5);
  const left = rng.range(0.3, 3.8),
    right = rng.range(0.2, 3.7);
  const at = (u: number, v: number, h: number): Vec => [
    -9 + left * v + u * (18 - (left + right) * v) + Math.sin(4 * v) * 0.65,
    h + 0.3 * (1 - v),
    -7 + 14 * v + bend * (1 - v * 0.6) * Math.sin(u * 3.1) + Math.sin(5 * u + v) * 0.63,
  ];
  function ribbon(u: number, v: number, w: number, d: number, h: number, c: number) {
    b.quad(at(u, v, h), at(u + w, v, h), at(u + w, v + d, h), at(u, v + d, h), c, rng.range(0.86, 1.08));
  }
  for (let i = 0; i < strips; i++)
    for (let j = 0; j < 7; j++) {
      const u = j / 7,
        v = i / strips;
      const rise = (strips - 1 - i) * 0.26;
      if (banks) {
        const far = v + 1 / strips;
        const u1 = u + 1 / 7;
        b.quad(
          at(u, far, rise + 0.07),
          at(u1, far, rise + 0.07),
          at(u1, far, -0.36),
          at(u, far, -0.36),
          0x6a593b,
        );
        if (i === 0)
          b.quad(at(u, v, rise + 0.07), at(u1, v, rise + 0.07), at(u1, v, -0.36), at(u, v, -0.36), 0x725d42);
        if (j === 0 || j === 6) {
          const x = j === 0 ? 0 : 1;
          b.quad(
            at(x, v, rise + 0.07),
            at(x, far, rise + 0.07),
            at(x, far, -0.36),
            at(x, v, -0.36),
            0x6a623c,
          );
        }
        ribbon(u, v, 1 / 7, 1 / strips, rise, 0x62725c);
        ribbon(u, v, 1 / 7, 0.028, rise + 0.23, 0x99894d);
        if (j === 0 || j === 6) ribbon(j === 0 ? 0 : 0.978, v, 0.022, 1 / strips, rise + 0.25, 0x696b3f);
        // Dark gaps between the planted strips survive the golden harvest wash.
        for (let k = 1; k <= 3; k++)
          ribbon(u, v + 0.019 + (k * (1 / strips - 0.04)) / 4, 1 / 7, 0.009, rise + 0.21, 0x4f6335);
      } else {
        const colour = [0x92a354, 0x728a47, 0x9ca455, 0x849d52, 0xa7a45e][i];
        ribbon(u + 0.003, v + 0.024, 1 / 7, 1 / strips - 0.049, rise + 0.11, colour);
        for (let k = 1; k <= 3; k++)
          ribbon(u + 0.004, v + 0.023 + (k * (1 / strips - 0.043)) / 4, 0.136, 0.011, rise + 0.16, 0xc0be69);
      }
    }
  return b.finish();
}

function yard() {
  const b = new Brush();
  // Low coping and a slatted rail leading from a doorway to the lane.
  for (const s of [-1, 1]) {
    b.slab(s * 6, 0, 4, 0.28, 0.46, 7, 0x99805b);
    for (let i = 0; i < 3; i++) b.slab(s * 6, 0.41, 1 + i * 3.24, 0.21, 1.06, 0.23, 0x62422c);
    b.quad([s * 6, 0.9, 0.9], [s * 6, 1.15, 0.9], [s * 6, 1.15, 7.5], [s * 6, 0.9, 7.5], 0x815e40);
    b.slab(s * 6, 1.31, 4.2, 0.15, 0.21, 6.64, 0x815e40);
  }
  b.slab(3.9, 0.05, 5.4, 2.8, 0.29, 2.1, 0x756441);
  for (let i = 0; i < 3; i++) b.slab(3 + i * 0.91, 0.34, 5.4, 0.7, 0.33, 1.9, i % 2 ? 0x687135 : 0x899043);
  b.slab(-4, 0.05, 4.7, 1.18, 1, 0.95, 0x895b3e);
  b.slab(-4, 1.05, 4.7, 1.32, 0.19, 1.11, 0x4d3827);
  for (let i = 0; i < 4; i++) b.slab(0, 0.01, 3.8 + i * 1.1, 2.23, 0.13, 0.98, 0xbda577);
  return b.finish();
}
// Sagging cloth on bamboo poles, split shop curtains and a narrow
// counter. The repeated fronts are one instanced pass per fabric dye.
function shop(cloth: number, edge: number) {
  const b = new Brush();
  const post = 0x5c3326;
  for (const side of [-1, 1]) {
    b.slab(side * 4.4, 0, 7, 0.2, 3.75, 0.2, post);
    b.slab(side * 4.4, 3.35, 5.25, 0.18, 0.2, 3.8, post);
    const light = b.data.length;
    b.slab(side * 4.1, 2.1, 7, 0.66, 0.96, 0.66, 0xbb4223);
    b.mark(light, 0);
    b.slab(side * 4.1, 2.93, 7, 0.79, 0.17, 0.79, 0x542522);
    b.slab(side * 4.1, 1.94, 7, 0.59, 0.19, 0.59, 0x7f3823);
  }
  for (let i = 0; i < 7; i++) {
    const x = -4.9 + i * 1.4;
    const c = i === 0 || i === 6 ? edge : cloth;
    const a: Vec = [x, 4.27, 3.6],
      u: Vec = [x + 1.4, 4.27, 3.6];
    const d: Vec = [x, 3.56, 5.6],
      v: Vec = [x + 1.4, 3.56, 5.6];
    const e: Vec = [x, 3.41, 7.53],
      w: Vec = [x + 1.4, 3.41, 7.53];
    b.quad(a, u, v, d, c, i % 2 ? 1 : 0.91);
    b.quad(d, v, w, e, c, 1.16);
    const hem = b.data.length;
    const y = i === 3 ? 3 : 2.52;
    b.quad(e, w, [x + 1.35, y, 7.53], [x + 0.09, y, 7.53], cloth, 0.94);
    b.quad([x, y + 0.16, 7.56], [x + 1.28, y + 0.16, 7.56], [x + 1.28, y, 7.56], [x, y, 7.56], edge);
    b.mark(hem, 2, 3.3);
  }
  b.slab(-1.3, 0, 6.35, 5.2, 1.04, 1.23, 0x643925);
  b.slab(-1.3, 1.04, 6.35, 5.6, 0.18, 1.55, 0xb68756);
  for (let i = 0; i < 4; i++)
    b.slab(-3.2 + i * 1.31, 1.25, 6.35, 1.16, 0.52, 1.2, [0xcc8441, 0x91773b, 0xdbc38b, 0x7b934c][i]);
  return b.finish();
}

function well() {
  const b = new Brush();
  b.slab(0, 0, 0, 4, 0.34, 4, 0x897a60);
  b.slab(0, 0.35, 0, 2.35, 0.35, 2.35, 0x26474a);
  for (const s of [-1, 1]) {
    b.slab(s * 1.4, 0.34, 0, 0.53, 1.03, 3.22, 0xa2967e);
    b.slab(0, 0.34, s * 1.35, 2.28, 1.03, 0.54, 0xc0ad8e);
    b.slab(s * 1.47, 0.31, 0, 0.35, 4.12, 0.41, 0x5b3526);
  }
  b.slab(0, 3.56, 0, 4.5, 0.39, 0.39, 0x754133);
  b.slab(0.1, 2.95, 0, 0.88, 1.02, 1.02, 0xc39c5d);
  b.slab(0.11, 0.7, 0, 0.15, 2.66, 0.15, 0x50321d);
  return b.finish();
}

// A short repeatable bay of a timber trestle, including a dark sill,
// pale stone piers and a pair of low balustrades. Aligned along local X.
function span() {
  const b = new Brush();
  b.slab(0, -0.54, 0, 4.24, 0.54, 4.4, 0x563c31);
  for (let i = 0; i < 5; i++) b.slab(i * 0.8 - 1.6, 0, 0, 0.76, 0.14, 4.5, i % 2 ? 0xa4764b : 0xb98d62);
  for (const s of [-1, 1]) {
    b.slab(0, -2.62, s * 1.65, 0.91, 2.52, 0.98, 0x807767);
    b.slab(-1.9, 0.13, s * 2, 0.39, 1.63, 0.37, 0x762c20);
    b.slab(-1.9, 1.76, s * 2, 0.53, 0.26, 0.56, 0xc0ad8e);
    b.slab(0, 1.36, s * 2, 4.32, 0.22, 0.28, 0xae4a32);
    b.slab(0, 0.57, s * 2, 4.32, 0.14, 0.17, 0x88341e);
  }
  return b.finish();
}

// Horizontal lantern strings hung from a pair of posts beside the gate.
function lanterns() {
  const b = new Brush();
  for (const s of [-1, 1]) {
    b.slab(s * 4.85, 0, 0, 0.23, 5.9, 0.23, 0x60271c);
    b.slab(s * 4.85, 0, 0, 0.84, 1.17, 0.84, 0x897f6c);
    b.slab(s * 4.85, 5.92, 0, 0.45, 0.51, 0.45, 0xd18c42);
  }
  const at = (x: number): Vec => [x, 4.74 + x * x * 0.046, 0];
  for (let i = -3; i <= 3; i++) {
    const x = i * 1.38;
    const a = at(x - 0.7),
      c = at(x + 0.7);
    b.quad(a, c, [c[0], c[1] + 0.09, 0.08], [a[0], a[1] + 0.09, 0.08], 0x4a2d21);
    const y = at(x)[1] - 0.17;
    const support = b.data.length;
    b.slab(x, y - 0.07, 0, 0.57, 0.21, 0.53, 0x622b19);
    const start = b.data.length;
    b.slab(x, y - 0.93, 0, 0.83, 0.88, 0.79, i % 2 ? 0xdf4e28 : 0xd43a1d);
    for (let j = start + 3; j < b.data.length; j += 6) b.data[j] *= -1;
    b.slab(x, y - 1.02, 0, 0.59, 0.16, 0.56, 0xe89c43);
    b.slab(x, y - 1.36, 0, 0.14, 0.39, 0.13, 0xa2331d);
    b.mark(support, 1);
  }
  return b.finish();
}

// Rushes and weathered rocks make a broken, narrow edge along the
// shallows. Small clusters use the same material as the field banks.
function rushes() {
  const b = new Brush(),
    rng = createRng('bank');
  for (let i = 0; i < 8; i++) {
    const x = rng.range(-2.2, 2.2),
      z = rng.range(-1.28, 1.28);
    const tips = b.data.length;
    for (let j = -1; j < 2; j++) {
      b.triangle(
        [x - 0.31, -0.1, z - 0.18],
        [x + 0.28, 0, z + 0.19],
        [x + j * 0.71, rng.range(0.5, 1.85), z - 0.29],
        rng.pick([0x486537, 0x697945, 0xab9e51]),
      );
    }
    b.mark(tips, 1);
    if (i % 2 === 0) {
      const rock: Vec = [x + 0.45, rng.range(0.32, 0.85), z + 0.23];
      const at = (k: number): Vec => [
        x + Math.cos((k * Math.PI) / 2) * 1.24,
        -0.08,
        z + Math.sin((k * Math.PI) / 2) * 0.85,
      ];
      for (let j = 0; j < 4; j++) b.triangle(at(j), rock, at(j + 1), 0x897f62, 0.66 + j * 0.17);
    }
  }
  return b.finish();
}

// White firewalls step above a grey-tile gable. The cap projects
// beyond each return so the profile reads even across a narrow lane.
function firewalls() {
  const b = new Brush();
  for (const s of [-1, 1]) {
    const x = s * 6.13;
    for (let i = -2; i <= 2; i++) {
      const y = 9.42 - Math.abs(i) * 1.17,
        z = i * 1.65;
      b.slab(x, 5.25, z, 0.39, y - 5.25, 1.66, 0xe8dfc7);
      b.slab(x, y, z, 0.71, 0.24, 1.91, 0x35444a);
      b.slab(x, y + 0.24, z, 0.34, 0.15, 1.76, 0x556163);
    }
    b.slab(x, 0, 0, 0.37, 5.41, 6.51, 0xe5dbc3);
    b.slab(x, 0, 0, 0.49, 0.82, 6.64, 0x767266);
    b.slab(x + s * 0.2, 2.1, 0, 0.11, 1.51, 2.21, 0x47372d);
    for (let i = -1; i <= 1; i++) b.slab(x + s * 0.31, 2.1, i * 0.61, 0.1, 1.53, 0.1, 0xa07a54);
  }
  return b.finish();
}

function workyard() {
  const b = new Brush();
  b.slab(0, -0.17, -6.47, 11.38, 0.26, 6.15, 0x9b865e);
  for (const s of [-1, 1]) {
    b.slab(s * 5.53, 0.08, -6.47, 0.36, 1.74, 6.32, 0xcbbb95);
    b.slab(s * 5.53, 1.82, -6.47, 0.63, 0.24, 6.45, 0x414746);
    b.slab(s * 3.47, 0.08, -9.41, 4.14, 1.74, 0.35, 0xd1bc96);
    b.slab(s * 3.47, 1.82, -9.41, 4.45, 0.24, 0.68, 0x435050);
  }
  // Firewood under a lean-to and drying racks on the sunny side.
  for (const x of [-4.8, -1.34]) b.slab(x, 0.09, -6.81, 0.27, 2.73, 0.26, 0x684333);
  b.quad([-5.27, 3.8, -3.35], [-0.91, 3.8, -3.35], [-0.91, 2.71, -7.2], [-5.27, 2.71, -7.2], 0x76513b);
  for (let i = 0; i < 4; i++) b.slab(-3.1, 0.09 + i * 0.39, -5.24, 2.5 + 0.34 * (i % 2), 0.34, 2, 0xa47746);
  for (let i = 0; i < 2; i++) {
    b.slab(3.21, 0.09, -5.56 - i * 1.96, 2.72, 0.47, 1.7, 0x745233);
    b.slab(3.21, 0.56, -5.56 - i * 1.96, 2.42, 0.09, 1.48, i ? 0xd4a23d : 0x9e5633);
  }
  return b.finish();
}
// Origin sits at the mouth, shared exactly by the vapour emitter.
function chimney() {
  const b = new Brush();
  b.slab(0, -4.7, 0, 1.14, 4.31, 1.09, 0x92725a);
  b.slab(0, -1.62, 0, 1.19, 0.18, 1.13, 0x624b40);
  b.slab(0, -0.7, 0, 1.38, 0.29, 1.27, 0x554c44);
  b.slab(0, -0.43, 0, 1.22, 0.39, 1.16, 0xb09272);
  b.slab(0, -0.024, 0, 0.83, 0, 0.73, 0x2a2922);
  return b.finish();
}

const shade = new Brush();
shade.slab(0.26, 0, -0.17, 1.4, 0, 1.4, 0x0d211d);
export const models = {
  shade: shade.finish(),
  chimney: chimney(),
  firewall: firewalls(),
  workyard: workyard(),
  rushes: rushes(),
  span: span(),
  lanterns: lanterns(),
  pineMid: tree(34, false, true),
  orchardMid: tree(89, true, true),
  pineFar: distantTree(false),
  orchardFar: distantTree(true),
  pine: tree(34, false),
  orchard: tree(89, true),
  field: field(113, false),
  fieldEdge: field(113, true),
  terrace: field(72, false),
  terraceEdge: field(72, true),
  court: enclosure(),
  yard: yard(),
  well: well(),
  awning: shop(0x9f3923, 0xeab866),
  indigo: shop(0x28485e, 0xd3c28a),
};
