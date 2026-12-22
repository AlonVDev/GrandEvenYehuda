// Roof extras read by eye from the aerial (tile field `roof_extras`, data/scripts/add_roof_extras.py): solar (PV) panels,
// solar water heaters, pergolas and roof rooms. Only the kind is known, not the exact spot, so the layout is a rule:
// rows along the building's own axes on flat roofs, flat on the south-most slope of tiled ones. Pure.
import { orientedBox, pointInRing, rgb, signedArea } from '../geom.ts';
import type { XY } from '../types.ts';
import type { BSoup, Paint, V3 } from './bsoup.ts';

export type RoofExtra = 'panels' | 'solar_heater' | 'pergola' | 'roof_room';
/** Layer number of the PV panels: no texture, the building shader paints modules, frames and cells (material.ts). */
export const PV_LAYER = 30;
/** One module with its share of the gap, metres: across the row, along the slope. */
export const PV_W = 1.13, PV_L = 1.74;

/** A rectangle of a pitched roof (generate.ts rectangles). */
export interface Rect { c: XY; u: XY; a: number; b: number }
/** One roof plane: middle of its eave line, direction up the slope and along the eave, half width at the eave and at
 * the top, horizontal run and rise. */
export interface Slope { o: XY; up: XY; e: XY; w0: number; w1: number; run: number; rise: number; z: number; rect: number }
type Spot = { x: number; y: number; r: number };

const pvPaint: Paint = { col: [1, 1, 1], layer: PV_LAYER };
const back: Paint = { col: rgb('#9a9ea2'), layer: 0 };
const south = (d: XY) => -d[1]; // 1 = the direction points south

/** The planes of the hipped, gabled or shed roof over each rectangle (rectRoof in generate.ts). */
export function slopesOf(rects: Rect[], form: string, eave: number, height: (half: number) => number): Slope[] {
  const out: Slope[] = [];
  rects.forEach((r, i) => {
    const { c, u, a, b } = r, v: XY = [-u[1], u[0]], h = height(b);
    const at = (d: XY, k: number): XY => [c[0] - d[0] * k, c[1] - d[1] * k], neg = (d: XY): XY => [-d[0], -d[1]];
    const add = (up: XY, half: number, w0: number, w1: number, run: number) => out.push({ o: at(up, half), up, e: [up[1], -up[0]], w0, w1, run, rise: h, z: eave, rect: i });
    if (form === 'shed') { add(v, b, a, a, 2 * b); return; }
    const top = form === 'gabled' ? a : Math.max(a - b, 0);
    add(v, b, a, top, b); add(neg(v), b, a, top, b);
    if (form !== 'gabled') { add(u, a, b, 0, a - top); add(neg(u), a, b, 0, a - top); }
  });
  return out;
}

/** Height of a rectangle's roof over (x, y), or -Infinity outside it: a taller neighbour hides what lies below. */
function roofAt(r: Rect, form: string, eave: number, h: number, x: number, y: number): number {
  const dx = x - r.c[0], dy = y - r.c[1], s = dx * r.u[0] + dy * r.u[1], t = -dx * r.u[1] + dy * r.u[0];
  if (Math.abs(s) > r.a || Math.abs(t) > r.b) return -Infinity;
  if (form === 'shed') return eave + (h * (t + r.b)) / (2 * r.b);
  const side = 1 - Math.abs(t) / r.b, end = form === 'gabled' ? 1 : (r.a - Math.abs(s)) / r.b;
  return eave + h * Math.min(side, end);
}

/** Panels and a water heater lying on the south-most slope of a pitched roof; a second slope only when the first is
 * too small for eight modules. */
