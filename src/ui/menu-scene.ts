// Living shan-shui Main Menu renderer: pixel-locked Day Scroll & Night Lantern backdrops,
// 5 wind-swaying painted pine trees, distant two-footed still cultivator with wind-rippled
// ribbons/robes, swinging paper lantern + tassel, twinkling stars, and eerie smoky eyes at night.

import type { ScrollTheme } from './types.ts';

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface TreeSpec {
  key: 'treeL' | 'treeR' | 'treeTL' | 'treeML' | 'treeMR';
  bbox: Box;
  pivotX: number;
  pivotY: number;
  dir: 'left' | 'right' | 'up';
  rotAmp: number;
  flexAmp: number;
  phase: number;
}

const SRC_W = 864;
const SRC_H = 1152;
const BODY_BBOX: Box = { x: 29, y: 176, w: 646, h: 900 };
const LAN_BBOX: Box = { x: 610, y: 402, w: 97, h: 331 };
const LAN_PIVOT = { x: 661, y: 402 };
const LAN_CORE = { x: 661, y: 538 };
const EYE_L_SRC = { x: 439, y: 279 };
const EYE_R_SRC = { x: 457, y: 279 };
const FOOT_Y_SRC = 1070;
const PAV_NORM = { x: 0.3218, y: 0.3533 };
const MOON_NORM = { x: 0.7526, y: 0.1915 };
const HERO_REL_SCALE = 0.455;

const SWAY_TREES: readonly TreeSpec[] = [
  { key: 'treeTL', bbox: { x: 72, y: 248, w: 115, h: 76 }, pivotX: 98, pivotY: 320, dir: 'up', rotAmp: 0.022, flexAmp: 5.5, phase: 0.4 },
  { key: 'treeML', bbox: { x: 68, y: 636, w: 155, h: 106 }, pivotX: 112, pivotY: 736, dir: 'right', rotAmp: 0.024, flexAmp: 6.0, phase: 1.9 },
  { key: 'treeMR', bbox: { x: 660, y: 505, w: 156, h: 114 }, pivotX: 806, pivotY: 590, dir: 'left', rotAmp: 0.026, flexAmp: 7.0, phase: 2.7 },
  { key: 'treeL', bbox: { x: 0, y: 448, w: 271, h: 234 }, pivotX: 34, pivotY: 676, dir: 'right', rotAmp: 0.028, flexAmp: 10.5, phase: 0.9 },
  { key: 'treeR', bbox: { x: 650, y: 308, w: 214, h: 185 }, pivotX: 856, pivotY: 468, dir: 'left', rotAmp: 0.032, flexAmp: 12.0, phase: 0.1 },
];

const NIGHT_STARS = [
  { x: 0.085, y: 0.075, r: 1.45, phase: 0.4, speed: 1.35, cross: true },
  { x: 0.165, y: 0.118, r: 1.05, phase: 1.9, speed: 1.85, cross: false },
  { x: 0.258, y: 0.052, r: 1.15, phase: 3.1, speed: 1.15, cross: false },
  { x: 0.495, y: 0.044, r: 1.55, phase: 0.9, speed: 1.25, cross: true },
  { x: 0.578, y: 0.088, r: 1.05, phase: 2.6, speed: 2.05, cross: false },
  { x: 0.662, y: 0.048, r: 1.35, phase: 4.2, speed: 1.5, cross: false },
  { x: 0.848, y: 0.068, r: 1.5, phase: 1.4, speed: 1.3, cross: true },
  { x: 0.916, y: 0.128, r: 1.15, phase: 3.7, speed: 1.75, cross: false },
  { x: 0.942, y: 0.195, r: 0.95, phase: 5.1, speed: 2.2, cross: false },
  { x: 0.056, y: 0.168, r: 1.0, phase: 2.2, speed: 1.9, cross: false },
  { x: 0.618, y: 0.148, r: 0.95, phase: 0.7, speed: 2.35, cross: false },
  { x: 0.775, y: 0.095, r: 1.05, phase: 4.8, speed: 1.65, cross: false },
];

const LEDGE_GRASS = [
  { x: 0.345, y: 0.756, h: 16, lean: -0.55, blades: 4 },
  { x: 0.215, y: 0.822, h: 15, lean: -0.45, blades: 3 },
  { x: 0.728, y: 0.774, h: 17, lean: -0.5, blades: 4 },
  { x: 0.806, y: 0.806, h: 19, lean: -0.6, blades: 4 },
];

function loadImage(url: string): HTMLImageElement {
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
  return img;
}

