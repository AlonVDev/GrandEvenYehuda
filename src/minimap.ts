// Mini-map (small, round, north up) and big map (M key, tap, gamepad Select). Our own data only.
// Layers stack inside one container: a background slot (empty now; a GovMap JS API map later),
// then a transparent canvas with our layer on top.
import { OVERVIEW_MPP } from './world/bake.ts';
import type { World } from './world/tiles.ts';
import type { MapLabel, TileEntry } from './world/types.ts';

/** A map layer that follows the view. Data frame: x east, y north, meters; mpp = meters per CSS pixel. */
export interface MapLayer {
  mount(el: HTMLElement): void;
  setView(cx: number, cy: number, mpp: number, w: number, h: number): void;
}

/** Placeholder for a background map. shortcut: empty until the GovMap tokens arrive; then mount govmap.createMap
 * here and convert our local frame to ITM (EPSG:2039) in setView. */
export const noBackground: MapLayer = { mount() {}, setView() {} };

const SMALL_MPP = 1.6;

export class MiniMap {
  big = false;
  /** Debug teleport: called with a data-frame point when the big map is clicked without dragging. */
  onPick: ((x: number, y: number) => void) | null = null;
  private canvas = document.createElement('canvas');
  private g = this.canvas.getContext('2d')!;
  private bg: HTMLElement;
  private dirty = true;
  private since = 0;
  private view = { cx: 0, cy: 0, mpp: SMALL_MPP };
  private player = { x: 0, y: 0, heading: 0 };
  private bigMpp = 3;
  private panned = false;

