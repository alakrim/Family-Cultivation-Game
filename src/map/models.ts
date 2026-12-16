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

// Irregular swept crowns. Their vertices carry the highlight on top and
// the denser pools of ink below, leaving the trunk fixed in the wind.
function tree(seed: number, deciduous: boolean) {
  const rng = createRng(seed),
    b = new Brush();
  const trunk = 0x594332;
  b.slab(0, -0.18, 0, 0.065, 0.97, 0.065, trunk);
  function tuft(x: number, y: number, z: number, r: number, h: number, colour: number) {
    const lower: Vec[] = [],
      upper: Vec[] = [];
    for (let i = 0; i < 7; i++) {
      const a = (i * Math.PI * 2) / 7,
        radius = r * rng.range(0.7, 1.21);
      const dx = Math.cos(a) * radius,
        dz = Math.sin(a) * radius;
      lower.push([x + dx, y + h * rng.range(-0.16, 0.11), z + dz]);
      upper.push([x + dx * 0.61, y + h * rng.range(0.4, 0.8), z + dz * 0.61]);
    }
    for (let i = 0; i < 7; i++) {
      const j = (i + 1) % 7;
      b.triangle([x, y - h * 0.33, z], lower[i], lower[j], colour, 0.51);
      b.quad(lower[i], upper[i], upper[j], lower[j], colour, rng.range(0.62, 0.95));
      b.triangle(upper[i], upper[j], [x + 0.12 * r, y + h, z], colour, rng.range(0.98, 1.32));
    }
  }
  if (deciduous) {
    for (let i = 0; i < 5; i++) {
      const x = Math.cos(i * 2.39) * 0.19,
        z = Math.sin(i * 2.39) * 0.19;
      tuft(x, 0.46 + i * 0.085, z, 0.25, 0.25, i < 2 ? 0x597944 : 0x92a751);
    }
  } else {
    for (let i = 0; i < 4; i++)
      tuft(0.037 * Math.sin(i * 3), 0.25 + i * 0.18, 0, 0.33 - i * 0.063, 0.34, i < 2 ? 0x235342 : 0x39725a);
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
    const ring = (i: number): Vec => [Math.cos((i * Math.PI) / 4) * r, y, Math.sin((i * Math.PI) / 4) * r];
    for (let i = 0; i < 8; i++) b.triangle(ring(i), ring(i + 1), [0, y + 0.53, 0], tint, 0.62 + 0.08 * i);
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
    h + 0.15 * v,
    -7 + 14 * v + bend * (1 - v * 0.6) * Math.sin(u * 3.1) + Math.sin(5 * u + v) * 0.63,
  ];
  function ribbon(u: number, v: number, w: number, d: number, h: number, c: number) {
    b.quad(at(u, v, h), at(u + w, v, h), at(u + w, v + d, h), at(u, v + d, h), c, rng.range(0.86, 1.08));
  }
  for (let i = 0; i < strips; i++)
    for (let j = 0; j < 7; j++) {
      const u = j / 7,
        v = i / strips;
      if (banks) {
        ribbon(u, v, 1 / 7, 1 / strips, 0, 0x787545);
        ribbon(u, v, 1 / 7, 0.019, 0.19, 0xa99c61);
        if (j === 0 || j === 6) ribbon(j === 0 ? 0 : 0.978, v, 0.022, 1 / strips, 0.15, 0x696b3f);
      } else {
        const colour = [0x92a354, 0x728a47, 0x9ca455, 0x849d52, 0xa7a45e][i];
        ribbon(u + 0.003, v + 0.024, 0.137, 1 / strips - 0.041, 0.11, colour);
        for (let k = 1; k <= 3; k++)
          ribbon(u + 0.004, v + 0.023 + (k * (1 / strips - 0.043)) / 4, 0.136, 0.011, 0.16, 0xc0be69);
      }
    }
  return b.finish();
}

function yard() {
  const b = new Brush();
  // Low coping and a slatted rail leading from a doorway to the lane.
  for (const s of [-1, 1]) {
    b.slab(s * 6, 0, 4, 0.28, 0.46, 7, 0x99805b);
    for (let i = 0; i < 5; i++) b.slab(s * 6, 0.41, 1 + i * 1.62, 0.21, 1.06, 0.23, 0x62422c);
    b.slab(s * 6, 0.9, 4.2, 0.15, 0.25, 6.64, 0x815e40);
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
    b.slab(side * 4.1, 2.1, 7, 0.66, 0.96, 0.66, 0xbb4223);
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
    const y = i === 3 ? 3 : 2.52;
    b.quad(e, w, [x + 1.35, y, 7.53], [x + 0.09, y, 7.53], cloth, 0.94);
    b.quad([x, y + 0.16, 7.56], [x + 1.28, y + 0.16, 7.56], [x + 1.28, y, 7.56], [x, y, 7.56], edge);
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

export const models = {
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
