import {
  GEOGRAPHY_VERSION,
  type BiomeId,
  type County,
  type Edge,
  type Geography,
  type Landmark,
  type Region,
} from '../contracts/map.ts';
import { placeName, regionName } from '../sim/names.ts';
import { rand } from '../sim/util.ts';
import { traceCorridors } from '../../vendor/atlas/src/core/corridors.js';

export const generator = 'atlas@a6c5ae5/high-rivers-1';
const width = 80,
  height = 60,
  size = width * height;
const x = (i: number) => i % width,
  y = (i: number) => Math.floor(i / width);
const near = [-width, 1, width, -1];
const pct = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

// Integer lattice noise. Only the presentation layer uses transcendental functions.
function field(seed: number, period: number) {
  const values = Array.from({ length: size }, (_, i) => rand(seed, 'ATLAS/stone', period, i) % 1001);
  return (i: number) => {
    const row = Math.floor(y(i) / period),
      col = Math.floor(x(i) / period);
    const dx = x(i) % period,
      dy = y(i) % period;
    const at = (j: number) => (period - dx) * values[j] + dx * values[j + 1];
    const a = row * width + col;
    return Math.floor(((period - dy) * at(a) + dy * at(a + width)) / (period * period));
  };
}

// A connected watershed with a sea margin. Keep the land-cell budget of
// the engine's 72 × 54 reference province so its density tuning still applies.
export function watershed(seed: number) {
  const large = field(seed, 13),
    small = field(seed, 5),
    rain = field(seed, 8);
  const heightAt = Int16Array.from({ length: size }, (_, i) => {
    const dx = x(i) - 40,
      dy = y(i) - 30;
    return 3 * large(i) + small(i) - 2 * dx * dx - 4 * dy * dy;
  });
  const start = heightAt.indexOf(Math.max(...heightAt));
  const pending = [start],
    queued = new Set(pending),
    land = new Uint8Array(size);
  const cells: number[] = [];
  while (cells.length < 3032) {
    let pick = 0;
    for (let j = 1; j < pending.length; j++) if (heightAt[pending[j]] > heightAt[pending[pick]]) pick = j;
    const i = pending[pick];
    pending[pick] = pending[pending.length - 1];
    pending.pop();
    land[i] = 1;
    cells.push(i);
    for (const d of near) {
      const j = i + d;
      if (x(j) > 0 && x(j) < width - 1 && y(j) > 0 && y(j) < height - 1 && !queued.has(j)) {
        queued.add(j);
        pending.push(j);
      }
    }
  }
  const altitude = new Int16Array(size),
    moisture = new Uint8Array(size);
  for (const i of cells) {
    const ridge = 1000 - Math.abs(2 * large(i) - 1000);
    const h = Math.max(0, ridge + small(i) * 0.45 - 690);
    altitude[i] = Math.round(75 + (h * h) / 123 + rain(i) / 6);
    moisture[i] = pct(20 + rain(i) * 0.076);
  }
  // Drain depressions to their lowest open outlet, then accumulate runoff
  // upstream to downstream in reverse flood order.
  const flow = new Uint16Array(size),
    outlet = new Int32Array(size).fill(-1);
  const coast = cells.filter((i) => near.some((d) => !land[i + d]));
  const reached = new Set(coast),
    order: number[] = [];
  while (coast.length) {
    let pick = 0;
    for (let k = 1; k < coast.length; k++) if (altitude[coast[k]] < altitude[coast[pick]]) pick = k;
    const i = coast.splice(pick, 1)[0];
    order.push(i);
    for (const d of near) {
      const j = i + d;
      if (land[j] && !reached.has(j)) {
        reached.add(j);
        coast.push(j);
        outlet[j] = i;
        altitude[j] = Math.max(altitude[j], altitude[i] + 1);
      }
    }
  }
  for (const i of order.reverse()) {
    flow[i]++;
    if (outlet[i] >= 0) flow[outlet[i]] += flow[i];
  }
  return { cells, land, altitude, moisture, flow, outlet };
}
type Basin = ReturnType<typeof watershed>;
function partition(seed: number, count: number, basin: Basin) {
  const { cells, land, altitude: z, flow } = basin;
  const raster = new Int16Array(size).fill(-1);
  const dist = new Int32Array(size).fill(1 << 28);
  const roots: number[] = [];
  // Spread centres over the valleys. Recompute the nearest distance only
  // against the newly chosen point, with a stable cell order for ties.
  for (let id = 0; id < count; id++) {
    let best = -1,
      root = 0;
    for (const i of cells) {
      const prev = roots.at(-1);
      if (prev !== undefined) dist[i] = Math.min(dist[i], (x(i) - x(prev)) ** 2 + (y(i) - y(prev)) ** 2);
      const score = dist[i] * (1200 - Math.min(900, z[i]) + (rand(seed, 'ATLAS/centre', i) % 170));
      if (score > best) {
        best = score;
        root = i;
      }
    }
    roots.push(root);
  }
  // Multi-source shortest paths. Crossing a ridge or river costs more,
  // so county borders tend to follow them. Each county stays contiguous.
  dist.fill(1 << 28);
  const queue: number[][] = [];
  for (const [id, i] of roots.entries()) {
    raster[i] = id;
    dist[i] = 0;
    (queue[0] ??= []).push(i);
  }
  for (let cost = 0; cost < queue.length; cost++)
    for (const i of queue[cost] ?? []) {
      if (dist[i] !== cost) continue;
      for (const d of near) {
        const j = i + d;
        if (!land[j]) continue;
        const next = cost + 10 + Math.floor(Math.abs(z[i] - z[j]) / 85) + (flow[j] >= 24 ? 14 : 0);
        if (next >= dist[j]) continue;
        dist[j] = next;
        raster[j] = raster[i];
        (queue[next] ??= []).push(j);
      }
    }
  const groups = roots.map(() => [] as number[]);
  for (const i of cells) groups[raster[i]].push(i);
  return { groups, roots, raster };
}

