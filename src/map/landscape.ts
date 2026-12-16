import type { Geography, MapLayer, MapProjection, Mover } from '../contracts/map.ts';
import { createRng } from '../../vendor/atlas/src/core/rng.js';
import { traceCorridors } from '../../vendor/atlas/src/core/corridors.js';
import { approach } from './streets.ts';
import { channels, followBanks } from './channels.ts';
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

function sampler(data: ArrayLike<number>, w: number, h: number, stride = 1, offset = 0) {
  return (u: number, v: number) => {
    const x = clamp(u) * w - 0.5,
      y = clamp(v) * h - 0.5;
    const i = Math.floor(x),
      j = Math.floor(y);
    const at = (a: number, b: number) =>
      data[(Math.min(w - 1, Math.max(0, a)) + Math.min(h - 1, Math.max(0, b)) * w) * stride + offset];
    return mix(mix(at(i, j), at(i + 1, j), x - i), mix(at(i, j + 1), at(i + 1, j + 1), x - i), y - j);
  };
}

// Two linear passes give distance to the nearest marked cell.
function distanceTo(mark: Uint8Array, w: number) {
  const d = Float32Array.from(mark, (v) => (v ? 0 : 1e6));
  for (let i = 0; i < d.length; i++)
    d[i] = Math.min(d[i], 1 + (i % w ? d[i - 1] : 1e6), 1 + (d[i - w] ?? 1e6));
  for (let i = d.length - 1; i >= 0; i--)
    d[i] = Math.min(d[i], 1 + ((i + 1) % w ? d[i + 1] : 1e6), 1 + (d[i + w] ?? 1e6));
  return d;
}

type Basin = ReturnType<typeof watershed>;
function terrainFor(g: Geography, raster: Int16Array, basin?: Basin) {
  const scale = 4,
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
  for (let i = 0; i < n; i++) {
    const x = i % w,
      y = Math.floor(i / w),
      u = (x + 0.5) / w,
      v = (y + 0.5) / h;
    const cell = Math.floor(y / scale) * g.width + Math.floor(x / scale);
    const id = (ids[i] = raster[cell]),
      c = g.counties[id];
    if (!c) continue;
    landMask[i] = 1;
    const height = z(u, v);
    elevation[i] = seaLevel + 0.018 + Math.min(0.61, height / 6600);
    moisture[i] = rain(u, v) / 100;
    temperature[i] = basin ? clamp(0.4 + v * 0.48 - height / 6000) : c.temperature / 100;
    vegetation[i] = basin ? clamp(moisture[i] + 0.1 - height / 5500) : c.forest / 100;
    biome[i] = biomes.indexOf(basin ? biomeAt(height, moisture[i] * 100, temperature[i] * 100) : c.biome);
    ao[i] = clamp(1 - Math.max(0, (z(u - 0.006, v) + z(u, v - 0.008)) / 2 - height) / 1600);
  }
  const distToLand = distanceTo(landMask, w),
    distToSea = distanceTo(
      landMask.map((m) => 1 - m),
      w,
    );
  for (let i = 0; i < n; i++) {
    coastDist[i] = clamp(0.5 + (distToSea[i] - distToLand[i]) / 65);
    if (!landMask[i]) {
      elevation[i] = Math.max(0.04, seaLevel - distToLand[i] * 0.024);
      biome[i] = distToLand[i] < 12 ? 1 : 0;
      temperature[i] = 0.56;
      ao[i] = 1;
    }
  }
  // Combine the broad elevation field with broken, narrowing ridges.
  // This is a presentation surface. Travel costs use the saved elevations.
  const rng = createRng(g.seed ^ 0x531ac);
  for (let i = 0; i < n; i++) {
    if (!landMask[i]) continue;
    const x = i % w,
      y = Math.floor(i / w);
    const grain = Math.sin(0.43 * x + 0.32 * y + Math.sin(0.65 * y)) * Math.sin(0.29 * x - 0.58 * y);
    const relief = (elevation[i] - seaLevel) / (1 - seaLevel);
    const ridge = clamp((relief - 0.16) * 1.8);
    const coast = clamp((distToSea[i] - 0.4) / 3.2);
    elevation[i] =
      seaLevel +
      coast *
        (1 - seaLevel) *
        clamp(0.06 + relief * 0.91 + ridge * (grain * 0.11 + rng.range(-0.055, 0.055)));
  }
  // Ease the square corners of the simulation grid into eroded headlands.
  // Leave the saved county mask, click targets and travel graph intact.
  const signed = Float32Array.from(distToSea, (d, i) => d - distToLand[i]);
  for (let i = 0; i < n; i++) {
    if (Math.abs(signed[i]) > 6) continue;
    const x = i % w,
      y = Math.floor(i / w);
    let sum = 0,
      mass = 0;
    for (let v = Math.max(0, y - 3); v <= Math.min(h - 1, y + 3); v++)
      for (let u = Math.max(0, x - 3); u <= Math.min(w - 1, x + 3); u++) {
        const weight = (4 - Math.abs(x - u)) * (4 - Math.abs(y - v));
        sum += signed[u + w * v] * weight;
        mass += weight;
      }
    const d = sum / mass + 0.32 * Math.sin(x * 0.83 + y * 0.51) + 0.18 * Math.cos(y * 1.17 - x * 0.8);
    coastDist[i] = clamp(0.5 + d / 65);
    const blend = clamp(1.25 - Math.abs(d) * 0.33);
    elevation[i] = mix(elevation[i], seaLevel + d * 0.026, blend);
  }
  const flow = basin ? channels(g, basin) : null;
  let sampleRiver = sampler(riverFlux, w, h);
  if (flow) {
    const coverage = sampler(flow.bytes, flow.width, flow.height, 4, 3);
    sampleRiver = (x, y) => coverage(x, y) / 255;
    // Keep a coarser alluvial stain under the channel and banks.
    for (let y = 0; y < flow.height; y++)
      for (let x = 0; x < flow.width; x++) {
        const a = flow.bytes[(x + y * flow.width) * 4 + 3];
        if (!a) continue;
        const i = (x >> 2) + (y >> 2) * w;
        riverFlux[i] = Math.max(riverFlux[i], a / 255);
      }
  }
  // Grade a small shelf for each settlement, feathered into surrounding
  // slopes. Quantizing the flat part also matches the RGBA8 fallback.
  const sample = sampler(elevation, w, h);
  for (const county of g.counties) {
    const { x, y } = centre(g, county.id);
    const shelf = Math.round(Math.max(seaLevel + 0.061, sample(x, y)) * 255) / 255;
    const rx = Math.ceil(0.027 * w),
      ry = Math.ceil(0.027 * h);
    for (let v = Math.max(0, Math.floor(y * h) - ry); v <= Math.min(h - 1, Math.floor(y * h) + ry); v++)
      for (let u = Math.max(0, Math.floor(x * w) - rx); u <= Math.min(w - 1, Math.floor(x * w) + rx); u++) {
        const i = v * w + u;
        if (ids[i] !== county.id) continue;
        const r = 2 * Math.hypot((u + 0.5) / w - x, (v + 0.5) / h - y);
        const t = clamp((0.054 - r) / 0.031);
        elevation[i] = mix(elevation[i], shelf, t * t * (3 - 2 * t));
        riverFlux[i] *= clamp((r - 0.007) / 0.006);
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
      sampleRiver,
      flow,
    },
  };
}

