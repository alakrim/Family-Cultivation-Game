import type { Geography, MapLayer, MapProjection, Mover } from '../contracts/map.ts';
import { traceCorridors } from '../../vendor/atlas/src/core/corridors.js';
import { cursor } from '../sim/util.ts';
import { biomeAt, generator, watershed } from './geography.ts';

export interface Point {
  x: number;
  y: number;
}
const clamp = (n: number) => Math.max(0, Math.min(1, n));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const biomes = [
  'deep_ocean',
  'shallow_water',
  'ice_sea',
  'beach',
  'marsh',
  'grassland',
  'temperate_forest',
  'taiga',
  'tundra',
  'desert',
  'jungle',
  'highland',
  'alpine_rock',
  'snow_peak',
  'volcanic_ash',
];

// JSON saves may carry a typed array as numeric keys without a length.
// Never repair or replace the engine's object in place.
export function rasterOf(g: Geography) {
  return Int16Array.from({ length: g.width * g.height }, (_, i) => {
    if (g.raster) {
      const id = g.raster[i];
      if (!Number.isInteger(id) || id < -1 || id >= g.counties.length) throw Error('Invalid county raster');
      return id;
    }
    const distance = (c: Point) => (c.x - (i % g.width)) ** 2 + (c.y - Math.floor(i / g.width)) ** 2;
    return g.counties.reduce((a, b) => (distance(a) <= distance(b) ? a : b)).id;
  });
}

function sampler(data: ArrayLike<number>, w: number, h: number) {
  return (u: number, v: number) => {
    const x = clamp(u) * w - 0.5,
      y = clamp(v) * h - 0.5;
    const i = Math.floor(x),
      j = Math.floor(y);
    const at = (a: number, b: number) =>
      data[Math.min(w - 1, Math.max(0, a)) + Math.min(h - 1, Math.max(0, b)) * w];
    return mix(mix(at(i, j), at(i + 1, j), x - i), mix(at(i, j + 1), at(i + 1, j + 1), x - i), y - j);
  };
}

// Two-pass chamfer distance gives gently rounded wave bands at the coast.
function distanceTo(mark: Uint8Array, w: number) {
  const d = Float32Array.from(mark, (v) => (v ? 0 : 1e6));
  for (const dir of [1, -1]) {
    for (let i = dir === 1 ? 0 : d.length - 1; i >= 0 && i < d.length; i += dir) {
      const x = i % w,
        j = i - dir * w;
      d[i] = Math.min(
        d[i],
        1 + (d[j] ?? 1e6),
        1 + (x !== (dir === 1 ? 0 : w - 1) ? d[i - dir] : 1e6),
        1.414 + (x > 0 ? (d[j - 1] ?? 1e6) : 1e6),
        1.414 + (x < w - 1 ? (d[j + 1] ?? 1e6) : 1e6),
      );
    }
  }
  return d;
}