export function slopeExtras(s: BSoup, ex: RoofExtra[], rects: Rect[], form: string, eave: number, height: (half: number) => number) {
  if (!ex.includes('panels') && !ex.includes('solar_heater')) return;
  const slopes = slopesOf(rects, form, eave, height).filter((q) => q.run > 1.6 && q.w0 > 1.2)
    .sort((p, q) => Math.round(4 * (south([-q.up[0], -q.up[1]]) - south([-p.up[0], -p.up[1]]))) || (q.w0 + q.w1) * q.run - (p.w0 + p.w1) * p.run);
  let heater = ex.includes('solar_heater'), left = ex.includes('panels') ? 30 : 0, laid = 0;
  for (const q of slopes) {
    const k = Math.hypot(1, q.rise / q.run), step = PV_L / k; // horizontal length of one module lying on the slope
    const n: V3 = [-q.up[0] * q.rise / q.run / k, -q.up[1] * q.rise / q.run / k, 1 / k];
    const at = (e: number, t: number, off: number): V3 => [q.o[0] + q.e[0] * e + q.up[0] * t + n[0] * off, q.o[1] + q.e[1] * e + q.up[1] * t + n[1] * off, q.z + (q.rise * t) / q.run + n[2] * off];
    const free = (e: number, t: number) => { const p = at(e, t, 0); return !rects.some((r, i) => i !== q.rect && roofAt(r, form, eave, height(r.b), p[0], p[1]) > p[2] - 0.05); };
    const half = (t: number) => q.w0 + ((q.w1 - q.w0) * t) / q.run - 0.35;
    const lay = (e0: number, e1: number, t0: number, t1: number) => {
      const c = [at(e0, t0, 0.1), at(e1, t0, 0.1), at(e1, t1, 0.1), at(e0, t1, 0.1)], w = e1 - e0, l = (t1 - t0) * k;
      s.quad(c[0], c[1], c[2], c[3], [0, 0], [w, 0], [w, l], [0, l], pvPaint);
      const f = [at(e0, t0, 0), at(e1, t0, 0), at(e1, t1, 0), at(e0, t1, 0)]; // thin sides, so it doesn't float
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; if (i !== 2) s.quad(f[i], f[j], c[j], c[i], [0, 0], [1, 0], [1, 0.1], [0, 0.1], back); }
    };
    let top = q.run - 0.35;
    if (heater) {
      // A collector high on the slope, its tank lying across just above it.
      const t1 = top - 0.55, t0 = t1 - 1.9 / k, e = Math.max(0, half(t1) - 1.1) * 0.6;
      if (t0 > 0.2 && half(t1) > 0.75 && [-0.7, 0.7].every((d) => free(e + d, t0) && free(e + d, t1))) {
        heaterPanel(s, [at(e - 0.65, t0, 0.12), at(e + 0.65, t0, 0.12), at(e + 0.65, t1, 0.16), at(e - 0.65, t1, 0.16)]);
        const p = at(e, t1 + 0.32, 0);
        s.box(p[0], p[1], q.e, 0.65, 0.25, p[2], p[2] + 0.55, white, true);
        heater = false; top = t0 - 0.25;
      }
    }
    const rows = Math.floor((top - 0.3) / step), t0 = top - rows * step;
    for (let r = rows - 1; r >= 0 && left > 0; r--) {
      const a = t0 + r * step, b = a + step, w = Math.min(half(a), half(b)), cols = Math.floor((2 * w) / PV_W);
      let run = 0;
      for (let c = 0; c <= cols; c++) {
        const e = (c - cols / 2) * PV_W;
        if (c < cols && left > 0 && [0.05, PV_W - 0.05].every((d) => free(e + d, a) && free(e + d, b))) { run++; left--; laid++; continue; }
        if (run > 1) lay(e - run * PV_W, e, a, b); else { left += run; laid -= run; }
        run = 0;
      }
    }
    if (!heater && (laid >= 8 || left <= 0 || !ex.includes('panels'))) return;
  }
}

const white: Paint = { col: rgb('#f2f2ee'), layer: 0 }, collector: Paint = { col: rgb('#2b3a4a'), layer: 0 };
function heaterPanel(s: BSoup, [a, b, c, d]: V3[]) {
  s.quad(a, b, c, d, [0, 0], [1, 0], [1, 1], [0, 1], collector);
  s.quad(b, a, d, c, [0, 0], [1, 0], [1, 1], [0, 1], white);
}