export class MenuSceneRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private width = 396;
  private height = 824;
  private theme: ScrollTheme = 'day';
  private reducedMotion = false;
  private active = true;
  private nightMix = 0;
  private lastTs = 0;
  private rafId = 0;

  private readonly art: Record<string, HTMLImageElement>;
  private readonly mist = [
    { x: 0.12, y: 0.43, w: 0.56, h: 0.09, speed: -0.013, alpha: 0.2, layer: 'back' as const },
    { x: 0.64, y: 0.49, w: 0.62, h: 0.1, speed: -0.017, alpha: 0.24, layer: 'back' as const },
    { x: 0.95, y: 0.56, w: 0.52, h: 0.08, speed: -0.014, alpha: 0.18, layer: 'back' as const },
    { x: 0.35, y: 0.62, w: 0.58, h: 0.09, speed: -0.019, alpha: 0.16, layer: 'back' as const },
    { x: 0.2, y: 0.74, w: 0.48, h: 0.065, speed: -0.022, alpha: 0.14, layer: 'front' as const },
    { x: 0.8, y: 0.79, w: 0.54, h: 0.075, speed: -0.025, alpha: 0.16, layer: 'front' as const },
  ];
  private readonly streaks = Array.from({ length: 7 }, (_, i) => ({
    x: (i * 0.19) % 1.2,
    y: 0.27 + (i % 5) * 0.105,
    len: 0.14 + (i % 3) * 0.06,
    speed: -(0.075 + (i % 4) * 0.024),
    amp: 0.008 + (i % 3) * 0.004,
    phase: i * 1.35,
    layer: i < 5 ? ('back' as const) : ('front' as const),
  }));
  private readonly particles = Array.from({ length: 14 }, (_, i) => ({
    x: (i * 0.083) % 1.08,
    y: 0.24 + ((i * 0.137) % 0.56),
    vx: -(0.042 + (i % 4) * 0.016),
    vy: 0.004 + (i % 3) * 0.004,
    phase: i * 1.15,
    size: 1.5 + (i % 3) * 0.75,
  }));

  constructor(canvas: HTMLCanvasElement, assetBase = './assets') {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not acquire 2D context for menu scene.');
    this.ctx = ctx;

    this.art = {
      bgDay: loadImage(`${assetBase}/menu_bg_day.jpg`),
      bgNight: loadImage(`${assetBase}/menu_bg_night.jpg`),
      bodyDay: loadImage(`${assetBase}/cultivator_day.webp`),
      bodyNight: loadImage(`${assetBase}/cultivator_night.webp`),
      lanDay: loadImage(`${assetBase}/lantern_day.webp`),
      lanNight: loadImage(`${assetBase}/lantern_night.webp`),
      treeLDay: loadImage(`${assetBase}/tree_l_day.webp`),
      treeLNight: loadImage(`${assetBase}/tree_l_night.webp`),
      treeRDay: loadImage(`${assetBase}/tree_r_day.webp`),
      treeRNight: loadImage(`${assetBase}/tree_r_night.webp`),
      treeTLDay: loadImage(`${assetBase}/tree_tl_day.webp`),
      treeTLNight: loadImage(`${assetBase}/tree_tl_night.webp`),
      treeMLDay: loadImage(`${assetBase}/tree_ml_day.webp`),
      treeMLNight: loadImage(`${assetBase}/tree_ml_night.webp`),
      treeMRDay: loadImage(`${assetBase}/tree_mr_day.webp`),
      treeMRNight: loadImage(`${assetBase}/tree_mr_night.webp`),
    };
  }

  setOptions(opts: { theme?: ScrollTheme; reducedMotion?: boolean; active?: boolean }): void {
    if (opts.theme !== undefined) this.theme = opts.theme;
    if (opts.reducedMotion !== undefined) this.reducedMotion = opts.reducedMotion;
    if (opts.active !== undefined) this.active = opts.active;
  }

  resize(): void {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = rect.width;
    this.height = rect.height;
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  start(): void {
    this.resize();
    this.nightMix = this.theme === 'night' ? 1 : 0;
    const loop = (ts: number) => {
      this.frame(ts);
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  stop(): void {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = 0;
  }

  private getTransform() {
    const w = this.width;
    const h = this.height;
    const isLand = w > h * 1.08;
    let sc: number;
    let ox: number;
    let oy: number;
    if (!isLand) {
      sc = Math.max(w / SRC_W, (h * 0.84) / SRC_H);
      ox = (w - SRC_W * sc) * 0.5;
      oy = -h * 0.012;
    } else {
      sc = h / (SRC_H * 0.9);
      ox = w * 0.35 - SRC_W * sc * 0.5;
      oy = -h * 0.015;
    }
    return { sc, ox, oy, dw: SRC_W * sc, dh: SRC_H * sc, isLand };
  }

  private frame(ts: number): void {
    const dt = Math.min(0.05, (ts - this.lastTs) / 1000 || 0.016);
    this.lastTs = ts;
    const time = ts / 1000;
    const motion = this.reducedMotion ? 0 : 1;

    const targetNight = this.theme === 'night' ? 1 : 0;
    if (!motion) {
      this.nightMix = targetNight;
    } else {
      const stepMix = dt * 2.2;
      if (this.nightMix < targetNight) this.nightMix = Math.min(targetNight, this.nightMix + stepMix);
      else if (this.nightMix > targetNight) this.nightMix = Math.max(targetNight, this.nightMix - stepMix);
    }

    if (!this.active || this.width <= 0 || this.height <= 0) return;

    const ctx = this.ctx;
    const T = this.getTransform();
    const night = this.nightMix;

    ctx.fillStyle = night > 0.5 ? '#141820' : '#f3ecde';
    ctx.fillRect(0, 0, this.width, this.height);

    const wind = motion
      ? 0.68 + 0.28 * Math.sin(time * 0.72) + 0.18 * Math.sin(time * 1.65 + 0.9) + 0.08 * Math.sin(time * 3.2)
      : 0.7;

    // 1. Pixel-locked clean mountain backdrops
    if (this.art.bgDay.complete && this.art.bgDay.naturalWidth && night < 0.995) {
      ctx.drawImage(this.art.bgDay, T.ox, T.oy, T.dw, T.dh);
    }
    if (this.art.bgNight.complete && this.art.bgNight.naturalWidth && night > 0.005) {
      ctx.save();
      ctx.globalAlpha = night;
      ctx.drawImage(this.art.bgNight, T.ox, T.oy, T.dw, T.dh);
      ctx.restore();
    }

    // 2. Night moon glow, twinkling stars, and cliff pavilion lantern
    if (night > 0.02) {
      const moonX = T.ox + MOON_NORM.x * T.dw;
      const moonY = T.oy + MOON_NORM.y * T.dh;
      const moonR = 92 * T.sc;
      const mg = ctx.createRadialGradient(moonX, moonY, 8 * T.sc, moonX, moonY, moonR);
      mg.addColorStop(0, `rgba(225, 232, 245, ${0.2 * night})`);
      mg.addColorStop(1, 'rgba(225, 232, 245, 0)');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
      ctx.fill();

      this.drawStars(T, night, time, motion);

      const pavX = T.ox + PAV_NORM.x * T.dw;
      const pavY = T.oy + PAV_NORM.y * T.dh;
      const pavBreath = 0.76 + (motion ? Math.sin(time * 2.1 + 0.4) * 0.16 + Math.sin(time * 4.9) * 0.06 : 0);
      const pg = ctx.createRadialGradient(pavX, pavY, 1, pavX, pavY, 34 * T.sc);
      pg.addColorStop(0, `rgba(255, 212, 118, ${0.72 * night * pavBreath})`);
      pg.addColorStop(0.45, `rgba(235, 162, 62, ${0.22 * night * pavBreath})`);
      pg.addColorStop(1, 'rgba(235, 162, 62, 0)');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(pavX, pavY, 34 * T.sc, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Background drifting mist & wind ribbons
    this.drawMist(T, 'back', night, dt, wind, motion);
    this.drawWindStreaks(T, 'back', night, time, dt, wind, motion);

    // 4. Wind-swaying painted cliff pine trees
    for (const tr of SWAY_TREES) {
      if (night < 0.995) this.drawSwayingPine(tr, this.art[`${tr.key}Day`], 1 - night, T, time, wind, motion);
      if (night > 0.005) this.drawSwayingPine(tr, this.art[`${tr.key}Night`], night, T, time, wind, motion);
    }

    // Soft side-edge mist feather in landscape layout
    if (T.isLand) {
      const bgCol = night > 0.5 ? '20, 24, 32' : '243, 236, 222';
      const feather = Math.max(54, T.dw * 0.14);
      if (T.ox > 0) {
        const lg = ctx.createLinearGradient(T.ox, 0, T.ox + feather, 0);
        lg.addColorStop(0, `rgba(${bgCol}, 1)`);
        lg.addColorStop(1, `rgba(${bgCol}, 0)`);
        ctx.fillStyle = lg;
        ctx.fillRect(T.ox - 2, 0, feather + 4, this.height);
      }
      const rightEdge = T.ox + T.dw;
      if (rightEdge < this.width) {
        const rg = ctx.createLinearGradient(rightEdge - feather, 0, rightEdge, 0);
        rg.addColorStop(0, `rgba(${bgCol}, 0)`);
        rg.addColorStop(1, `rgba(${bgCol}, 1)`);
        ctx.fillStyle = rg;
        ctx.fillRect(rightEdge - feather - 2, 0, feather + 4, this.height);
      }
    }

    // 5. Distant still two-footed cultivator planted cleanly on the mountain ridge
    const hScale = HERO_REL_SCALE * T.sc;
    const hx = T.ox + (SRC_W * 0.505 - SRC_W * HERO_REL_SCALE * 0.5) * T.sc;
    const hy = T.oy + (SRC_H * 0.764 - 1075 * HERO_REL_SCALE) * T.sc;
    const breathY = motion ? Math.sin(time * 1.15) * 0.65 * T.sc : 0;

    // Grounded two-footed contact shadows under both boots
    const footY = hy + FOOT_Y_SRC * hScale;
    ctx.save();
    ctx.fillStyle = night > 0.5 ? `rgba(4, 6, 12, ${0.44 + 0.18 * night})` : 'rgba(42, 35, 26, 0.24)';
    ctx.beginPath();
    ctx.ellipse(hx + 356 * hScale, footY + 2 * hScale, 42 * hScale, 8.5 * hScale, 0, 0, Math.PI * 2);
    ctx.ellipse(hx + 536 * hScale, footY + 2 * hScale, 40 * hScale, 8.5 * hScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = night > 0.5 ? `rgba(4, 6, 12, ${0.22 * night})` : 'rgba(42, 35, 26, 0.10)';
    ctx.beginPath();
    ctx.ellipse(hx + 446 * hScale, footY + 4 * hScale, 120 * hScale, 14 * hScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const lanAngle = motion
      ? 0.042 * wind + 0.052 * Math.sin(time * 1.48) + 0.014 * Math.sin(time * 2.9 + 0.6)
      : 0.025;
    const pivX = hx + LAN_PIVOT.x * hScale;
    const pivY = hy + LAN_PIVOT.y * hScale + breathY;
    const lOffY = (LAN_CORE.y - LAN_PIVOT.y) * hScale;
    const flameX = pivX - Math.sin(lanAngle) * lOffY;
    const flameY = pivY + Math.cos(lanAngle) * lOffY;
    const flicker = 0.9 + (motion ? Math.sin(time * 3.7) * 0.06 + Math.sin(time * 8.3 + 1.2) * 0.04 : 0);

    if (night > 0.02) {
      const glowR = 175 * hScale * (0.96 + flicker * 0.05);
      const lg = ctx.createRadialGradient(flameX, flameY, 4 * hScale, flameX, flameY, glowR);
      lg.addColorStop(0, `rgba(255, 206, 108, ${0.46 * night * flicker})`);
      lg.addColorStop(0.38, `rgba(238, 158, 56, ${0.22 * night * flicker})`);
      lg.addColorStop(1, 'rgba(238, 158, 56, 0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(flameX, flameY, glowR, 0, Math.PI * 2);
      ctx.fill();
    }

    if (night < 0.995) this.drawCultivatorBody(this.art.bodyDay, 1 - night, hx, hy, hScale, time, wind, breathY, motion);
    if (night > 0.005) this.drawCultivatorBody(this.art.bodyNight, night, hx, hy, hScale, time, wind, breathY, motion);

    if (night < 0.995) this.drawLantern(this.art.lanDay, 1 - night, pivX, pivY, hScale, lanAngle, time, wind, motion);
    if (night > 0.005) this.drawLantern(this.art.lanNight, night, pivX, pivY, hScale, lanAngle, time, wind, motion);

    const fgR = (night > 0.1 ? 70 : 30) * hScale;
    const fg = ctx.createRadialGradient(flameX, flameY, 1, flameX, flameY, fgR);
    const dayWarm = 0.14 * (1 - night);
    const nitWarm = 0.56 * night * flicker;
    fg.addColorStop(0, `rgba(255, 246, 206, ${dayWarm + nitWarm})`);
    fg.addColorStop(0.35, `rgba(255, 194, 88, ${dayWarm * 0.4 + nitWarm * 0.55})`);
    fg.addColorStop(1, 'rgba(245, 160, 52, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(flameX, flameY, fgR, 0, Math.PI * 2);
    ctx.fill();

    // 6. Eerie smoky luminous eyes emerging from pitch shadow beneath bamboo hat (NO blinking)
    this.drawEerieEyes(
      hx + EYE_L_SRC.x * hScale,
      hx + EYE_R_SRC.x * hScale,
      hy + EYE_L_SRC.y * hScale + breathY,
      hScale,
      night,
      time,
      wind,
      motion,
    );

    // 7. Foreground swaying ledge grass, low mist & wind-carried needles/motes
    this.drawGrass(T, night, time, wind, motion);
    this.drawMist(T, 'front', night, dt, wind, motion);
    this.drawWindStreaks(T, 'front', night, time, dt, wind, motion);

    for (const p of this.particles) {
      p.x += p.vx * (0.6 + wind * 0.7) * dt * motion;
      p.y += (p.vy + Math.sin(time * 2.1 + p.phase) * 0.008) * dt * motion;
      if (p.x < -0.05) {
        p.x = 1.06;
        p.y = 0.22 + ((p.phase * 0.19) % 0.56);
      }
      const px = T.ox + p.x * T.dw;
      const py = T.oy + p.y * T.dh;
      if (px < -12 || px > this.width + 12 || py < -12 || py > this.height + 12) continue;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(-0.35 + Math.sin(time * 2.6 + p.phase) * 0.45);
      if (night > 0.5) {
        const glow = 0.28 + 0.26 * Math.sin(time * 2.4 + p.phase);
        ctx.fillStyle = `rgba(240, 206, 128, ${glow * night})`;
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.75, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = `rgba(74, 66, 52, ${0.34 * (1 - night)})`;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 2.1, p.size * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawSwayingPine(
    tree: TreeSpec,
    img: HTMLImageElement,
    alpha: number,
    T: { sc: number; ox: number; oy: number },
    time: number,
    wind: number,
    motion: number,
  ): void {
    if (!img.complete || !img.naturalWidth || alpha <= 0.005) return;
    const ctx = this.ctx;
    const b = tree.bbox;
    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    const rx = iw / b.w;
    const ry = ih / b.h;
    const sc = T.sc;

    const pivScreenX = T.ox + tree.pivotX * sc;
    const pivScreenY = T.oy + tree.pivotY * sc;
    const relX = (b.x - tree.pivotX) * sc;
    const relY = (b.y - tree.pivotY) * sc;

    const gustDelta = wind - 0.65;
    const swayWave = motion
      ? Math.sin(time * 1.38 + tree.phase) * 0.65 + Math.sin(time * 2.75 + tree.phase * 1.7) * 0.25 + gustDelta * 1.15
      : 0;
    const rot = -swayWave * tree.rotAmp;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(pivScreenX, pivScreenY);
    ctx.rotate(rot);

    if (!motion) {
      ctx.drawImage(img, 0, 0, iw, ih, relX, relY, b.w * sc, b.h * sc);
      ctx.restore();
      return;
    }

    const step = 7;
    if (tree.dir === 'right' || tree.dir === 'left') {
      for (let x = 0; x < b.w; x += step) {
        const sw = Math.min(step, b.w - x);
        const srcX = b.x + x + sw * 0.5;
        const distNorm = Math.min(1, Math.abs(srcX - tree.pivotX) / Math.max(1, b.w));
        const env = distNorm * distNorm;
        const tipWaveY =
          (Math.sin(time * 2.15 - distNorm * 2.6 + tree.phase) * 0.7 +
            Math.sin(time * 4.3 - distNorm * 4.5 + tree.phase) * 0.22) *
          tree.flexAmp *
          env *
          (0.65 + wind * 0.55);
        const tipPullX =
          -(0.45 + gustDelta * 1.1 + Math.sin(time * 1.75 + tree.phase) * 0.35) * (tree.flexAmp * 0.55) * env;
        ctx.drawImage(img, x * rx, 0, sw * rx, ih, relX + (x + tipPullX) * sc, relY + tipWaveY * sc, sw * sc, b.h * sc);
      }
    } else {
      for (let y = 0; y < b.h; y += step) {
        const sh = Math.min(step, b.h - y);
        const srcY = b.y + y + sh * 0.5;
        const distNorm = Math.min(1, Math.max(0, (tree.pivotY - srcY) / Math.max(1, b.h)));
        const env = distNorm * distNorm;
        const tipX = -(gustDelta * 1.2 + Math.sin(time * 2.0 + tree.phase - distNorm * 1.8) * 0.85) * tree.flexAmp * env;
        ctx.drawImage(img, 0, y * ry, iw, sh * ry, relX + tipX * sc, relY + y * sc, b.w * sc, sh * sc);
      }
    }
    ctx.restore();
  }

  private drawCultivatorBody(
    img: HTMLImageElement,
    alpha: number,
    hx: number,
    hy: number,
    hScale: number,
    time: number,
    wind: number,
    breathY: number,
    motion: number,
  ): void {
    if (!img.complete || !img.naturalWidth || alpha <= 0.005) return;
    const ctx = this.ctx;
    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    const rx = iw / BODY_BBOX.w;
    const ry = ih / BODY_BBOX.h;
    const bx = hx + BODY_BBOX.x * hScale;
    const by = hy + BODY_BBOX.y * hScale + breathY;

    ctx.save();
    ctx.globalAlpha = alpha;

    if (!motion) {
      ctx.drawImage(img, 0, 0, iw, ih, bx, by, BODY_BBOX.w * hScale, BODY_BBOX.h * hScale);
      ctx.restore();
      return;
    }

    const blit = (sx: number, sy: number, sw: number, sh: number, dxOff: number, dyOff: number) => {
      if (sw <= 0 || sh <= 0) return;
      ctx.drawImage(
        img,
        sx * rx,
        sy * ry,
        sw * rx,
        sh * ry,
        bx + (sx + dxOff) * hScale,
        by + (sy + dyOff) * hScale,
        sw * hScale,
        sh * hScale,
      );
    };

    // Steady head, hat, shadowed face, upper chest & lantern arm
    blit(335, 0, BODY_BBOX.w - 335, 224, 0, 0);
    blit(0, 0, 335, 58, 0, 0);
    blit(290, 224, BODY_BBOX.w - 290, 180, 0, 0);

    // Hat ribbons rippling cleanly in wind
    for (let x = 0; x < 335; x += 5) {
      const sw = Math.min(5, 335 - x);
      const t = (335 - (x + sw * 0.5)) / 335;
      const env = t * t;
      const wave = Math.sin(time * 3.35 - t * 5.2) * 8.5 + Math.sin(time * 5.9 - t * 8.4) * 2.2;
      blit(x, 58, sw, 166, -env * (wind - 0.65) * 6.0, wave * env * wind);
    }

    // Wide flowing left sleeve above sword hilt
    for (let x = 0; x < 290; x += 6) {
      const sw = Math.min(6, 290 - x);
      const t = (290 - (x + sw * 0.5)) / 290;
      const env = t * t;
      const wave = Math.sin(time * 2.55 - t * 4.4 + 0.7) * 6.8 + Math.cos(time * 4.6 - t * 6.5) * 1.6;
      blit(x, 224, sw, 180, -env * (wind - 0.65) * 4.8, wave * env * wind);
    }

    // Lower robe hem ripples in wind while BOTH boots (y_rel >= 742) and straight sword stay rock-solid!
    for (let y = 404; y < BODY_BBOX.h; y += 6) {
      const sh = Math.min(6, BODY_BBOX.h - y);
      const srcY = BODY_BBOX.y + y + sh * 0.5;
      const swordXRel = Math.max(0, 312 - (srcY - 580) * 0.525 - BODY_BBOX.x);
      const swordL = Math.max(0, Math.floor(swordXRel - 22));
      const swordR = Math.min(BODY_BBOX.w, Math.ceil(swordXRel + 24));

      let env = 0;
      if (y < 742) {
        const u = (y - 404) / (742 - 404);
        env = Math.sin(u * Math.PI) * (0.42 + 0.58 * u);
      }
      const robeShift = (Math.sin(time * 2.25 - y * 0.017) * 5.2 - (wind - 0.65) * 5.5) * env * wind;
      const tailShift = (Math.sin(time * 2.95 - y * 0.022 + 1.1) * 7.2 - (wind - 0.65) * 7.5) * env * wind;
      const pad = 7;

      if (swordL > 0) {
        blit(0, y, Math.min(BODY_BBOX.w, swordL + pad), sh, tailShift, Math.sin(time * 2.8 - y * 0.02) * 2.2 * env * wind);
      }
      if (swordR < BODY_BBOX.w) {
        const rx0 = Math.max(0, swordR - pad);
        blit(rx0, y, BODY_BBOX.w - rx0, sh, robeShift, 0);
      }
      blit(swordL, y, swordR - swordL, sh, 0, (-breathY * 0.25) / hScale);
    }
    ctx.restore();
  }

  private drawLantern(
    img: HTMLImageElement,
    alpha: number,
    pivX: number,
    pivY: number,
    hScale: number,
    angle: number,
    time: number,
    wind: number,
    motion: number,
  ): void {
    if (!img.complete || !img.naturalWidth || alpha <= 0.005) return;
    const ctx = this.ctx;
    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    const ry = ih / LAN_BBOX.h;
    const pivLocalX = (LAN_PIVOT.x - LAN_BBOX.x) * hScale;
    const pivLocalY = (LAN_PIVOT.y - LAN_BBOX.y) * hScale;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(pivX, pivY);
    ctx.rotate(angle);

    if (!motion) {
      ctx.drawImage(img, 0, 0, iw, ih, -pivLocalX, -pivLocalY, LAN_BBOX.w * hScale, LAN_BBOX.h * hScale);
      ctx.restore();
      return;
    }

    const bodyH = 192;
    ctx.drawImage(img, 0, 0, iw, bodyH * ry, -pivLocalX, -pivLocalY, LAN_BBOX.w * hScale, bodyH * hScale);

    for (let y = bodyH; y < LAN_BBOX.h; y += 4) {
      const sh = Math.min(4, LAN_BBOX.h - y);
      const t = (y - bodyH) / (LAN_BBOX.h - bodyH);
      const dx = (-wind * 8.5 + Math.sin(time * 3.1 - t * 3.6 - 0.8) * 6.5) * t * t * hScale;
      ctx.drawImage(img, 0, y * ry, iw, sh * ry, -pivLocalX + dx, -pivLocalY + y * hScale, LAN_BBOX.w * hScale, sh * hScale);
    }
    ctx.restore();
  }

  private drawEerieEyes(
    lx: number,
    rx: number,
    y: number,
    scale: number,
    intensity: number,
    time: number,
    wind: number,
    motion: number,
  ): void {
    if (intensity <= 0.02) return;
    const ctx = this.ctx;
    const tremor = motion ? 0.86 + Math.sin(time * 2.3) * 0.08 + Math.sin(time * 6.7 + 1.1) * 0.05 : 0.92;
    const a = intensity * tremor;
    const gust = motion ? wind - 0.65 : 0;

    ctx.save();

    // Deepen hollow darkness inside his face sockets beneath the hat brim
    const faceCx = (lx + rx) * 0.5;
    const hollow = ctx.createRadialGradient(faceCx, y + scale, 1, faceCx, y + scale, 22 * scale);
    hollow.addColorStop(0, `rgba(4, 6, 10, ${0.58 * intensity})`);
    hollow.addColorStop(0.65, `rgba(4, 6, 10, ${0.26 * intensity})`);
    hollow.addColorStop(1, 'rgba(4, 6, 10, 0)');
    ctx.fillStyle = hollow;
    ctx.beginPath();
    ctx.ellipse(faceCx, y + scale, 24 * scale, 14 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Smaller, imperfect, eerie smoky wisps leaking unevenly from his eyes (NO blinking)
    ctx.globalCompositeOperation = 'lighter';
    const eyes = [
      { x: lx, dir: -1, reachMul: 1.14, phase: 0.2 },
      { x: rx, dir: 1, reachMul: 0.88, phase: 2.4 },
    ];

    for (const e of eyes) {
      const ex = e.x;
      const d = e.dir;
      const drift = motion ? Math.sin(time * 1.9 + e.phase) * 2.4 * scale : 0;
      const windShift = (d < 0 ? 1 : -0.35) * gust * 5.0 * scale;

      const sock = ctx.createRadialGradient(ex, y, 0.5, ex + d * 4 * scale, y - 0.8 * scale, 12.5 * scale);
      sock.addColorStop(0, `rgba(246, 238, 198, ${0.5 * a})`);
      sock.addColorStop(0.45, `rgba(212, 200, 150, ${0.2 * a})`);
      sock.addColorStop(1, 'rgba(182, 188, 158, 0)');
      ctx.fillStyle = sock;
      ctx.beginPath();
      ctx.ellipse(ex + d * 3 * scale, y - 0.5 * scale, 12.5 * scale, 6.2 * scale, d * -0.22, 0, Math.PI * 2);
      ctx.fill();

      const wisps = [
        { len: 22 * e.reachMul, lift: 5.5, w: 3.0, op: 0.36, wave: 1.0 },
        { len: 17 * e.reachMul, lift: 8.8, w: 2.1, op: 0.24, wave: -1.3 },
        { len: 26 * e.reachMul, lift: 2.8, w: 1.4, op: 0.22, wave: 0.6 },
      ];
      ctx.lineCap = 'round';
      for (let wi = 0; wi < wisps.length; wi++) {
        const ws = wisps[wi];
        const endX = ex + d * ws.len * scale + windShift * (0.7 + wi * 0.2);
        const endY = y - ws.lift * scale + drift * ws.wave * 0.45;
        const midX = ex + d * ws.len * 0.48 * scale + windShift * 0.35;
        const midY = y - ws.lift * 0.25 * scale + Math.sin(time * 2.8 + e.phase + wi * 1.9) * 1.6 * scale * motion;

        const wg = ctx.createLinearGradient(ex, y, endX, endY);
        wg.addColorStop(0, `rgba(246, 240, 208, ${ws.op * a})`);
        wg.addColorStop(0.45, `rgba(212, 202, 158, ${ws.op * 0.52 * a})`);
        wg.addColorStop(1, 'rgba(176, 184, 158, 0)');
        ctx.strokeStyle = wg;
        ctx.lineWidth = Math.max(0.8, ws.w * scale);
        ctx.beginPath();
        ctx.moveTo(ex - d * 1.5 * scale, y + 0.8 * scale);
        ctx.quadraticCurveTo(midX, midY, endX, endY);
        ctx.stroke();
      }

      // Narrow, cold, tilted predatory eye slit nestled tightly inside the shadowed socket
      ctx.fillStyle = `rgba(252, 249, 232, ${0.94 * a})`;
      ctx.beginPath();
      ctx.moveTo(ex - d * 3.8 * scale, y + 1.5 * scale);
      ctx.quadraticCurveTo(ex + d * 0.8 * scale, y - 1.2 * scale, ex + d * 5.6 * scale, y - 1.9 * scale);
      ctx.quadraticCurveTo(ex + d * 0.4 * scale, y + 1.4 * scale, ex - d * 3.8 * scale, y + 1.5 * scale);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  private drawStars(T: { sc: number; ox: number; oy: number; dw: number; dh: number }, intensity: number, time: number, motion: number): void {
    const ctx = this.ctx;
    ctx.save();
    for (const s of NIGHT_STARS) {
      const sx = T.ox + s.x * T.dw;
      const sy = T.oy + s.y * T.dh;
      if (sx < -10 || sx > this.width + 10 || sy < -10 || sy > this.height + 10) continue;
      const tw = motion ? 0.42 + 0.58 * (0.5 + 0.5 * Math.sin(time * s.speed + s.phase)) : 0.85;
      const a = intensity * tw;
      const r = s.r * Math.max(0.8, T.sc * 1.55);

      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 4.5);
      g.addColorStop(0, `rgba(255, 250, 232, ${0.72 * a})`);
      g.addColorStop(0.4, `rgba(210, 224, 245, ${0.22 * a})`);
      g.addColorStop(1, 'rgba(210, 224, 245, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx, sy, r * 4.5, 0, Math.PI * 2);
      ctx.fill();

      if (s.cross) {
        ctx.strokeStyle = `rgba(255, 252, 236, ${0.55 * a})`;
        ctx.lineWidth = 0.75;
        const arm = r * 3.2;
        ctx.beginPath();
        ctx.moveTo(sx - arm, sy);
        ctx.lineTo(sx + arm, sy);
        ctx.moveTo(sx, sy - arm);
        ctx.lineTo(sx, sy + arm);
        ctx.stroke();
      }

      ctx.fillStyle = `rgba(255, 253, 242, ${0.95 * a})`;
      ctx.beginPath();
      ctx.arc(sx, sy, r * 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawMist(
    T: { ox: number; oy: number; dw: number; dh: number },
    layer: 'back' | 'front',
    night: number,
    dt: number,
    wind: number,
    motion: number,
  ): void {
    const ctx = this.ctx;
    ctx.save();
    for (const m of this.mist) {
      if (m.layer !== layer) continue;
      m.x += m.speed * (0.7 + wind * 0.55) * dt * motion;
      if (m.x < -m.w - 0.15) m.x = 1.15;
      const mx = T.ox + m.x * T.dw;
      const my = T.oy + m.y * T.dh;
      const mw = m.w * T.dw;
      const mh = m.h * T.dh;
      const cx = mx + mw * 0.5;
      const mg = ctx.createRadialGradient(cx, my, mh * 0.15, cx, my, mw * 0.55);
      const dayA = m.alpha * (1 - night);
      const nitA = m.alpha * 0.58 * night;
      if (dayA > 0.005) {
        mg.addColorStop(0, `rgba(246, 239, 224, ${dayA * 1.45})`);
        mg.addColorStop(1, 'rgba(246, 239, 224, 0)');
      } else {
        mg.addColorStop(0, `rgba(148, 168, 194, ${nitA})`);
        mg.addColorStop(1, 'rgba(148, 168, 194, 0)');
      }
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.ellipse(cx, my, mw * 0.58, mh, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawWindStreaks(
    T: { sc: number; ox: number; oy: number; dw: number; dh: number },
    layer: 'back' | 'front',
    night: number,
    time: number,
    dt: number,
    wind: number,
    motion: number,
  ): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.lineCap = 'round';
    for (const s of this.streaks) {
      if (s.layer !== layer) continue;
      s.x += s.speed * (0.65 + wind * 0.65) * dt * motion;
      if (s.x < -s.len - 0.12) s.x = 1.12;
      const edgeFade = Math.max(0, Math.min(1, Math.min((s.x + s.len) * 3.5, (1.08 - s.x) * 3.5)));
      const a = edgeFade * (layer === 'front' ? 0.18 : 0.24) * (0.6 + wind * 0.45);
      if (a <= 0.01) continue;

      const x0 = T.ox + s.x * T.dw;
      const x1 = x0 + s.len * T.dw;
      const yBase = T.oy + s.y * T.dh;
      const wave = Math.sin(time * 2.0 + s.phase) * s.amp * T.dh;
      const col = night > 0.5 ? '196, 212, 230' : '92, 82, 68';
      const grad = ctx.createLinearGradient(x0, yBase, x1, yBase);
      grad.addColorStop(0, `rgba(${col}, 0)`);
      grad.addColorStop(0.35, `rgba(${col}, ${a})`);
      grad.addColorStop(0.75, `rgba(${col}, ${a * 0.75})`);
      grad.addColorStop(1, `rgba(${col}, 0)`);

      ctx.strokeStyle = grad;
      ctx.lineWidth = (layer === 'front' ? 1.5 : 1.15) * Math.max(0.7, T.sc * 1.4);
      ctx.beginPath();
      ctx.moveTo(x0, yBase + wave);
      ctx.bezierCurveTo(
        x0 + (x1 - x0) * 0.33,
        yBase - wave * 1.3,
        x0 + (x1 - x0) * 0.66,
        yBase + wave * 1.1,
        x1,
        yBase - wave * 0.4,
      );
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawGrass(T: { sc: number; ox: number; oy: number; dw: number; dh: number }, night: number, time: number, wind: number, motion: number): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = night > 0.5 ? 'rgba(26, 33, 44, 0.72)' : 'rgba(54, 48, 38, 0.52)';
    for (const g of LEDGE_GRASS) {
      const gx = T.ox + g.x * T.dw;
      const gy = T.oy + g.y * T.dh;
      for (let i = 0; i < g.blades; i++) {
        const spread = (i - (g.blades - 1) * 0.5) * 4.5 * T.sc;
        const bh = g.h * (0.72 + (i % 3) * 0.16) * T.sc;
        const sway = motion ? (Math.sin(time * 2.8 + i * 0.9 + g.x * 12) * 3.8 + (wind - 0.55) * 8.5) * T.sc : 0;
        const bend = g.lean * bh * 0.65 - sway;
        ctx.lineWidth = Math.max(0.9, 1.35 * T.sc);
        ctx.beginPath();
        ctx.moveTo(gx + spread, gy);
        ctx.quadraticCurveTo(gx + spread + bend * 0.45, gy - bh * 0.55, gx + spread + bend, gy - bh);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}
