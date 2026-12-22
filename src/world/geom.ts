// Pure geometry helpers shared by the worker and tests. Data frame: x east, y north, z up.
import { Color } from 'three';
import type { XY } from './types.ts';

export const TILE = 256;
export const GRID = 33;
export const STEP = TILE / (GRID - 1);

/** Bilinear terrain height in meters at (x, y) from an n x n cm grid over one tile; clamped to the grid. */
export function heightAt(cm: ArrayLike<number>, x0: number, y0: number, x: number, y: number, n = GRID): number {
  const step = TILE / (n - 1);
  const gx = Math.min(n - 1, Math.max(0, (x - x0) / step));
  const gy = Math.min(n - 1, Math.max(0, (y - y0) / step));
  const i = Math.min(n - 2, Math.floor(gx)), j = Math.min(n - 2, Math.floor(gy));
  const fx = gx - i, fy = gy - j;
  const h = (a: number, b: number) => cm[b * n + a];
  return ((h(i, j) * (1 - fx) + h(i + 1, j) * fx) * (1 - fy) + (h(i, j + 1) * (1 - fx) + h(i + 1, j + 1) * fx) * fy) / 100;
}

/** Height of the drawn ground at (x, y): the terrain mesh has two flat triangles per grid square (split from its
 * south-west to its north-east corner), so it can stand a few centimetres above heightAt() between grid points. */
export function meshHeightAt(cm: ArrayLike<number>, x0: number, y0: number, x: number, y: number, n = GRID): number {
  const step = TILE / (n - 1), gx = Math.min(n - 1, Math.max(0, (x - x0) / step)), gy = Math.min(n - 1, Math.max(0, (y - y0) / step));
  const i = Math.min(n - 2, Math.floor(gx)), j = Math.min(n - 2, Math.floor(gy)), fx = gx - i, fy = gy - j;
  const a = cm[j * n + i], b = cm[j * n + i + 1], c = cm[(j + 1) * n + i], d = cm[(j + 1) * n + i + 1];
  return (fx >= fy ? a + (b - a) * fx + (d - b) * fy : a + (c - a) * fy + (d - c) * fx) / 100;
}

export function signedArea(r: XY[]): number {
  let a = 0;
  for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; }
  return a / 2;
}

export function pointInRing(x: number, y: number, r: XY[]): boolean {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export const inPolygon = (x: number, y: number, ring: XY[], holes?: XY[][]) =>
  pointInRing(x, y, ring) && !(holes ?? []).some((h) => pointInRing(x, y, h));

export function centroid(r: XY[]): XY {
  let x = 0, y = 0;
  for (const p of r) { x += p[0]; y += p[1]; }
  return [x / r.length, y / r.length];
}

/** Squared distance from p to segment ab, and the closest point. */
export function closestOnSegment(px: number, py: number, a: XY, b: XY): { d2: number; x: number; y: number } {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / l2)) : 0;
  const x = a[0] + t * dx, y = a[1] + t * dy;
  return { d2: (px - x) ** 2 + (py - y) ** 2, x, y };
}

/** Minimum-area oriented rectangle (tries each edge direction). u is the long axis. */
export function orientedBox(r: XY[]) {
  let best = { area: Infinity, c: [0, 0] as XY, u: [1, 0] as XY, a: 0, b: 0 };
  for (let i = 0; i < r.length; i++) {
    const p = r[i], q = r[(i + 1) % r.length];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (len < 0.01) continue;
    const ux = (q[0] - p[0]) / len, uy = (q[1] - p[1]) / len;
    let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
    for (const s of r) {
      const du = s[0] * ux + s[1] * uy, dv = -s[0] * uy + s[1] * ux;
      minU = Math.min(minU, du); maxU = Math.max(maxU, du); minV = Math.min(minV, dv); maxV = Math.max(maxV, dv);
    }
    const area = (maxU - minU) * (maxV - minV);
    if (area < best.area) {
      const cu = (minU + maxU) / 2, cv = (minV + maxV) / 2;
      const c: XY = [cu * ux - cv * uy, cu * uy + cv * ux];
      const a = (maxU - minU) / 2, b = (maxV - minV) / 2;
      best = a >= b ? { area, c, u: [ux, uy], a, b } : { area, c, u: [-uy, ux], a: b, b: a };
    }
  }
  return best;
}

/** Deterministic PRNG seeded from a string. */
export function rng(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const colorCache = new Map<string, [number, number, number]>();
/** CSS colour to linear RGB (Three.js working space), cached. */
export function rgb(css: string): [number, number, number] {
  let c = colorCache.get(css);
  if (!c) { const k = new Color(); try { k.setStyle(css); } catch { k.set(0xcccccc); } c = [k.r, k.g, k.b]; colorCache.set(css, c); }
  return c;
}

type V3 = [number, number, number];
/** Non-indexed triangle soup with per-vertex colour. Input in data frame, stored in Three.js frame. */
export class Soup {
  pos: number[] = [];
  col: number[] = [];
  tri(a: V3, b: V3, c: V3, color: [number, number, number]) {
    for (const p of [a, b, c]) { this.pos.push(p[0], p[2], -p[1]); this.col.push(color[0], color[1], color[2]); }
  }
  quad(a: V3, b: V3, c: V3, d: V3, color: [number, number, number]) { this.tri(a, b, c, color); this.tri(a, c, d, color); }
  /** Triangle facing up (+z), whatever the input winding. */
  triUp(a: V3, b: V3, c: V3, color: [number, number, number]) {
    const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (cross >= 0) this.tri(a, b, c, color); else this.tri(a, c, b, color);
  }
  out() { return { pos: new Float32Array(this.pos), color: new Float32Array(this.col) }; }
}