export const ROOM_H = 2.5;
/** Where the roof room (stair head) stands: near the middle of the roof, clear of the edge; null when it can't fit. */
export function roomSpot(ring: XY[], inner: XY[]): { x: number; y: number; u: XY; hu: number; hv: number } | null {
  const ob = orientedBox(ring), u = ob.u, v: XY = [-u[1], u[0]];
  for (const [hu, hv] of [[2.1, 1.7], [1.6, 1.4]]) {
    let best: { x: number; y: number; d: number } | null = null;
    for (let a = -ob.a; a <= ob.a; a += 0.8) for (let b = -ob.b; b <= ob.b; b += 0.8) {
      const x = ob.c[0] + u[0] * a + v[0] * b, y = ob.c[1] + u[1] * a + v[1] * b, d = Math.hypot(a - ob.a * 0.25, b);
      if ((!best || d < best.d) && fits(x, y, u, hu, hv, inner)) best = { x, y, d };
    }
    if (best) return { x: best.x, y: best.y, u, hu, hv };
  }
  return null;
}
function fits(x: number, y: number, u: XY, hu: number, hv: number, inner: XY[]) {
  const v: XY = [-u[1], u[0]];
  for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) if (!pointInRing(x + u[0] * hu * a + v[0] * hv * b, y + u[1] * hu * a + v[1] * hv * b, inner)) return false;
  return true;
}

/** The roof room itself: walls in the building's colour, a slab roof with a small lip, a door (building massing). */
export function roofRoom(s: BSoup, p: NonNullable<ReturnType<typeof roomSpot>>, top: number, wall: Paint, slab: Paint) {
  s.box(p.x, p.y, p.u, p.hu, p.hv, top, top + ROOM_H, wall);
  s.box(p.x, p.y, p.u, p.hu + 0.12, p.hv + 0.12, top + ROOM_H, top + ROOM_H + 0.14, slab, true);
  const v: XY = [-p.u[1], p.u[0]], sg = south(v) > 0 ? 1 : -1;
  s.box(p.x + v[0] * sg * (p.hv + 0.02), p.y + v[1] * sg * (p.hv + 0.02), p.u, 0.42, 0.03, top, top + 2.05, { col: rgb('#5b6066'), layer: 0 });
}