// Merge adjacent small groups, then move boundary counties toward balance
// only when their original circuit remains connected.
function circuits(seed: number, counties: County[], edges: Edge[], n: number): Region[] {
  const groups = counties.map((c) => [c.id]);
  const adj = groups.map(() => [] as number[]);
  const group = (i: number) => groups[counties[i].region];
  for (const { a, b } of edges) {
    adj[a].push(b);
    adj[b].push(a);
  }
  for (let remaining = counties.length; remaining > n; remaining--) {
    let score = Infinity,
      from = -1,
      to = -1;
    for (const { a, b, border } of edges) {
      if (group(a) === group(b)) continue;
      const s = (group(a).length + group(b).length) * 100 - border;
      if (s < score) {
        score = s;
        from = a;
        to = b;
      }
    }
    const source = group(from);
    for (const i of source) {
      counties[i].region = counties[to].region;
      group(to).push(i);
    }
    source.length = 0;
  }
  while (true) {
    let gap = 1,
      from = -1,
      to = -1;
    for (const { a, b } of edges) {
      const d = group(a).length - group(b).length;
      if (Math.abs(d) <= gap) continue;
      const i = d > 0 ? a : b;
      const src = group(i);
      const seen = new Set([src[0] === i ? src[1] : src[0]]);
      for (const j of seen) for (const k of adj[j]) if (k !== i && group(k) === src) seen.add(k);
      if (seen.size === src.length - 1) {
        gap = Math.abs(d);
        from = i;
        to = i === a ? b : a;
      }
    }
    if (from < 0) break;
    const src = group(from);
    src.splice(src.indexOf(from), 1);
    counties[from].region = counties[to].region;
    group(to).push(from);
  }
  return groups
    .filter((g) => g.length)
    .map((members, id) => {
      for (const i of members) counties[i].region = id;
      return { id, name: regionName(seed, id), counties: members.sort((a, b) => a - b) };
    });
}

export function biomeAt(elevation: number, moisture: number, temperature: number): BiomeId {
  return elevation > 2450
    ? 'snow_peak'
    : elevation > 1370
      ? 'alpine_rock'
      : elevation > 750
        ? 'highland'
        : moisture < 32
          ? 'grassland'
          : temperature > 74 && moisture > 70
            ? 'jungle'
            : temperature < 35
              ? 'taiga'
              : 'temperate_forest';
}

