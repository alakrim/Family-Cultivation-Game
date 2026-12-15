import { buildStructure } from '../../vendor/atlas/src/renderer/structure.js';
import type { ProjectedSettlement } from '../contracts/map.ts';
import { rand } from '../sim/util.ts';

// Project the ATLAS mesh from a three-quarter view once per roof style.
// The resulting ink miniatures are screen-facing, like the labels.
function house(seed: number, hall: boolean, thatch: boolean, night: boolean, variant: number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 144;
  const ctx = canvas.getContext('2d')!;
  const mesh = buildStructure({
    seed,
    width: variant === 2 ? 10 : 13,
    depth: variant === 1 ? 10 : 8,
    height: variant === 2 ? 5 : 4.2,
    bays: hall ? 5 : 3,
    storeys: hall ? 2 : 1,
    detail: 1,
    roof: thatch ? 'gable' : 'hip',
    cover: thatch ? 'thatch' : 'tile',
    sweep: thatch ? 0.03 : hall ? 0.31 : 0.18,
    surface: thatch ? 0x9b713f : hall ? 0x234546 : [0x39464d, 0x535550, 0x314858, 0x654737][variant],
    wall: night ? 0x94836d : 0xf1dfbc,
    window: night ? 0xffbe5b : 0x563832,
  });
  const depth = (i: number) => mesh[i] * 0.39 + mesh[i + 1] * 0.55 + mesh[i + 2] * 0.74;
  const triangles = Array.from({ length: mesh.length / 18 }, (_, k) => k * 18);
  const order = (i: number) => depth(i) + depth(i + 6) + depth(i + 12);
  triangles.sort((a, b) => order(a) - order(b));
  ctx.lineWidth = 0.6;
  for (const i of triangles) {
    ctx.fillStyle = ctx.strokeStyle =
      'rgb(' + [3, 4, 5].map((k) => Math.round(mesh[i + k] * 255)).join(',') + ')';
    ctx.beginPath();
    for (let j = i; j < i + 18; j += 6) {
      ctx.lineTo(
        72 + 6.6 * (0.89 * mesh[j] - 0.46 * mesh[j + 2]),
        106 + 6.6 * (0.24 * mesh[j] + 0.46 * mesh[j + 2] - 0.85 * mesh[j + 1]),
      );
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  return canvas;
}

export class Miniatures {
  private roofs = new Map<string, HTMLCanvasElement>();
  private towns = new Map<string, HTMLCanvasElement>();
  get(seed: number, s: ProjectedSettlement, night: boolean) {
    const count = s.kind === 'ruin' ? 0 : Math.min(33, 2 + Math.floor(s.population / 3100));
    const key = [seed, s.county, s.kind, count, night].join('/');
    const cached = this.towns.get(key);
    if (cached) return cached;
    const canvas = document.createElement('canvas');
    canvas.width = 448;
    canvas.height = 320;
    const ctx = canvas.getContext('2d')!;
    ctx.translate(224, 175);
    const roll = (i: number, k: number) => rand(seed, 'roofs', s.county, i, k) / 4294967296;
    const ellipse = (x: number, y: number, w: number, h: number, fill: string) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
      ctx.fill();
    };
    const plots = Array.from({ length: Math.max(count, 4) }, (_, i) => {
      const r = Math.sqrt(i),
        angle = i * 2.4 + roll(0, 8) * 6.28;
      return {
        i,
        x: r * (25 + roll(i, 1) * 9) * Math.cos(angle),
        y: r * (14 + roll(i, 2) * 5) * Math.sin(angle),
      };
    }).sort((a, b) => a.y - b.y);
    // Feathered earth and terraced yards, with the oldest footprints at the centre.
    for (const { x, y, i } of plots) {
      const shade = ctx.createRadialGradient(x, y, 6, x, y, 49);
      shade.addColorStop(0, night ? '#464c47' : '#b09a6b');
      shade.addColorStop(0.6, night ? '#444638ba' : '#a48c59bb');
      shade.addColorStop(1, '#65553800');
      ctx.fillStyle = shade;
      ctx.fillRect(x - 49, y - 49, 98, 98);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(roll(i, 11) * 0.4 - 0.2);
      ctx.fillStyle = night ? '#655845' : '#c6af84';
      ctx.fillRect(-21, -10, 42, 19);
      ctx.restore();
    }
    function pine(x: number, y: number, n: number) {
      ctx.fillStyle = '#59452d';
      ctx.fillRect(x - 1, y - n, 2, n);
      for (let j = 0; j < 4; j++) {
        ellipse(
          x + 2 * Math.sin(j * 4),
          y - n * (0.46 + j * 0.17),
          n * (0.35 - j * 0.045),
          n * 0.23,
          night ? '#182e2d' : '#1b4336',
        );
        ellipse(
          x + 1,
          y - n * (0.51 + j * 0.17),
          n * (0.27 - j * 0.04),
          n * 0.13,
          night ? '#2d473c' : '#52734b',
        );
      }
    }
    ctx.lineWidth = 5;
    ctx.strokeStyle = night ? '#77674a' : '#d7c89e';
    for (const { x, y } of plots) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(x * 0.62, y * 0.24, x, y);
      ctx.stroke();
    }
    for (const { x, y, i } of plots) {
      if (roll(i, 5) > 0.45 || !count) {
        pine(x + 20, y + 4, 18 + roll(i, 10) * 25);
        if (roll(i, 13) > 0.53) pine(x + 30, y, 16 + roll(i, 14) * 19);
      }
      if (!count) {
        ellipse(x, y, 14, 5, '#665f4e');
        continue;
      }
      const hall = i === 0 && (s.kind === 'sect_gate' || s.kind === 'fortress' || s.kind === 'city');
      const thatch = !hall && roll(i, 7) > 0.24 + count / 40;
      const variant = Math.floor(roll(i, 9) * 4);
      const type = [hall, thatch, night, variant].join('/');
      if (!this.roofs.has(type)) this.roofs.set(type, house(variant, hall, thatch, night, variant));
      const w = hall ? 111 : i === 0 ? 82 : 36 + roll(i, 3) * 27;
      ellipse(x + 5, y + 4, w * 0.42, w * 0.14, '#252b24aa');
      ctx.save();
      ctx.translate(x, y);
      if (roll(i, 4) > 0.54) ctx.scale(-1, 1);
      ctx.drawImage(this.roofs.get(type)!, -w / 2, -0.74 * w, w, w);
      ctx.restore();
    }
    if (this.towns.size >= 12) this.towns.delete(this.towns.keys().next().value!);
    this.towns.set(key, canvas);
    return canvas;
  }
}