/** Pergola and PV rows on a flat roof, around what already stands there (`busy`). */
export function flatExtras(s: BSoup, ex: RoofExtra[], inner: XY[], top: number, busy: Spot[]) {
  const ob = orientedBox(inner), u = ob.u, v: XY = [-u[1], u[0]];
  const clear = (x: number, y: number, r: number) => busy.every((b) => Math.hypot(b.x - x, b.y - y) > b.r + r);
  if (ex.includes('pergola')) {
    let spot: { x: number; y: number; hu: number; hv: number } | null = null, far = -1;
    for (const [hu, hv] of [[2.4, 1.7], [1.6, 1.4]]) {
      if (spot) break;
      for (let a = -ob.a; a <= ob.a; a += 0.6) for (let b = -ob.b; b <= ob.b; b += 0.6) {
        const x = ob.c[0] + u[0] * a + v[0] * b, y = ob.c[1] + u[1] * a + v[1] * b, d = Math.hypot(a, b);
        if (d > far && clear(x, y, hu) && fits(x, y, u, hu, hv, inner)) { spot = { x, y, hu, hv }; far = d; }
      }
    }
    if (spot) { pergola(s, spot.x, spot.y, u, spot.hu, spot.hv, top); busy.push({ x: spot.x, y: spot.y, r: Math.hypot(spot.hu, spot.hv) }); }
  }
  if (!ex.includes('panels')) return;
  // Rows across the axis that points south-most, tilted a little that way; whole modules only, at most half the roof.
  const dirs: XY[] = [u, v, [-u[0], -u[1]], [-v[0], -v[1]]], S = dirs.reduce((p, q) => (south(q) > south(p) ? q : p)), E: XY = [-S[1], S[0]];
  const loc = inner.map((p): XY => [p[0] * E[0] + p[1] * E[1], p[0] * S[0] + p[1] * S[1]]);
  const e0 = Math.min(...loc.map((p) => p[0])), e1 = Math.max(...loc.map((p) => p[0])), s0 = Math.min(...loc.map((p) => p[1])), s1 = Math.max(...loc.map((p) => p[1]));
  const deep = PV_L * Math.cos(TILT), rise = PV_L * Math.sin(TILT), cols = Math.floor((e1 - e0) / PV_W), off = (e1 - e0 - cols * PV_W) / 2;
  const at = (e: number, t: number): XY => [e * E[0] + t * S[0], e * E[1] + t * S[1]];
  let left = Math.floor((Math.abs(signedArea(inner)) * 0.5) / (PV_W * PV_L));
  for (let t = s1; t - deep >= s0 && left > 0; t -= deep + 0.55) {
    let run = 0;
    for (let c = 0; c <= cols; c++) {
      const e = e0 + off + c * PV_W;
      const ok = c < cols && left > 0 && [[0, 0], [PV_W, 0], [PV_W, -deep], [0, -deep]].every(([de, dt]) => { const p = at(e + de, t + dt); return pointInRing(p[0], p[1], inner); })
        && clear(...at(e + PV_W / 2, t - deep / 2), 0.7);
      if (ok) { run++; left--; continue; }
      if (run >= 2) pvRow(s, at(e - run * PV_W, t), at(e, t), S, deep, rise, top + 0.12); else left += run;
      run = 0;
    }
  }
}
const TILT = (12 * Math.PI) / 180;

/** One row of modules: glass side, back and the two open ends. `a` to `b` is its low front edge. */
function pvRow(s: BSoup, a: XY, b: XY, S: XY, deep: number, rise: number, z: number) {
  const w = Math.hypot(b[0] - a[0], b[1] - a[1]), up = (p: XY): V3 => [p[0] - S[0] * deep, p[1] - S[1] * deep, z + rise], lo = (p: XY): V3 => [p[0], p[1], z];
  const A = lo(a), B = lo(b), C = up(b), D = up(a);
  // seen from the south, east (b) is on the right when E = (-Sy, Sx)
  s.quad(A, B, C, D, [0, 0], [w, 0], [w, PV_L], [0, PV_L], pvPaint);
  s.wall([C[0], C[1]], [D[0], D[1]], z - 0.12, z + rise, z, back);
  s.tri(B, [C[0], C[1], z], C, [0, 0], [1, 0], [1, 1], back); s.tri(A, D, [D[0], D[1], z], [0, 0], [1, 1], [1, 0], back);
}

/** Timber pergola: four posts, two beams, slats across. */
function pergola(s: BSoup, x: number, y: number, u: XY, hu: number, hv: number, top: number) {
  const wood: Paint = { col: rgb('#8a6a48'), layer: 0 }, v: XY = [-u[1], u[0]], z = top + 2.35;
  const P = (a: number, b: number): XY => [x + u[0] * a + v[0] * b, y + u[1] * a + v[1] * b];
  for (const a of [-1, 1]) for (const b of [-1, 1]) { const p = P(a * (hu - 0.1), b * (hv - 0.1)); s.box(p[0], p[1], u, 0.06, 0.06, top, z, wood); }
  for (const b of [-1, 1]) { const p = P(0, b * (hv - 0.1)); s.box(p[0], p[1], u, hu, 0.05, z, z + 0.16, wood, true); }
  const n = Math.round((2 * hu) / 0.5);
  for (let k = 0; k <= n; k++) { const p = P(-hu + 0.05 + (k * (2 * hu - 0.1)) / n, 0); s.box(p[0], p[1], v, hv, 0.035, z + 0.16, z + 0.26, wood); }
}