export function generateGeography(
  seed: number,
  { countyCount = 75, regionCount = Math.min(3, countyCount) } = {},
): Geography {
  if (
    !Number.isInteger(countyCount) ||
    countyCount < 1 ||
    countyCount > 300 ||
    !Number.isInteger(regionCount) ||
    regionCount < 1 ||
    regionCount > countyCount
  )
    throw new RangeError('Expected 1–300 counties and at most one circuit per county');
  seed >>>= 0;
  const basin = watershed(seed);
  const { cells, land, altitude: z, moisture: rain, flow } = basin;
  const { groups, roots, raster } = partition(seed, countyCount, basin);
  const landmarks: Landmark[] = [];
  const names = new Set<string>();
  const counties = groups.map((group, id): County => {
    const avg = (f: (i: number) => number) =>
      Math.round(group.reduce((sum, i) => sum + f(i), 0) / group.length);
    const elevation = avg((i) => z[i]),
      moisture = avg((i) => rain[i]);
    const peak = group.reduce((a, b) => (z[a] > z[b] ? a : b));
    const high = z[peak],
      flux = Math.max(...group.map((i) => flow[i]));
    const river = flux >= 90 ? 3 : flux >= 32 ? 2 : flux >= 10 ? 1 : 0;
    const relief = high > 2750 ? 3 : high > 1350 ? 2 : high > 530 ? 1 : 0;
    const temperature = pct(40 + y(roots[id]) * 0.8 - elevation / 60);
    const forest = pct(moisture + 10 - elevation / 55);
    const counts = new Map<BiomeId, number>();
    for (const i of group) {
      const key = biomeAt(z[i], rain[i], pct(40 + y(i) * 0.8 - z[i] / 60));
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const ordered = [...counts].sort((a, b) => b[1] - a[1]);
    const biome = ordered[0][0],
      biomeMix: County['biomeMix'] = {};
    let used = 0;
    for (const [key, n] of ordered) {
      biomeMix[key] = pct(((used + n) * 100) / group.length) - pct((used * 100) / group.length);
      used += n;
    }
    const ids: string[] = [];
    const feature = (kind: Landmark['kind'], i: number) => {
      const key = 'lm-' + landmarks.length;
      landmarks.push({ id: key, county: id, x: x(i), y: y(i), kind, name: placeName(seed, kind, id) });
      ids.push(key);
    };
    if (high > 1950) feature('peak', peak);
    const fall = group.find((i) => flow[i] >= 14 && basin.outlet[i] >= 0 && z[i] - z[basin.outlet[i]] > 160);
    if (fall !== undefined) feature('waterfall', fall);
    if (forest > 80) feature('ancient_forest', roots[id]);
    let attempt = 0,
      name = placeName(seed, 'county', id);
    while (names.has(name)) name = placeName(seed, 'county', id, ++attempt);
    names.add(name);
    return {
      id,
      name,
      region: id,
      x: x(roots[id]),
      y: y(roots[id]),
      area: group.length,
      elevation,
      relief,
      biome,
      biomeMix,
      temperature,
      moisture,
      forest,
      minerals: pct(15 + high / 55),
      fertility: pct(24 + moisture * 0.55 + river * 7 - elevation / 42),
      river,
      coastal: group.some((i) => near.some((d) => !land[i + d])),
      lake: false,
      landmarks: ids,
    };
  });
  const links = new Map<number, Edge>();
  for (const i of cells)
    for (const d of [1, width]) {
      const a = Math.min(raster[i], raster[i + d]),
        b = Math.max(raster[i], raster[i + d]);
      if (a < 0 || a === b) continue;
      const key = a * countyCount + b;
      const edge: Edge = links.get(key) ?? { a, b, border: 0, kind: 'land', days: 1 };
      edge.border++;
      links.set(key, edge);
    }
  const edges = [...links.values()].sort((a, b) => a.a - b.a || a.b - b.b);
  const paths = traceCorridors({
    cost: undefined,
    width,
    height,
    raster,
    centres: roots,
    links: edges,
    altitude: z,
  });
  for (const [i, e] of edges.entries()) {
    const route = paths[i];
    if (!route) throw Error('Missing ATLAS crossing');
    let climb = 0,
      river = false;
    for (let j = 1; j < route.cells.length; j++) {
      const at = route.cells[j];
      climb += Math.abs(z[at] - z[route.cells[j - 1]]);
      if (flow[at] >= 32) river = true;
    }
    e.kind = climb > 1900 ? 'pass' : river ? 'river' : 'land';
    e.days = Math.max(1, Math.ceil((route.cells.length - 1) * 0.65 + climb / 850) + (river ? 1 : 0));
  }
  const regions = circuits(seed, counties, edges, regionCount);
  return {
    version: GEOGRAPHY_VERSION,
    generator,
    seed,
    width,
    height,
    counties,
    edges,
    regions,
    landmarks,
    raster,
  };
}
