import type { MapProjection, ProjectedSettlement } from '../contracts/map.ts';
import { createRng } from '../../vendor/atlas/src/core/rng.js';
import { intersectsRelief } from '../../vendor/atlas/src/renderer/webgl-renderer.js';
import { centre, type Landscape } from './landscape.ts';
import { dwelling, models, type Building } from './models.ts';

const unit = 0.00019;
type Placement = {
  model: Building | keyof typeof models;
  x: number;
  z: number;
  y: number;
  yaw: number;
  size: number;
  tint: number;
  variant: number;
};
export interface InstanceBatch {
  mesh: Float32Array;
  rows: Float32Array;
  kind: number;
}
interface Camera {
  viewProj: Float32Array;
  distance: number;
  targetX: number;
  targetZ: number;
}

function ground(l: Landscape, x: number, z: number) {
  const t = l.world.terrain;
  return (
    Math.pow(
      Math.max(0, (t.sampleElevation(0.5 + x * 0.5, 0.5 + z * 0.5) - t.seaLevel) / (1 - t.seaLevel)),
      1.22,
    ) * 0.115
  );
}

// Population describes the footprint. A county's wood, plaster and roof
// tradition is independent of its current family, observation or season.
export function planTown(l: Landscape, s: ProjectedSettlement, watched: boolean) {
  const town: Placement[] = [];
  if (s.population <= 0 || s.kind === 'ruin') return town;
  const county = l.geo.counties[s.county];
  const point = centre(l.geo, s.county),
    cx = point.x * 2 - 1,
    cz = point.y * 2 - 1;
  const level = ground(l, cx, cz);
  const rng = createRng(l.geo.seed + '/site/' + s.id);
  const style = createRng(l.geo.seed + '/kiln/' + county.region);
  const tradition: Building[] = style.pick([
    ['lime', 'lime', 'plank', 'reed'],
    ['river', 'plank', 'river', 'lime'],
    ['reed', 'plank', 'reed', 'lime'],
  ]);
  const hall = s.kind === 'sect_gate' || s.kind === 'fortress';
  const large = s.kind === 'city';
  const count = Math.max(2, Math.min(96, Math.round(s.population / 1040)));
  const yaw = rng.range(-0.39, 0.39);
  const cos = Math.cos(yaw),
    sin = Math.sin(yaw);
  const locate = (x: number, z: number) => ({
    x: cx + unit * (x * cos - z * sin),
    z: cz + unit * (x * sin + z * cos),
  });
  const put = (model: Placement['model'], x: number, z: number, size = 1, angle = 0, base = 0) => {
    const at = locate(x, z);
    town.push({
      model,
      ...at,
      y: level + base * unit,
      size: size * unit,
      yaw: yaw + angle,
      tint: rng.range(0.86, 1.08),
      variant: rng.next() * (watched || model in models ? 1 : 0),
    });
  };
  const court = hall || (s.kind !== 'village' && count >= 10);
  if (court) {
    put('court', 0, 0);
    put(hall ? 'tower' : style.chance(0.42) ? 'lime' : 'hall', 0, -8, hall ? 1.35 : 1, 0, 0.32);
    put('gate', 0, 14.4, 1, 0, 0.19);
    for (const side of [-1, 1]) {
      put(style.pick(tradition), side * 11, 1, 0.78, (side * Math.PI) / 2, 0.2);
      put(side === 1 ? 'pine' : 'orchard', side * 6, 5, rng.range(7, 11), 0, 0.23);
    }
    put('lane', 0, 22, 1, 0, 0.12);
  } else {
    put(tradition[0], 0, -4, 1);
    put('reed', 9, 3, 0.72, Math.PI / 2);
    put('orchard', -7, 5, 8);
  }

  // Grow frontages between the actual entry roads along meandering side
  // lanes. Reject overlap, wet plots, slopes and sites across a border.
  const roads: { x: number; z: number }[][] = [];
  for (const r of l.routes) {
    if (r.a !== s.county && r.b !== s.county) continue;
    const points = r.a === s.county ? r.points : [...r.points].reverse();
    const local: { x: number; z: number }[] = [];
    for (const p of points) {
      const dx = ((p.x - point.x) * 2) / unit,
        dz = ((p.y - point.y) * 2) / unit;
      const next = { x: dx * cos + dz * sin, z: dz * cos - dx * sin };
      const last = local.at(-1);
      if (last) {
        const steps = Math.ceil(Math.hypot(next.x - last.x, next.z - last.z) / 5);
        for (let i = 1; i < steps; i++)
          local.push({
            x: last.x + ((next.x - last.x) * i) / steps,
            z: last.z + ((next.z - last.z) * i) / steps,
          });
      }
      local.push(next);
      if (Math.hypot(dx, dz) > 115) break;
    }
    if (local.length >= 2) roads.push(local);
  }
  const occupied: { x: number; z: number; r: number }[] = [];
  const suitable = (x: number, z: number, r: number) => {
    if (Math.hypot(x, z) + r > 103 || Math.max(Math.abs(x), Math.abs(z)) < (court ? 16 : 10) + r)
      return false;
    const at = locate(x, z);
    const t = l.world.terrain;
    const k = Math.floor((at.x + 1) * 0.5 * t.width) + Math.floor((at.z + 1) * 0.5 * t.height) * t.width;
    return (
      l.ids[k] === s.county &&
      t.sampleRiver((at.x + 1) * 0.5, (at.z + 1) * 0.5) < 0.043 &&
      Math.abs(ground(l, at.x, at.z) - level) < unit * 0.45 &&
      !roads.some((road) => road.some((p) => Math.hypot(x - p.x, z - p.z) < r + 1.8)) &&
      !occupied.some((p) => Math.hypot(x - p.x, z - p.z) < r + p.r)
    );
  };
  const start = rng.range(0, Math.PI);
  const spokes = large ? 8 : count > 20 ? 6 : 3;
  const lanes = Array.from({ length: spokes }, (_, i) => ({
    angle: start + (i * Math.PI * 2) / spokes + rng.range(-0.24, 0.24),
    bend: rng.range(-0.34, 0.34),
    length: rng.range(0.65, 1),
  }));
  const radius = Math.min(100, 30 + Math.sqrt(count) * 8);
  let built = 0;
  for (let step = 0; step < 6; step++)
    for (const lane of lanes) {
      const d = 24 + step * 13;
      if (d > radius * lane.length || built >= count) continue;
      const angle = lane.angle + (lane.bend * d) / 100;
      const x = Math.sin(angle) * d,
        z = Math.cos(angle) * d;
      if (suitable(x, z, 1)) put('lane', x, z, 0.88, -angle, 0.095);
      for (const side of [-1, 1]) {
        const offset = side * rng.range(8, 12),
          along = rng.range(-3, 3);
        const u = x + offset * Math.cos(angle) + along * Math.sin(angle);
        const v = z - offset * Math.sin(angle) + along * Math.cos(angle);
        const scale = rng.range(0.66, 1);
        if (!suitable(u, v, scale * 7.8)) continue;
        occupied.push({ x: u, z: v, r: scale * 7.8 });
        const building: Building = large && rng.chance(0.26) ? 'loft' : rng.pick(tradition);
        const rot = -angle + (side * Math.PI) / 2 + rng.range(-0.16, 0.16);

        put(building, u, v, scale, rot, 0.12);
        built++;
      }
    }
  // Fill the rear of larger blocks with irregular shop yards.
  const lots = createRng(l.geo.seed + '/plots/' + s.id);
  for (let i = 0; i < 420 && built < count; i++) {
    const a = lots.range(0, Math.PI * 2),
      d = lots.range(21, radius);
    const x = d * Math.cos(a),
      z = d * Math.sin(a),
      scale = lots.range(0.63, 0.91);
    if (!suitable(x, z, scale * 7.7)) continue;
    occupied.push({ x, z, r: scale * 7.7 });
    put(
      large && lots.chance(0.4) ? 'loft' : lots.pick(tradition),
      x,
      z,
      scale,
      Math.round(a / 1.57) * 1.57 + lots.range(-0.17, 0.17),
      0.08,
    );
    built++;
  }
  for (let i = 0; i < 42; i++) {
    const a = rng.range(0, Math.PI * 2),
      d = rng.range(34, 98),
      x = d * Math.cos(a),
      z = d * Math.sin(a);
    if (!suitable(x, z, 10)) continue;
    occupied.push({ x, z, r: 10 });
    put(i % 2 ? 'field' : 'terrace', x, z, rng.range(0.71, 1), rng.range(-0.29, 0.29), 0.08);
  }
  for (let i = 0; i < 140; i++) {
    const a = rng.range(0, Math.PI * 2),
      d = rng.range(16, 98),
      x = d * Math.cos(a),
      z = d * Math.sin(a);
    if (!suitable(x, z, 2)) continue;
    put(rng.chance(0.56) ? 'pine' : 'orchard', x, z, rng.range(5, 14), a);
    occupied.push({ x, z, r: 2 });
  }
  return town;
}