type Basin = ReturnType<typeof watershed>;
function terrainFor(g: Geography, raster: Int16Array, basin?: Basin) {
  const scale = 6,
    w = g.width * scale,
    h = g.height * scale,
    n = w * h;
  const field = () => new Float32Array(n);
  const seaLevel = 0.36,
    elevation = field(),
    temperature = field(),
    moisture = field(),
    vegetation = field(),
    ao = field(),
    riverFlux = field(),
    coastDist = field();
  const ids = new Int16Array(n),
    landMask = new Uint8Array(n),
    biome = new Uint8Array(n);
  const z = sampler(
    basin?.altitude ?? Int16Array.from(raster, (id) => g.counties[id]?.elevation ?? 0),
    g.width,
    g.height,
  );
  const rain = sampler(
    basin?.moisture ?? Uint8Array.from(raster, (id) => g.counties[id]?.moisture ?? 0),
    g.width,
    g.height,
  );
  // These fields only affect the painting. Keep the actual county raster,
  // graph, drainage and travel costs identical across renderer upgrades.
  const rng = cursor(g.seed, 'land washes');
  const noise = () =>
    sampler(
      Float32Array.from({ length: 128 * 96 }, () => rng.next() / 2147483648 - 1),
      128,
      96,
    );
  const a = noise(),
    b = noise();
  const coverage = sampler(
    raster.map((id) => (id >= 0 ? 1 : 0)),
    g.width,
    g.height,
  );
  const terraces = new Float32Array(n);
  for (const c of g.counties) {
    const x0 = (c.x + 0.5) * scale,
      y0 = (c.y + 0.5) * scale;

    for (let y = Math.max(0, y0 - 14); y < Math.min(h, y0 + 14); y++)
      for (let x = Math.max(0, x0 - 14); x < Math.min(w, x0 + 14); x++) {
        const d = Math.hypot((x + 0.5 - x0) / w, (y + 0.5 - y0) / h) * 2;
        if (d > 0.054) continue;
        const t = clamp((d - 0.024) / 0.03);
        terraces[y * w + x] = 1 - t * t * (3 - 2 * t);
      }
  }
  for (let i = 0; i < n; i++) {
    const x = i % w,
      y = Math.floor(i / w),
      u = (x + 0.5) / w,
      v = (y + 0.5) / h;
    const u0 = u + a(u, v) * 0.0027,
      v0 = v + b(u, v) * 0.0035;
    const frac = (v: number) => v - Math.floor(v);
    const grain = a(frac(u * 3), frac(v * 3));
    const cell = Math.floor(y / scale) * g.width + Math.floor(x / scale);
    let id = raster[cell];
    if (coverage(u0, v0) + 0.07 * grain < 0.5) {
      ids[i] = -1;
      continue;
    }
    if (id < 0) {
      const other = [cell - 1, cell + 1, cell - g.width, cell + g.width].find((j) => raster[j] >= 0);
      if (other == null) {
        ids[i] = -1;
        continue;
      }
      id = raster[other];
    }
    ids[i] = id;
    const c = g.counties[id];
    landMask[i] = 1;
    const weight = terraces[i];
    const h0 = z(u0, v0);
    const mountain = clamp((h0 - 320) / 1450);
    const height = mix(
      h0 + grain * (50 + mountain * 260) + a(u, v) * mountain * 170,
      z((c.x + 0.5) / g.width, (c.y + 0.5) / g.height),
      weight,
    );
    elevation[i] = seaLevel + 0.018 + Math.min(0.61, Math.max(0, height / 6300));
    moisture[i] = clamp(rain(u, v) / 100 + b(u, v) * 0.075);
    temperature[i] = basin ? clamp(0.4 + v * 0.48 - height / 6000) : c.temperature / 100;
    vegetation[i] = basin ? clamp(moisture[i] + 0.13 - height / 5500 + grain * 0.14) : c.forest / 100;
    biome[i] = biomes.indexOf(basin ? biomeAt(height, moisture[i] * 100, temperature[i] * 100) : c.biome);
    ao[i] = clamp(1 - Math.max(0, (z(u - 0.006, v) + z(u, v - 0.008)) / 2 - height) / 1600);
  }
  const distToLand = distanceTo(landMask, w),
    distToSea = distanceTo(
      landMask.map((m) => 1 - m),
      w,
    );
  for (let i = 0; i < n; i++) {
    coastDist[i] = clamp(0.5 + (distToSea[i] - distToLand[i]) / 98);
    if (!landMask[i]) {
      elevation[i] = Math.max(0.04, seaLevel - distToLand[i] * 0.013);
      biome[i] = distToLand[i] < 18 ? 1 : 0;
      temperature[i] = 0.56;
      ao[i] = 1;
    } else if (distToSea[i] < 5) {
      elevation[i] = mix(seaLevel + 0.01, elevation[i], distToSea[i] / 5);
    }
  }
  // Follow each outlet with a quadratic bend between the neighbouring
  // midpoints. Branches share their endpoint where tributaries join.
  if (basin) {
    const nodes = Array.from(raster, (_, i) => ({
      x: ((i % g.width) + 0.5) * scale - 0.5 + rng.range(-120, 120) / 100,
      y: (Math.floor(i / g.width) + 0.5) * scale - 0.5 + rng.range(-130, 130) / 100,
    }));
    for (const i of basin.cells) {
      const j = basin.outlet[i],
        flow = basin.flow[i];
      if (flow < 14 || j < 0) continue;
      const p = nodes[i],
        q = nodes[j],
        r = nodes[basin.outlet[j]] ?? q;
      const radius = 0.58 + Math.min(1.34, Math.sqrt(flow) * 0.088);
      for (let k = 0; k <= 14; k++) {
        const s = k / 14,
          t = 1 - s;
        const bend = (a: number, b: number, c: number) =>
          (a + b) * 0.5 * t * t + 2 * b * s * t + (b + c) * 0.5 * s * s;
        const cx = bend(p.x, q.x, r.x),
          cy = bend(p.y, q.y, r.y);
        for (let y = Math.floor(cy) - 2; y <= cy + 2; y++)
          for (let x = Math.floor(cx) - 2; x <= cx + 2; x++) {
            const idx = y * w + x;
            if (!landMask[idx]) continue;
            riverFlux[idx] = Math.max(riverFlux[idx], clamp((radius - Math.hypot(x - cx, y - cy)) * 0.87));
          }
      }
    }
  }
  return {
    ids,
    terrain: {
      width: w,
      height: h,
      seaLevel,
      elevation,
      temperature,
      moisture,
      vegetation,
      ao,
      riverFlux,
      coastDist,
      landMask,
      biome,
      distToLand,
      sampleElevation: sampler(elevation, w, h),
    },
  };
}

