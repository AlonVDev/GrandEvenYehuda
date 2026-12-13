// Mini-map (small, round, north up) and big map (M key, tap, gamepad Select). Our own data only.
// Layers stack inside one container: a background slot (empty now; a GovMap JS API map later),
// then a transparent canvas with our layer on top.
import { OVERVIEW_MPP } from './world/bake.ts';
import type { World } from './world/tiles.ts';
import type { MapLabel } from './world/types.ts';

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
      this.view.cx = down.cx - dx * this.view.mpp; this.view.cy = down.cy + dy * this.view.mpp;
      this.dirty = true;
    });
    this.canvas.addEventListener('pointerup', (e) => {
      if (down && !down.moved && this.onPick) {
        const r = this.canvas.getBoundingClientRect();
        this.onPick(this.view.cx + (e.clientX - r.left - r.width / 2) * this.view.mpp, this.view.cy - (e.clientY - r.top - r.height / 2) * this.view.mpp);
        this.toggle(false);
      }
      down = null;
    });
  }

  toggle(big = !this.big) {
    this.big = big;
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
    const size = 256 / v.mpp;
    const visible = [...world.loaded.values()].filter(({ mesh: m }) => {
      const x = sx(m.ix * 256), y = sy((m.iy + 1) * 256);
      return x < w && y < h && x + size > 0 && y + size > 0;
    });
    for (const { mesh: m } of visible) g.drawImage(m.map.image, sx(m.ix * 256), sy((m.iy + 1) * 256), size, size);
    if (this.big) this.labels(visible.flatMap((t) => t.mesh.map.labels), sx, sy, w, h);
    // Player arrow: rotation.y points along (sin r, cos r) on screen (y down = south).
    g.save();
    g.translate(sx(this.player.x), sy(this.player.y));
    g.rotate(Math.PI - this.player.heading);
    g.beginPath(); g.moveTo(0, -9); g.lineTo(6.5, 7); g.lineTo(0, 3.5); g.lineTo(-6.5, 7); g.closePath();
    g.fillStyle = '#e0301e'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); g.fill();
    g.restore();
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