function routesFor(
  g: Geography,
  raster: Int16Array,
  terrain: ReturnType<typeof terrainFor>['terrain'],
  basin?: Basin,
) {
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
    // A repeatable bend at each interior waypoint. The very same
    // polyline drives travellers. Endpoints remain exact for save replay.
    for (let k = 1; k + 1 < grid.length; k++) {
      const p = grid[k];
      const rng = createRng(g.seed ^ Math.imul(cells[k] + 1, 0x45d9f3b));
      p.x += rng.range(-0.21, 0.21) / g.width;
      p.y += rng.range(-0.21, 0.21) / g.height;
    }
    const points = [grid[0]];
    // Each half-edge shares the same bend regardless of travel direction.
    for (let j = 0; j < grid.length; j++) {
      const a = grid[j - 1] ?? grid[j],
        b = grid[j],
        c = grid[j + 1] ?? b;
      for (let k = 1; k <= 6; k++) {
        const t = k / 6,
          p = (1 - t) ** 2 * 0.5,
          q = t * t * 0.5;
        points.push({ x: p * a.x + (1 - p - q) * b.x + q * c.x, y: p * a.y + (1 - p - q) * b.y + q * c.y });
      }
    }
    points[points.length - 1] = grid[grid.length - 1];
    let aligned =
      kind === 'sea' || !basin ? points : followBanks(points, terrain.sampleRiver, terrain.sampleElevation);
    if (kind !== 'sea') {
      aligned = approach(aligned, g.seed, a);
      aligned = approach(aligned.reverse(), g.seed, b).reverse();
    }
    // Drawing samples are dense around the gate. Index the route by
    // distance once so adding a corner cannot change travel speed.
    const distances = new Float64Array(aligned.length);
    for (let i = 1; i < aligned.length; i++) {
      const p = aligned[i - 1],
        q = aligned[i];
      distances[i] = distances[i - 1] + Math.hypot(q.x - p.x, q.y - p.y);
    }
    return {
      a,
      b,
      days,
      distances,
      points: aligned,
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
  const routes = routesFor(g, raster, terrain, basin);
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
    route: { points, days, distances },
    reverse,
  } of legs) {
    if (at > days) {
      at -= days;
      continue;
    }
    const ratio = reverse ? 1 - at / days : at / days;
    const end = points.length - 1;
    if (ratio <= 0) return { ...points[0] };
    if (ratio >= 1) return { ...points[end] };
    const target = ratio * distances[end];
    let lo = 0,
      hi = end;
    while (hi > lo + 1) {
      const mid = (lo + hi) >> 1;
      if (distances[mid] < target) lo = mid;
      else hi = mid;
    }
    const a = points[lo],
      b = points[hi];
    const t = (target - distances[lo]) / (distances[hi] - distances[lo] || 1);
    return { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t) };
  }
  return null;
}