function routesFor(g: Geography, raster: Int16Array, basin?: Basin) {
  const centres = g.counties.map((c) => c.y * g.width + c.x);
  const paths = centres.every((i, id) => raster[i] === id)
    ? traceCorridors({
        cost: undefined,
        width: g.width,
        height: g.height,
        raster,
        centres,
        links: g.edges.map((e) => ({ ...e, sea: e.kind === 'sea' })),
        altitude: basin?.altitude,
      })
    : [];
  return g.edges.map(({ a, b, days, kind }, i) => {
    const cells: ArrayLike<number> = paths[i]?.cells ?? [centres[a], centres[b]];
    const grid = Array.from(cells, (k) => ({
      x: ((k % g.width) + 0.5) / g.width,
      y: (Math.floor(k / g.width) + 0.5) / g.height,
    }));
    // Cut the corners of the least-cost grid path without moving its ends.
    const points = [grid[0]];
    for (let j = 1; j < grid.length; j++) {
      const start = grid[j - 1],
        end = grid[j];
      for (const t of [0.25, 0.75]) points.push({ x: mix(start.x, end.x, t), y: mix(start.y, end.y, t) });
    }
    points.push(grid[grid.length - 1]);
    return {
      a,
      b,
      days,
      points,
      kind: kind === 'land' || kind === 'river' ? 'road' : kind,
      tier: kind === 'pass' ? 2 : 1,
      discovered: true,
    };
  });
}
type Routes = ReturnType<typeof routesFor>;
export function buildLandscape(g: Geography) {
  const raster = rasterOf(g),
    basin = g.generator === generator ? watershed(g.seed) : undefined;
  const { ids, terrain } = terrainFor(g, raster, basin);
  const routes = routesFor(g, raster, basin);
  const n = ids.length;
  const geopolitics = {
    routes: [] as Routes,
    realms: [] as { id: number; index: number; rgb: number[] }[],
    realmMap: new Uint8Array(n),
    provinceMap: new Uint8Array(n),
    urbanCore: new Float32Array(n),
    provBorderNorm: new Float32Array(n).fill(1),
  };
  return {
    geo: g,
    raster,
    ids,
    routes,
    visibility: '',
    palette: '',
    world: { blueprint: { visitedOnly: false }, terrain, geopolitics, fogField: new Float32Array(n) },
  };
}
export type Landscape = ReturnType<typeof buildLandscape>;

function rgb(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}
function tint(layer: MapLayer, id: number) {
  const value = layer.values[id];
  if (value == null) return null;
  const i = layer.legend.findIndex((l) => l.value === value);
  const custom = layer.legend[i]?.colour;
  if (custom) return rgb(custom);
  if (layer.palette === 'categorical') {
    const palette = ['#d8b962', '#3c9674', '#498bbf', '#ca5036', '#aa7556', '#996899'];
    return i < 0 ? null : rgb(palette[i % palette.length]);
  }
  const lo = Number(layer.legend[0]?.value ?? 0),
    hi = Number(layer.legend.at(-1)?.value ?? 100);
  const t = clamp((Number(value) - lo) / (hi - lo || 1));
  const stops =
    layer.palette === 'diverging' ? ['#b3362e', '#bfb59a', '#32877a'] : ['#32877a', '#dfb557', '#bf382b'];
  const k = t < 0.5 ? 0 : 1,
    a = rgb(stops[k]),
    b = rgb(stops[k + 1]);
  return a.map((v, j) => Math.round(mix(v, b[j], 2 * t - k)));
}

