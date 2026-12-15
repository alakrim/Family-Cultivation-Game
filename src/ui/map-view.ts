// Interactive placeholder Scroll Map renderer strictly consuming `Geography` + `MapProjection`
// and reporting player touch intents as `MapEvent`s (`src/contracts/map.ts`).
//
// Zero simulation logic and zero hidden truth: any county with `knowledge[c] === 0` stays
// shrouded in Uncharted Mist (never showing its name, owner, or veins). Designed behind a clean
// contract so the Map Agent's ATLAS renderer swaps in without changing any screen.

import type { Geography, MapEvent, MapLayer, MapProjection, Mover } from '../contracts/map.ts';
import type { ScrollTheme } from './types.ts';

const VEIN_COLOURS: Record<string, string> = {
  metal: '#b5bcc6',
  wood: '#4d8a5e',
  water: '#4c84b5',
  fire: '#c2503e',
  earth: '#a8844c',
  wind: '#79a89a',
  thunder: '#8667b8',
  ice: '#7bbcd4',
  void: '#675c82',
  light: '#d8bc6c',
};

export interface MapCamera {
  cx: number; // world-space center x
  cy: number; // world-space center y
  zoom: number; // screen px per world unit
}

export class ScrollMapView {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly onEvent: (ev: MapEvent) => void;
  private readonly bgImg: HTMLImageElement;

  private geo: Geography | null = null;
  private projection: MapProjection | null = null;
  private theme: ScrollTheme = 'day';
  private activeLayerId: string | null = null;
  private selectedCounty: number | null = null;

  private width = 0;
  private height = 0;
  private cam: MapCamera = { cx: 100, cy: 100, zoom: 1 };
  private cameraInitialized = false;

  // Pointer pan / pinch state
  private pointers = new Map<number, { x: number; y: number }>();
  private dragStart: { x: number; y: number; cx: number; cy: number; moved: boolean } | null = null;
  private pinchStart: { dist: number; zoom: number } | null = null;
  private lastTapAt = 0;

  constructor(canvas: HTMLCanvasElement, onEvent: (ev: MapEvent) => void, assetBase = './assets') {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not acquire 2D context for map canvas.');
    this.ctx = ctx;
    this.onEvent = onEvent;

    this.bgImg = new Image();
    this.bgImg.decoding = 'async';
    this.bgImg.onload = () => this.draw();
    this.bgImg.src = `${assetBase}/map_scroll_valley.jpg`;

    this.bindInput();
  }

  setState(opts: {
    geo?: Geography | null;
    projection?: MapProjection | null;
    theme?: ScrollTheme;
    activeLayerId?: string | null;
    selectedCounty?: number | null;
  }): void {
    const geoChanged = opts.geo !== undefined && opts.geo !== this.geo;
    if (opts.geo !== undefined) this.geo = opts.geo;
    if (opts.projection !== undefined) this.projection = opts.projection;
    if (opts.theme !== undefined) this.theme = opts.theme;
    if (opts.activeLayerId !== undefined) this.activeLayerId = opts.activeLayerId;
    if (opts.selectedCounty !== undefined) this.selectedCounty = opts.selectedCounty;

    if (geoChanged) {
      this.cameraInitialized = false;
      this.fitToKnown();
    }
    this.draw();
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
    if (!this.cameraInitialized && this.geo) this.fitToKnown();
    this.draw();
  }

  /** Characteristic spacing between adjacent counties in world coordinates (works for both 72x54 placeholder and large ATLAS grids). */
  private countySpacing(): number {
    if (!this.geo || this.geo.counties.length === 0) return 10;
    return Math.sqrt((Math.max(1, this.geo.width) * Math.max(1, this.geo.height)) / this.geo.counties.length);
  }