function grove(l: Landscape, id: number) {
  const t = l.world.terrain,
    county = l.geo.counties[id];
  const rng = createRng(l.geo.seed + '/grove/' + id);
  const point = centre(l.geo, id);
  const trees: Placement[] = [];
  for (let i = 0; i < 112; i++) {
    const u = point.x + rng.range(-0.09, 0.09),
      v = point.y + rng.range(-0.09, 0.09);
    if (u < 0 || v < 0 || u >= 1 || v >= 1) continue;
    const k = Math.floor(u * t.width) + Math.floor(v * t.height) * t.width;
    if (l.ids[k] !== id || !rng.chance(0.12 + t.vegetation[k] * 0.88)) continue;
    for (let j = 0; j < 12; j++) {
      const x = u * 2 - 1 + rng.range(-0.014, 0.014),
        z = v * 2 - 1 + rng.range(-0.014, 0.014);
      const b = Math.floor((x + 1) * 0.5 * t.width) + Math.floor((z + 1) * 0.5 * t.height) * t.width;
      if (
        l.ids[b] !== id ||
        t.riverFlux[b] > 0.12 ||
        t.vegetation[b] < 0.17 ||
        Math.hypot(x + 1 - point.x * 2, z + 1 - point.y * 2) < 0.021
      )
        continue;
      const y = ground(l, x, z);
      if (y < 0.001 || y > 0.052 || t.sampleRiver((x + 1) * 0.5, (z + 1) * 0.5) > 0.08) continue;
      const deciduous = t.temperature[b] > 0.31 && rng.chance(0.16 + county.moisture / 250);
      trees.push({
        model: deciduous ? 'orchard' : 'pine',
        x,
        z,
        y,
        yaw: rng.range(0, 6.28),
        size: rng.range(0.0024, 0.0059),
        tint: rng.range(0.63, 1.21),
        variant: rng.next(),
      });
    }
  }
  return trees;
}