// The GPU has 255 palette slots. County identity stays in the signed 16-bit
// raster for picking, even if a future province exceeds the shader's byte IDs.
export function applyProjection(l: Landscape, p: MapProjection, layerId: string | null) {
  const {
    geopolitics: g,
    fogField,
    terrain: { width: w },
  } = l.world;
  const layer = p.layers.find((a) => a.id === layerId);
  const colours = l.geo.counties.map(({ id }) => {
    if (!(p.knowledge[id] >= 2)) return null;
    if (layer) return tint(layer, id);
    const owner = p.factions.find((f) => f.id === p.owners[id]);
    return owner ? rgb(owner.colour) : null;
  });
  const visibility = p.knowledge.join(''),
    palette = JSON.stringify(colours);
  const changed = l.visibility !== visibility;
  if (!changed && l.palette === palette) return 'none';
  l.visibility = visibility;
  l.palette = palette;
  if (changed) {
    g.routes = l.routes.filter((e) => p.knowledge[e.a] >= 2 && p.knowledge[e.b] >= 2);
    for (let i = 0; i < l.ids.length; i++) {
      const id = l.ids[i],
        k = p.knowledge[id] ?? 0;
      fogField[i] = id < 0 ? 1 : [0, 0.3, 0.78, 1][k];
      g.provinceMap[i] = k >= 2 && id < 255 ? id + 1 : 0;
      const edge = (j: number) => l.ids[j] !== id && p.knowledge[l.ids[j]] >= 2;
      g.provBorderNorm[i] = k >= 2 && (edge(i - 1) || edge(i - w)) ? 0 : 1;
    }
  }
  // Feather the paper along the inside of the explored edge. Never
  // increase the brightness of a cell the family cannot see.
  if (changed) {
    const pass = fogField.slice();
    for (let i = 3; i < pass.length - 3; i++) {
      pass[i] =
        (fogField[i] * 4 +
          fogField[i - 1] +
          fogField[i + 1] +
          fogField[i - 2] +
          fogField[i + 2] +
          fogField[i - 3] +
          fogField[i + 3]) *
        0.1;
    }
    for (let i = 3 * w; i < pass.length - 3 * w; i++) {
      if (p.knowledge[l.ids[i]] === 3) continue;
      fogField[i] = Math.min(
        fogField[i],
        (pass[i] * 4 +
          pass[i - w] +
          pass[i + w] +
          pass[i - 2 * w] +
          pass[i + 2 * w] +
          pass[i - 3 * w] +
          pass[i + 3 * w]) *
          0.1,
      );
    }
  }
  g.realms = [];
  const slots = new Map<string, number>();
  const indices = colours.map((colour, id) => {
    if (!colour) return 0;
    const key = l.geo.counties.length <= 255 ? String(id) : colour.join();
    if (!slots.has(key) && slots.size < 255) {
      const index = slots.size + 1;
      slots.set(key, index);
      g.realms.push({ id, index, rgb: colour });
    }
    return slots.get(key) ?? 0;
  });
  let dirty = changed;
  for (let i = 0; i < l.ids.length; i++) {
    const index = indices[l.ids[i]] ?? 0;
    if (g.realmMap[i] !== index) dirty = true;
    g.realmMap[i] = index;
  }
  return dirty ? 'political' : 'palette';
}

export function centre(g: Geography, id: number) {
  const c = g.counties[id];
  return { x: (c.x + 0.5) / g.width, y: (c.y + 0.5) / g.height };
}

export function positionOf(l: Landscape, m: Mover): Point | null {
  const legs = [];
  let total = 0;
  for (let i = 1; i < m.path.length; i++) {
    const a = m.path[i - 1],
      b = m.path[i];
    const route = l.routes.find((r) => r.a === Math.min(a, b) && r.b === Math.max(a, b));
    if (!route) return null;
    legs.push({ route, reverse: a !== route.a });
    total += route.days;
  }
  let at = total * clamp(m.progress / 1000);
  for (const {
    route: { points, days },
    reverse,
  } of legs) {
    if (at > days) {
      at -= days;
      continue;
    }
    const t = (reverse ? 1 - at / days : at / days) * (points.length - 1);
    const a = points[Math.floor(t)],
      b = points[Math.ceil(t)];
    return { x: mix(a.x, b.x, t % 1), y: mix(a.y, b.y, t % 1) };
  }
  return null;
}