  constructor(private root: HTMLElement, private world: World, private background: MapLayer = noBackground) {
    this.bg = root.querySelector('.map-bg')!;
    root.querySelector('.map-canvas-slot')!.append(this.canvas);
    background.mount(this.bg);
    world.onMapChange = () => (this.dirty = true);
    root.querySelector('.map-close')!.addEventListener('click', (e) => { e.stopPropagation(); this.toggle(false); });
    root.querySelector('.map-zoom-in')!.addEventListener('click', (e) => { e.stopPropagation(); this.zoom(1 / 1.5); });
    root.querySelector('.map-zoom-out')!.addEventListener('click', (e) => { e.stopPropagation(); this.zoom(1.5); });
    this.canvas.addEventListener('wheel', (e) => { if (this.big) { e.preventDefault(); this.zoom(e.deltaY > 0 ? 1.25 : 0.8); } }, { passive: false });
    let down: { x: number; y: number; cx: number; cy: number; moved: boolean } | null = null;
    this.canvas.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (!this.big) return this.toggle(true);
      down = { x: e.clientX, y: e.clientY, cx: this.view.cx, cy: this.view.cy, moved: false };
      this.canvas.setPointerCapture(e.pointerId);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (!down) return;
      const dx = e.clientX - down.x, dy = e.clientY - down.y;
      if (Math.hypot(dx, dy) > 6) down.moved = true;
      if (!down.moved) return;
      this.panned = true;
      // Pan no further than the play area plus its decor strip.
      const [x0, y0, x1, y1] = this.world.index.playarea.bounds, m = this.world.index.playarea.ring_m;
      this.view.cx = Math.min(x1 + m, Math.max(x0 - m, down.cx - dx * this.view.mpp));
      this.view.cy = Math.min(y1 + m, Math.max(y0 - m, down.cy + dy * this.view.mpp));
      this.dirty = true;
    });
    this.canvas.addEventListener('pointerup', (e) => {
      if (down && !down.moved) {
        const r = this.canvas.getBoundingClientRect();
        const x = this.view.cx + (e.clientX - r.left - r.width / 2) * this.view.mpp, y = this.view.cy - (e.clientY - r.top - r.height / 2) * this.view.mpp;
        if (this.onPick) { this.onPick(x, y); this.toggle(false); }
        else { this.view.cx = x; this.view.cy = y; this.panned = true; this.zoom(1 / 1.5); } // outside debug: centre and zoom in
      }
      down = null;
    });
  }

  /** Called after the big map closes, to take the mouse back for looking around. */
  onClose = () => {};

  // Big-map tiles outside the streamed area: pictures (hi: LRU-capped, lo: all 296 at 16 KB each) and labels.
  private hiCache = new Map<string, ImageBitmap>();
  private loCache = new Map<string, ImageBitmap>();
  private labelCache = new Map<string, MapLabel[]>();
  private inflight = new Set<string>();
  private mapWorker: Worker | null = null;
  private lang: 'he' | 'en' = 'he';
  /** Max 256 px pictures kept for the big map (about 0.25 MB each). */
  hiCap = 120;

  setLang(l: 'he' | 'en') {
    this.lang = l;
    this.mapWorker?.postMessage({ type: 'lang', lang: l });
    this.labelCache.clear();
    this.dirty = true;
  }

  private touchLru(k: string) {
    const img = this.hiCache.get(k);
    if (img) { this.hiCache.delete(k); this.hiCache.set(k, img); }
  }

  private request(want: TileEntry[], size: number) {
    if (!this.mapWorker) {
      this.mapWorker = new Worker(new URL('./world/worker.ts', import.meta.url), { type: 'module' });
      this.mapWorker.postMessage({ type: 'base', base: this.world.base });
      this.mapWorker.postMessage({ type: 'lang', lang: this.lang });
      this.mapWorker.onmessage = (ev) => {
        const m = ev.data;
        if (m.type === 'error') { if (m.entry) this.inflight.delete(`${m.entry.ix},${m.entry.iy},${m.size ?? ''}`); return; }
        if (m.type !== 'mapTile') return;
        const k = `${m.ix},${m.iy}`;
        this.inflight.delete(`${k},${m.size}`);
        const cache = m.size === 256 ? this.hiCache : this.loCache;
        cache.get(k)?.close();
        cache.set(k, m.image);
        this.labelCache.set(k, m.labels);
        while (this.hiCache.size > this.hiCap) { const [old, img] = this.hiCache.entries().next().value!; img.close(); this.hiCache.delete(old); }
        this.dirty = true;
      };
    }
    const { cx, cy } = this.view;
    want.sort((a, b) => Math.hypot(a.ix * 256 + 128 - cx, a.iy * 256 + 128 - cy) - Math.hypot(b.ix * 256 + 128 - cx, b.iy * 256 + 128 - cy));
    for (const e of want) {
      if (this.inflight.size >= 4) { this.dirty = true; break; } // come back on the next redraw
      const k = `${e.ix},${e.iy},${size}`;
      if (this.inflight.has(k)) continue;
      this.inflight.add(k);
      this.mapWorker.postMessage({ type: 'mapTile', entry: e, size });
    }
  }

  toggle(big = !this.big) {
    if (big === this.big) return;
    this.big = big;
    if (big) document.exitPointerLock?.(); // show the cursor so the map can be clicked and dragged
    else this.onClose();
    this.panned = false;
    this.root.classList.toggle('big', big);
    this.dirty = true;
  }

  private zoom(f: number) { this.bigMpp = Math.min(16, Math.max(0.4, this.bigMpp * f)); this.dirty = true; }

  /** Player in the data frame; heading = player model rotation.y. Redraws at most `hz` times a second, only when needed. */
  update(dt: number, x: number, y: number, heading: number, hz: number) {
    const p = this.player;
    if (Math.hypot(x - p.x, y - p.y) > 0.5 || Math.abs(heading - p.heading) > 0.03) { Object.assign(p, { x, y, heading }); this.dirty = true; }
    this.since += dt;
    if (!this.dirty || this.since < 1 / hz) return;
    this.since = 0; this.dirty = false;
    this.draw();
  }

  private draw() {
    const { canvas: cv, g, world } = this;
    const r = cv.getBoundingClientRect(), dpr = Math.min(devicePixelRatio, 2);
    const w = Math.round(r.width), h = Math.round(r.height);
    if (!w || !h) return;
    if (cv.width !== w * dpr || cv.height !== h * dpr) { cv.width = w * dpr; cv.height = h * dpr; }
    const v = this.view;
    if (!this.big || !this.panned) { v.cx = this.player.x; v.cy = this.player.y; }
    v.mpp = this.big ? this.bigMpp : SMALL_MPP;
    this.background.setView(v.cx, v.cy, v.mpp, w, h);
    const sx = (x: number) => (x - v.cx) / v.mpp + w / 2, sy = (y: number) => (v.cy - y) / v.mpp + h / 2;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = '#d9d3c0'; g.fillRect(0, 0, w, h);
    const ov = world.overview;
    if (ov && this.big) {
      g.imageSmoothingEnabled = true;
      g.drawImage(ov.image, sx(ov.x0), sy(ov.y1), (ov.image.width * OVERVIEW_MPP) / v.mpp, (ov.image.height * OVERVIEW_MPP) / v.mpp);
    }
    const size = 256 / v.mpp, onScreen = (ix: number, iy: number) => {
      const x = sx(ix * 256), y = sy((iy + 1) * 256);
      return x < w && y < h && x + size > 0 && y + size > 0;
    };
    if (!this.big) {
      // Small map: the player's surroundings are always loaded, so the streamed tiles' pictures are enough.
      for (const { mesh: m } of world.loaded.values()) if (onScreen(m.ix, m.iy)) g.drawImage(m.map.image, sx(m.ix * 256), sy((m.iy + 1) * 256), size, size);
    } else {
      // Big map: every tile in town. Loaded tiles reuse their picture; others come from the map worker
      // (no meshing) at 256 px when zoomed in, 64 px when zoomed out.
      const hi = v.mpp <= 2, labels: MapLabel[] = [], want: TileEntry[] = [];
      for (const e of world.entries.values()) {
        if (!onScreen(e.ix, e.iy)) continue;
        const k = `${e.ix},${e.iy}`, live = world.loaded.get(k)?.mesh.map;
        const hiImg = live?.image ?? this.hiCache.get(k), loImg = this.loCache.get(k);
        const img = hi ? hiImg ?? loImg : loImg ?? hiImg;
        if (hi && !live) this.touchLru(k);
        if (img) g.drawImage(img, sx(e.ix * 256), sy((e.iy + 1) * 256), size, size);
        const lab = live?.labels ?? this.labelCache.get(k);
        if (lab) labels.push(...lab);
        if (!(hi ? hiImg : loImg) || !lab) want.push(e);
      }
      this.request(want, hi ? 256 : 64);
      this.labels(labels, sx, sy, w, h);
    }
    this.outline(sx, sy, w, h);
    // Player arrow: rotation.y points along (sin r, cos r) on screen (y down = south).
    g.save();
    g.translate(sx(this.player.x), sy(this.player.y));
    g.rotate(Math.PI - this.player.heading);
    g.beginPath(); g.moveTo(0, -9); g.lineTo(6.5, 7); g.lineTo(0, 3.5); g.lineTo(-6.5, 7); g.closePath();
    g.fillStyle = '#e0301e'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); g.fill();
    g.restore();
  }

  /** Grey wash outside the play area and its outline. */
  private outline(sx: (x: number) => number, sy: (y: number) => number, w: number, h: number) {
    const g = this.g, poly = this.world.index.playarea.polygon;
    g.beginPath();
    g.rect(0, 0, w, h);
    poly.forEach(([x, y], i) => (i ? g.lineTo : g.moveTo).call(g, sx(x), sy(y)));
    g.closePath();
    g.fillStyle = '#5a5a5a55'; g.fill('evenodd');
    g.beginPath();
    poly.forEach(([x, y], i) => (i ? g.lineTo : g.moveTo).call(g, sx(x), sy(y)));
    g.closePath();
    g.strokeStyle = '#7a1f1f'; g.lineWidth = this.big ? 2.5 : 2; g.setLineDash([8, 5]); g.stroke(); g.setLineDash([]);
  }

  private labels(list: MapLabel[], sx: (x: number) => number, sy: (y: number) => number, w: number, h: number) {
    const g = this.g, mpp = this.view.mpp, placed: number[][] = [];
    const seen = new Map<string, [number, number][]>(); // street name -> where it is already written
    const free = (x: number, y: number, hw: number, hh: number) => {
      if (x < -hw || y < -hh || x > w + hw || y > h + hh) return false;
      if (placed.some(([a, b, c, d]) => x - hw < c && x + hw > a && y - hh < d && y + hh > b)) return false;
      placed.push([x - hw, y - hh, x + hw, y + hh]);
      return true;
    };
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    const order = { poi: 0, street: 1, house: 2 } as const;
    for (const l of [...list].sort((a, b) => order[a.kind] - order[b.kind])) {
      if ((l.kind === 'house' && mpp > 1.2) || (l.kind === 'poi' && mpp > 3) || (l.kind === 'street' && mpp > 5)) continue;
      const x = sx(l.x), y = sy(l.y);
      g.font = l.kind === 'house' ? '10px system-ui, sans-serif' : `${l.kind === 'poi' ? 'bold ' : ''}12px system-ui, "Arial Hebrew", sans-serif`;
      g.direction = /[֐-׿]/.test(l.text) ? 'rtl' : 'ltr';
      const tw = g.measureText(l.text).width / 2 + 2;
      const same = l.kind === 'street' ? seen.get(l.text) ?? [] : [];
      if (same.some(([px, py]) => Math.hypot(px - x, py - y) < 160)) continue;
      if (!free(x, y, l.kind === 'street' ? tw * 0.6 : tw, 8)) continue;
      if (l.kind === 'street') seen.set(l.text, [...same, [x, y]]);
      g.save();
      g.translate(x, y);
      if (l.angle != null) { let a = -l.angle; if (a > Math.PI / 2) a -= Math.PI; if (a < -Math.PI / 2) a += Math.PI; g.rotate(a); }
      if (l.kind === 'poi') { g.fillStyle = '#1f4e8c'; g.beginPath(); g.arc(0, -9, 3, 0, 6.3); g.fill(); }
      g.strokeStyle = '#ffffffd0'; g.lineWidth = 3; g.strokeText(l.text, 0, 0);
      g.fillStyle = l.kind === 'house' ? '#555' : l.kind === 'poi' ? '#1f4e8c' : '#222';
      g.fillText(l.text, 0, 0);
      g.restore();
    }
  }
}