  /** Center camera cleanly over the viewer's known counties (or whole world if none). */
  fitToKnown(): void {
    if (!this.geo) return;
    if (this.width <= 0 || this.height <= 0) {
      const rect = this.canvas.parentElement?.getBoundingClientRect();
      if (rect && rect.width > 0 && rect.height > 0) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        this.width = rect.width;
        this.height = rect.height;
        this.canvas.width = Math.round(this.width * dpr);
        this.canvas.height = Math.round(this.height * dpr);
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      } else {
        this.cameraInitialized = false;
        return;
      }
    }
    const counties = this.geo.counties;
    const k = this.projection?.knowledge;
    const visible = k ? counties.filter((c) => (k[c.id] ?? 0) >= 1) : counties;
    const list = visible.length > 0 ? visible : counties;
    if (list.length === 0) return;

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const c of list) {
      if (c.x < minX) minX = c.x;
      if (c.x > maxX) maxX = c.x;
      if (c.y < minY) minY = c.y;
      if (c.y > maxY) maxY = c.y;
    }
    const sp = this.countySpacing();
    const pad = sp * 1.1;
    const spanX = Math.max(sp * 3.0, maxX - minX + pad * 2);
    const spanY = Math.max(sp * 3.0, maxY - minY + pad * 2);
    const zoom = Math.min(this.width / spanX, this.height / spanY) * 0.94;
    this.cam = {
      cx: (minX + maxX) * 0.5,
      cy: (minY + maxY) * 0.5,
      zoom: this.clampZoom(zoom),
    };
    this.cameraInitialized = true;
    this.draw();
  }

  focusCounty(countyId: number): void {
    if (!this.geo) return;
    const c = this.geo.counties[countyId];
    if (!c) return;
    this.cam.cx = c.x;
    this.cam.cy = c.y;
    this.cam.zoom = this.clampZoom(Math.max(this.cam.zoom, this.baseZoom() * 2.0));
    this.draw();
    this.emitCameraIdle();
  }

  zoomBy(factor: number): void {
    this.cam.zoom = this.clampZoom(this.cam.zoom * factor);
    this.draw();
    this.emitCameraIdle();
  }

  /** Estimated horizontal scale in traditional `li` for the cartographic scale bar. */
  getScaleBarLi(): { totalLi: number; barPx: number } {
    // Normalize 1 county span ≈ 45 li so the scale bar stays intuitive on any Geography resolution.
    const liPerWorldUnit = 45 / Math.max(1, this.countySpacing());
    const liPerPx = liPerWorldUnit / Math.max(0.05, this.cam.zoom);
    const rawLi = 104 * liPerPx;
    const choices = [15, 30, 60, 90, 120, 180, 240, 360, 600];
    let best = choices[choices.length - 1];
    for (const c of choices) {
      if (c >= rawLi * 0.72) {
        best = c;
        break;
      }
    }
    return { totalLi: best, barPx: Math.max(66, Math.min(156, Math.round(best / Math.max(0.01, liPerPx)))) };
  }

  private baseZoom(): number {
    if (!this.geo) return 1;
    return Math.min(this.width / Math.max(1, this.geo.width), this.height / Math.max(1, this.geo.height));
  }

  private clampZoom(z: number): number {
    const base = this.baseZoom();
    return Math.max(base * 0.80, Math.min(base * 6.5, z));
  }

  private worldToScreen(wx: number, wy: number): [number, number] {
    return [(wx - this.cam.cx) * this.cam.zoom + this.width * 0.5, (wy - this.cam.cy) * this.cam.zoom + this.height * 0.5];
  }

  private emitCameraIdle(): void {
    const rel = this.cam.zoom / Math.max(0.01, this.baseZoom());
    const zoomTier = rel < 1.05 ? 'orbital' : rel < 1.8 ? 'regional' : rel < 3.0 ? 'local' : 'district';
    this.onEvent({ type: 'cameraIdle', zoomTier });
  }

  private bindInput(): void {
    this.canvas.style.touchAction = 'none';

    this.canvas.addEventListener('pointerdown', (e) => {
      this.canvas.setPointerCapture(e.pointerId);
      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      this.pointers.set(e.pointerId, { x, y });

      if (this.pointers.size === 1) {
        this.dragStart = { x, y, cx: this.cam.cx, cy: this.cam.cy, moved: false };
        this.pinchStart = null;
      } else if (this.pointers.size === 2) {
        const pts = [...this.pointers.values()];
        this.pinchStart = { dist: Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1, zoom: this.cam.zoom };
        this.dragStart = null;
      }
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.pointers.has(e.pointerId)) return;
      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      this.pointers.set(e.pointerId, { x, y });

      if (this.pointers.size === 2 && this.pinchStart) {
        const pts = [...this.pointers.values()];
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
        this.cam.zoom = this.clampZoom(this.pinchStart.zoom * (dist / this.pinchStart.dist));
        this.draw();
        return;
      }

      if (this.dragStart) {
        const dx = x - this.dragStart.x;
        const dy = y - this.dragStart.y;
        if (Math.hypot(dx, dy) > 6) this.dragStart.moved = true;
        if (this.dragStart.moved) {
          this.cam.cx = this.dragStart.cx - dx / this.cam.zoom;
          this.cam.cy = this.dragStart.cy - dy / this.cam.zoom;
          this.draw();
        }
      }
    });

    const endPointer = (e: PointerEvent) => {
      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const wasTap = this.dragStart && !this.dragStart.moved && this.pointers.size === 1;
      const wasDrag = this.dragStart?.moved || this.pinchStart !== null;
      this.pointers.delete(e.pointerId);
      if (this.pointers.size === 0) {
        this.dragStart = null;
        this.pinchStart = null;
      }
      if (wasTap) {
        const now = performance.now();
        if (now - this.lastTapAt > 80) {
          this.lastTapAt = now;
          this.handleTap(x, y);
        }
      } else if (wasDrag) {
        this.emitCameraIdle();
      }
    };

    this.canvas.addEventListener('pointerup', endPointer);
    this.canvas.addEventListener('pointercancel', endPointer);

    this.canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.15 : 0.87;
        this.zoomBy(factor);
      },
      { passive: false },
    );
  }

  private moverPos(m: Mover): [number, number] | null {
    if (!this.geo || m.path.length === 0) return null;
    if (m.path.length === 1) {
      const c = this.geo.counties[m.path[0]];
      return c ? this.worldToScreen(c.x, c.y) : null;
    }
    const segs = m.path.length - 1;
    const t = Math.max(0, Math.min(1, m.progress / 1000)) * segs;
    const idx = Math.min(segs - 1, Math.floor(t));
    const frac = t - idx;
    const a = this.geo.counties[m.path[idx]];
    const b = this.geo.counties[m.path[idx + 1]];
    if (!a || !b) return null;
    return this.worldToScreen(a.x + (b.x - a.x) * frac, a.y + (b.y - a.y) * frac);
  }

  private handleTap(sx: number, sy: number): void {
    if (!this.geo || !this.projection) return;

    // 1. Movers first (highest tap precision on travellers)
    for (const m of this.projection.movers) {
      const pos = this.moverPos(m);
      if (pos && Math.hypot(sx - pos[0], sy - pos[1]) <= 18) {
        this.onEvent({ type: 'moverTap', mover: m.id });
        return;
      }
    }

    // 2. Nearest county within touch threshold
    let bestCounty = -1;
    let bestDist = 34;
    for (const c of this.geo.counties) {
      const [cx, cy] = this.worldToScreen(c.x, c.y);
      const d = Math.hypot(sx - cx, sy - cy);
      if (d < bestDist) {
        bestDist = d;
        bestCounty = c.id;
      }
    }
    if (bestCounty >= 0) {
      this.onEvent({ type: 'countyTap', county: bestCounty });
    }
  }

  private layerFillColor(layer: MapLayer, countyId: number): string | null {
    const val = layer.values[countyId];
    if (val === null || val === undefined) return null;
    if (layer.palette === 'categorical') {
      return VEIN_COLOURS[String(val)] ?? '#8d826e';
    }
    const num = Math.max(0, Math.min(100, Number(val)));
    if (layer.palette === 'diverging') {
      if (num < 45) return '#b94842';
      if (num > 55) return '#4f8f4a';
      return '#a89a7e';
    }
    // sequential (0 calm -> 100 rising)
    if (num >= 65) return '#b93d35';
    if (num >= 35) return '#c88c38';
    return '#4d8a68';
  }

  private drawPavilionMarker(x: number, y: number, kind: string, isNight: boolean, accent: string): void {
    const ctx = this.ctx;
    const isMajor = kind === 'sect_gate' || kind === 'city' || kind === 'fortress';
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = isNight ? '#efe7d5' : '#1e1b17';
    ctx.fillStyle = isNight ? 'rgba(20, 24, 32, 0.88)' : 'rgba(248, 243, 232, 0.92)';
    ctx.lineWidth = 1.2;

    // Curved eaves roof
    ctx.beginPath();
    ctx.moveTo(-10, -2.5);
    ctx.quadraticCurveTo(0, -9, 10, -2.5);
    ctx.lineTo(7.5, -1.5);
    ctx.lineTo(-7.5, -1.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (isMajor) {
      ctx.beginPath();
      ctx.moveTo(-6.5, -7.5);
      ctx.quadraticCurveTo(0, -12, 6.5, -7.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.moveTo(-5, -1.5);
    ctx.lineTo(-5, 3);
    ctx.moveTo(0, -1.5);
    ctx.lineTo(0, 3);
    ctx.moveTo(5, -1.5);
    ctx.lineTo(5, 3);
    ctx.moveTo(-7.5, 3);
    ctx.lineTo(7.5, 3);
    ctx.stroke();

    // Small faction colour crest dot under eaves
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(0, -4.5, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  draw(): void {
    if (this.width <= 0 || this.height <= 0) return;
    const ctx = this.ctx;
    const isNight = this.theme === 'night';

    ctx.fillStyle = isNight ? '#13171f' : '#e8dec8';
    ctx.fillRect(0, 0, this.width, this.height);

    // Painted shan-shui scroll valley terrain underneath
    if (this.bgImg.complete && this.bgImg.naturalWidth > 0) {
      const scale = Math.max(this.width / this.bgImg.naturalWidth, this.height / this.bgImg.naturalHeight);
      const dw = this.bgImg.naturalWidth * scale;
      const dh = this.bgImg.naturalHeight * scale;
      const dx = (this.width - dw) * 0.5;
      const dy = (this.height - dh) * 0.5;
      ctx.save();
      if (!isNight) {
        ctx.filter = 'sepia(0.38) brightness(1.36) contrast(0.84) saturate(0.75)';
        ctx.globalAlpha = 0.62;
      } else {
        ctx.globalAlpha = 0.82;
      }
      ctx.drawImage(this.bgImg, dx, dy, dw, dh);
      ctx.restore();
    }

    if (!this.geo || !this.projection) return;
    const geo = this.geo;
    const proj = this.projection;
    const factionMap = new Map(proj.factions.map((f) => [f.id, f]));
    const settlementMap = new Map(proj.settlements.map((s) => [s.county, s]));
    const activeLayer = this.activeLayerId ? proj.layers.find((l) => l.id === this.activeLayerId) ?? null : null;

    // 1. Edges between counties (ONLY drawn where at least one endpoint is known >= 1 and neither is 0)
    for (const edge of geo.edges) {
      const ka = proj.knowledge[edge.a] ?? 0;
      const kb = proj.knowledge[edge.b] ?? 0;
      const minK = Math.min(ka, kb);
      if (minK === 0) continue;
      const ca = geo.counties[edge.a];
      const cb = geo.counties[edge.b];
      if (!ca || !cb) continue;
      const [ax, ay] = this.worldToScreen(ca.x, ca.y);
      const [bx, by] = this.worldToScreen(cb.x, cb.y);

      ctx.save();
      if (edge.kind === 'sea') {
        ctx.strokeStyle = isNight ? 'rgba(122, 168, 206, 0.34)' : 'rgba(54, 96, 130, 0.34)';
        ctx.setLineDash([2, 4]);
      } else if (edge.kind === 'river') {
        ctx.strokeStyle = isNight ? 'rgba(130, 184, 212, 0.44)' : 'rgba(64, 114, 140, 0.42)';
      } else if (edge.kind === 'pass') {
        ctx.strokeStyle = isNight ? 'rgba(218, 194, 140, 0.34)' : 'rgba(92, 68, 42, 0.36)';
        ctx.setLineDash([5, 3]);
      } else {
        ctx.strokeStyle = isNight ? 'rgba(226, 210, 174, 0.28)' : 'rgba(56, 46, 32, 0.28)';
        if (minK === 1) ctx.setLineDash([4, 4]);
      }
      ctx.lineWidth = minK >= 2 ? 1.5 : 1.0;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Counties: soft territory/layer wash + Fog of Knowledge mist clouds + architectural markers
    const nodeR = Math.max(16, Math.min(44, this.countySpacing() * this.cam.zoom * 0.42));
    const placedLabels: { x0: number; y0: number; x1: number; y1: number }[] = [];
    const labelCandidates: { cx: number; cy: number; label: string; k: number; selected: boolean }[] = [];

    for (const c of geo.counties) {
      const [cx, cy] = this.worldToScreen(c.x, c.y);
      if (cx < -80 || cx > this.width + 80 || cy < -80 || cy > this.height + 80) continue;

      const k = proj.knowledge[c.id] ?? 0;
      const selected = this.selectedCounty === c.id;
      const ownerId = proj.owners[c.id];
      const faction = ownerId !== null && ownerId !== undefined ? factionMap.get(ownerId) ?? null : null;
      const settlement = settlementMap.get(c.id) ?? null;

      if (k === 0) {
        // Fog of Knowledge: soft atmospheric ink mist — NEVER leak county name or owner!
        const fog = ctx.createRadialGradient(cx, cy, 2, cx, cy, nodeR * 1.35);
        fog.addColorStop(0, isNight ? 'rgba(14, 18, 26, 0.56)' : 'rgba(232, 224, 206, 0.66)');
        fog.addColorStop(0.65, isNight ? 'rgba(18, 22, 32, 0.28)' : 'rgba(236, 228, 212, 0.34)');
        fog.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = fog;
        ctx.beginPath();
        ctx.arc(cx, cy, nodeR * 1.35, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = isNight ? 'rgba(218, 204, 174, 0.12)' : 'rgba(60, 52, 40, 0.14)';
        ctx.setLineDash([3, 4]);
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.arc(cx, cy, nodeR * 0.44, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        continue;
      }

      // Known / Rumoured / Watched territory wash
      let fillHex: string | null = null;
      if (activeLayer) {
        fillHex = this.layerFillColor(activeLayer, c.id);
      } else if (faction) {
        fillHex = faction.colour;
      }

      if (fillHex) {
        ctx.save();
        ctx.globalAlpha = k === 1 ? 0.15 : k === 2 ? 0.24 : 0.32;
        ctx.fillStyle = fillHex;
        ctx.beginPath();
        ctx.arc(cx, cy, nodeR * 1.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // County ring
      ctx.save();
      ctx.strokeStyle = selected
        ? '#d4b678'
        : fillHex ?? (isNight ? 'rgba(220, 210, 188, 0.35)' : 'rgba(54, 46, 36, 0.32)');
      ctx.lineWidth = selected ? 2.4 : k === 3 ? 1.5 : 1.0;
      if (k === 1) ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(cx, cy, nodeR * 0.72, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Architectural pavilion icon for settlements
      const crest = fillHex ?? (isNight ? '#c8b896' : '#584e3e');
      if (settlement) {
        this.drawPavilionMarker(cx, cy - 3, settlement.kind, isNight, crest);
        labelCandidates.push({ cx, cy, label: settlement.name, k, selected });
      }
    }

    // Draw crisp settlement pill plaques sorted by priority (selected -> watched -> known -> rumoured) with zero overlap!
    labelCandidates.sort((a, b) => Number(b.selected) - Number(a.selected) || b.k - a.k);
    for (const item of labelCandidates) {
      ctx.save();
      ctx.font = `${item.selected || item.k === 3 ? '600 ' : ''}11px "Noto Serif SC", Georgia, serif`;
      const tw = ctx.measureText(item.label).width;
      const pw = tw + 14;
      const ph = 17;
      const x0 = item.cx - pw * 0.5;
      const y0 = item.cy + 11 - ph * 0.5;
      const box = { x0: x0 - 3, y0: y0 - 2, x1: x0 + pw + 3, y1: y0 + ph + 2 };

      const collides =
        !item.selected &&
        placedLabels.some((p) => !(box.x1 < p.x0 || box.x0 > p.x1 || box.y1 < p.y0 || box.y0 > p.y1));
      if (collides) {
        ctx.restore();
        continue;
      }
      placedLabels.push(box);

      ctx.fillStyle = isNight ? 'rgba(18, 22, 30, 0.90)' : 'rgba(248, 243, 232, 0.93)';
      ctx.strokeStyle = item.selected
        ? '#d4b678'
        : isNight
          ? 'rgba(226, 212, 180, 0.28)'
          : 'rgba(58, 48, 34, 0.26)';
      ctx.lineWidth = item.selected ? 1.4 : 0.9;
      ctx.beginPath();
      ctx.roundRect(x0, y0, pw, ph, 8.5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isNight ? '#efe7d5' : '#1e1b17';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(item.label, item.cx, y0 + ph * 0.5 + 0.5);
      ctx.restore();
    }

    // 3. Omens (visible great events & clashes from `projection.omens`)
    for (const o of proj.omens) {
      const c = geo.counties[o.county];
      if (!c) continue;
      const [ox, oy] = this.worldToScreen(c.x, c.y);
      const col = o.kind === 'battle' ? '#b93d35' : o.kind === 'death_of_a_great' ? '#9e7ab8' : '#d4b678';
      ctx.save();
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(ox, oy - 4, nodeR * 0.92 + o.intensity * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(ox + nodeR * 0.62, oy - nodeR * 0.55, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 4. Travellers on the road (`projection.movers`)
    for (const m of proj.movers) {
      const pos = this.moverPos(m);
      if (!pos) continue;
      const [mx, my] = pos;
      const f = m.faction !== null ? factionMap.get(m.faction) ?? null : null;
      const col = f?.colour ?? '#d4b678';

      // Draw mover's path softly
      if (m.path.length > 1) {
        ctx.save();
        ctx.strokeStyle = col;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 2;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        for (let i = 0; i < m.path.length; i++) {
          const pc = geo.counties[m.path[i]];
          if (!pc) continue;
          const [px, py] = this.worldToScreen(pc.x, pc.y);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
        ctx.restore();
      }

      // Traveller diamond token
      ctx.save();
      ctx.translate(mx, my);
      ctx.fillStyle = col;
      ctx.strokeStyle = isNight ? '#efe7d5' : '#1e1b17';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, -6.5);
      ctx.lineTo(5.5, 0);
      ctx.lineTo(0, 6.5);
      ctx.lineTo(-5.5, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }
}