// One cache per geography. The observer determines what may be submitted.
// Camera motion changes instance buffers only. Wind and seasons are uniforms.
export class Places {
  wash: ReturnType<typeof paintGround> | null = null;
  private groves = new Map<number, Placement[]>();
  private towns = new Map<number, { key: string; plan: Placement[] }>();
  private landscape: Landscape;
  constructor(landscape: Landscape) {
    this.landscape = landscape;
  }
  visible(camera: Camera, p: MapProjection): InstanceBatch[] {
    let nearest = 0.026;
    let site: { x: number; z: number; plan: Placement[] } | null = null;
    if (camera.distance > 1.15) {
      this.wash = null;
      return [];
    }
    const l = this.landscape,
      groups = new Map<Float32Array, { kind: number; rows: number[] }>();
    const m = camera.viewProj;
    let trees = 0;
    const add = (a: Placement, yard = false) => {
      const { x, y, z } = a;
      const model = yard ? 'yard' : a.model;
      const w = m[3] * x + m[7] * y + m[11] * z + m[15];
      if (w <= 0 || w > 1.12) return;
      const pad = w + 0.009;
      if (
        Math.abs(m[0] * x + m[4] * y + m[8] * z + m[12]) > pad ||
        Math.abs(m[1] * x + m[5] * y + m[9] * z + m[13]) > pad
      )
        return;
      const tree = model === 'pine' || model === 'orchard';
      if (tree && ++trees > 1850) return;
      const crop = model === 'field' || model === 'terrace';
      const kind = tree
        ? model === 'pine'
          ? 1
          : 2
        : crop
          ? 3
          : model === 'fieldEdge' || model === 'terraceEdge'
            ? 4
            : 0;
      const mesh =
        tree && w > 0.175
          ? model === 'pine'
            ? models.pineFar
            : models.orchardFar
          : model in models
            ? models[model as keyof typeof models]
            : dwelling(
                model as Building,
                w < 0.031 && Math.hypot(x - camera.targetX, z - camera.targetZ) < 0.006,
              );
      let group = groups.get(mesh);
      if (!group) {
        group = { kind, rows: [] };
        groups.set(mesh, group);
      }
      group.rows.push(x, y, z, a.size, Math.cos(a.yaw), Math.sin(a.yaw), a.tint, a.variant);
      if (crop && w < 0.17) add({ ...a, model: model === 'field' ? 'fieldEdge' : 'terraceEdge' });
      if (
        !yard &&
        w < 0.12 &&
        !(model in models) &&
        model !== 'hall' &&
        model !== 'gate' &&
        model !== 'tower' &&
        a.tint > 0.94
      ) {
        add(a, true);
      }
    };
    for (const s of p.settlements) {
      const id = s.county;
      if (!(p.knowledge[id] >= 2)) continue;
      const at = centre(l.geo, id),
        x = at.x * 2 - 1,
        z = at.y * 2 - 1;
      if (!intersectsRelief(m, x - 0.21, z - 0.21, x + 0.21, z + 0.21, 0.13)) continue;
      if (camera.distance < 0.49 && intersectsRelief(m, x - 0.024, z - 0.024, x + 0.024, z + 0.024, 0.13)) {
        const key = [s.id, s.kind, Math.round(s.population / 1040), s.population > 0, p.knowledge[id]].join(
          '/',
        );
        let town = this.towns.get(id);
        if (town?.key !== key) {
          town = { key, plan: planTown(l, s, p.knowledge[id] === 3) };
          this.towns.set(id, town);
        }
        const distance = Math.hypot(x - camera.targetX, z - camera.targetZ);
        if (camera.distance < 0.19 && distance < nearest && town.plan.length) {
          nearest = distance;
          site = { x, z, plan: town.plan };
        }
        for (const a of town.plan) if (a.model !== 'lane') add(a);
      }
      if (!this.groves.has(id)) this.groves.set(id, grove(l, id));
      for (const a of this.groves.get(id)!) add(a);
    }
    if (!site) this.wash = null;
    else if (this.wash?.plan !== site.plan && typeof document !== 'undefined')
      this.wash = paintGround(site.x, site.z, site.plan);
    return [...groups].map(([mesh, { kind, rows }]) => ({ mesh, kind, rows: new Float32Array(rows) }));
  }
}

// Ground pigment, contact shadows and lamp pools share one small texture.
// Paint when entering a site or changing its plan, never per frame.
function paintGround(x: number, z: number, plan: Placement[]) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d', { alpha: false })!;
  const span = unit * 270;
  ctx.translate(256, 256);
  ctx.scale(512 / 270, 512 / 270);
  ctx.globalCompositeOperation = 'lighter';
  function dab(x: number, y: number, w: number, h: number, colour: string) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(w, h);
    const fade = ctx.createRadialGradient(0, 0, 0.1, 0, 0, 1);
    fade.addColorStop(0, colour);
    fade.addColorStop(1, '#000000');
    ctx.fillStyle = fade;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
  const rng = createRng('wash');
  // Join neighbouring doorsteps with worn paths.
  const entries = plan
    .filter((a) => !(a.model in models))
    .map((a) => ({
      x: (a.x - x - Math.sin(a.yaw) * a.size * 5) / unit,
      z: (a.z - z + Math.cos(a.yaw) * a.size * 5) / unit,
    }));
  for (const entry of entries) {
    let closest,
      best = 27 ** 2;
    for (const other of entries) {
      if (other === entry) continue;
      const d = (entry.x - other.x) ** 2 + (entry.z - other.z) ** 2;
      if (d < best) {
        closest = other;
        best = d;
      }
    }
    if (!closest) continue;
    ctx.strokeStyle = '#004600';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(entry.x, entry.z);
    ctx.quadraticCurveTo(
      entry.x * 0.4 + closest.x * 0.6 + 1,
      entry.z * 0.4 + closest.z * 0.6 - 1,
      closest.x,
      closest.z,
    );
    ctx.stroke();
  }
  for (const a of plan) {
    const dx = (a.x - x) / unit,
      dz = (a.z - z) / unit;
    ctx.save();
    ctx.translate(dx, dz);
    ctx.rotate(a.yaw);
    ctx.scale(a.size / unit, a.size / unit);
    if (a.model === 'pine' || a.model === 'orchard') {
      dab(0.1, -0.05, 0.41, 0.42, '#ba0000');
      dab(
        0.52 * Math.cos(a.yaw) - 0.31 * Math.sin(a.yaw),
        -0.31 * Math.cos(a.yaw) - 0.52 * Math.sin(a.yaw),
        0.54,
        0.48,
        '#ec0000',
      );
    } else if (a.model === 'lane') {
      dab(0, 0, 5, 21, '#006300');
      dab(0, 0, 1.8, 14, '#00a000');
    } else if (a.model === 'field' || a.model === 'terrace') {
      dab(0, 0, 16, 15, '#875800');
    } else {
      dab(0, 0, 17, 14, '#276200');
      dab(3, -2, 11, 8, '#e90000');
      ctx.fillStyle = '#750000';
      ctx.fillRect(-5, -5, 13, 9);
      dab(0, 6, 6, 8, '#004900');
      if (a.variant > 0.35) dab(0, 4, 13, 10, '#00006c');
      for (let j = 0; j < 20; j++) dab(rng.range(-9, 9), rng.range(-8, 8), rng.range(0.35, 2), 1, '#242000');
    }
    ctx.restore();
  }
  return { x, z, plan, canvas, span };
}
