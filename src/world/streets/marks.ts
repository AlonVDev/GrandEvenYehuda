// Street details seen on the aerial (tile field `marks`, data/scripts/add_street_marks.py): speed bumps, stop lines,
// kerbed traffic islands and marked parking bays. Real shapes that also collide (they go into the surfaces mesh).
// Paint is geometry that shares its edges with the asphalt around it, so it cannot flicker. Pure.
import type { StreetMark, XY } from '../types.ts';
import { type Kerb, PAINT_LAYER, along, kerbLayer } from './kerbs.ts';
import { type Span, spans } from './lines.ts';
import { type Out, type V3, stone } from './surfaces.ts';

type RGB = [number, number, number];
export type RoadTop = (x: number, y: number) => number | null;
/** Painted markings lie this far above the asphalt (m). */
export const PAINT = 0.025;
/** Speed bump: height, and the length of its ramps (the flat top takes the rest). */
export const BUMP_H = 0.09, BUMP_RAMP = 1.25;
// ASPHALT: brings the asphalt texture down to the roads' tone, as under the zebras (material.ts).
const LINE = 0.4, KERB_W = 0.22, ISLAND_H = 0.15;
const WHITE: RGB = [0.8, 0.8, 0.77], ASPHALT: RGB = [0.34, 0.34, 0.36];
/** Red paving stones on islands. */
export const BRICK: RGB = [0.95, 0.72, 0.62];

type Standing = { k: Kerb; keep: Span[]; len: number }[];
/** `top(x, y)`: the asphalt, or the ground beside it. */
export function drawMarks(o: Out, marks: StreetMark[], top: (x: number, y: number) => number, L: (k: string) => number, kerbs: Standing = []) {
  for (const m of marks) {
    const a = (m.a * Math.PI) / 180, u: XY = [Math.cos(a), Math.sin(a)], v: XY = [-u[1], u[0]];
    /** Point at (along, across) from the mark's middle, h above the asphalt. */
    const P = (s: number, t: number, h: number): V3 => { const x = m.x + u[0] * s + v[0] * t, y = m.y + u[1] * s + v[1] * t; return [x, y, top(x, y) + h]; };
    if (m.k === 'bump') bump(o, m, P, L);
    else if (m.k === 'stop') { o.low = true; sheet(o, P, -m.l / 2, m.l / 2, -m.w / 2, m.w / 2, WHITE, PAINT_LAYER); o.low = false; }
    else if (m.k === 'island') island(o, m, P, L);
    else bays(o, m, P, kerbs);
  }
}

/** Paint laid on the asphalt, split where the street bulges so the middle doesn't sink. `P` as in drawMarks. */
export function sheet(o: Out, P: (s: number, t: number, h: number) => V3, s0: number, s1: number, t0: number, t1: number, col: RGB, layer: number, deep = 0) {
  const a = P(s0, t0, PAINT), b = P(s1, t0, PAINT), c = P(s1, t1, PAINT), d = P(s0, t1, PAINT), sm = (s0 + s1) / 2, tm = (t0 + t1) / 2, need = PAINT - 0.012;
  const mid = P(sm, tm, need)[2] > Math.min(a[2] + c[2], b[2] + d[2]) / 2 || P(sm, t0, need)[2] > (a[2] + b[2]) / 2 || P(sm, t1, need)[2] > (c[2] + d[2]) / 2 || P(s0, tm, need)[2] > (a[2] + d[2]) / 2 || P(s1, tm, need)[2] > (b[2] + c[2]) / 2;
  if (mid && deep < 3) {
    if (s1 - s0 > t1 - t0) { sheet(o, P, s0, sm, t0, t1, col, layer, deep + 1); sheet(o, P, sm, s1, t0, t1, col, layer, deep + 1); }
    else { sheet(o, P, s0, s1, t0, tm, col, layer, deep + 1); sheet(o, P, s0, s1, tm, t1, col, layer, deep + 1); }
    return;
  }
  o.tri(a, b, c, col, layer); o.tri(a, c, d, col, layer);
}

/** Two ramps and a flat top across the carriageway, a white line along each foot and, per lane, a white triangle on
 * the ramp its traffic meets first (as on the town's streets). */
function bump(o: Out, m: StreetMark, P: (s: number, t: number, h: number) => V3, L: (k: string) => number) {
  const hl = m.l / 2, ramp = Math.min(BUMP_RAMP, hl), w = m.w, lanes = Math.max(m.o ? 1 : 2, Math.round(w / 3.25)), cw = w / lanes;
  const foot = 0.012, h = (s: number) => foot + ((BUMP_H - foot) * Math.min(ramp, hl - Math.abs(s))) / ramp;
  const Q = (s: number, t: number) => P(s, t, h(s)), asphalt = L('asphalt'), flat = PAINT_LAYER;
  const quad = (s0: number, s1: number, t0: number, t1: number, c: RGB, l: number) => { const a = Q(s0, t0), b = Q(s1, t0), d = Q(s1, t1), e = Q(s0, t1); o.tri(a, b, d, c, l); o.tri(a, d, e, c, l); };
  o.low = true;
  for (let k = 0; k < lanes; k++) {
    const t0 = -w / 2 + k * cw, t1 = t0 + cw, mid = (t0 + t1) / 2;
    // Right-hand traffic: on a two-way road the lanes on the right (t < 0) drive along +s, the others along -s.
    const dir = m.o ? m.o : mid < 0 ? 1 : -1;
    for (const e of [-1, 1]) {
      const at = (d: number) => e * (hl - d), lo = Math.min(at(0), at(LINE)), hi = Math.max(at(0), at(LINE));
      quad(lo, hi, t0, t1, WHITE, flat);
      if (dir === e) { quad(Math.min(at(LINE), at(ramp)), Math.max(at(LINE), at(ramp)), t0, t1, ASPHALT, asphalt); continue; }
      // The ramp around the triangle: base on the line, tip at the top of the ramp.
      const b0 = Q(at(LINE), t0), a0 = Q(at(LINE), mid - 0.5), a1 = Q(at(LINE), mid + 0.5), b1 = Q(at(LINE), t1), c0 = Q(at(ramp), t0), tip = Q(at(ramp), mid), c1 = Q(at(ramp), t1);
      const up = (x: V3, y: V3, z: V3, c: RGB, l: number) => (e < 0 ? o.tri(x, z, y, c, l) : o.tri(x, y, z, c, l));
      up(a0, a1, tip, WHITE, flat); up(b0, a0, tip, ASPHALT, asphalt); up(b0, tip, c0, ASPHALT, asphalt); up(a1, b1, c1, ASPHALT, asphalt); up(a1, c1, tip, ASPHALT, asphalt);
    }
    if (ramp < hl) quad(-hl + ramp, hl - ramp, t0, t1, ASPHALT, asphalt);
  }
  for (const e of [-1, 1]) { // the two ends by the kerbs
    const t = (e * w) / 2, s = [-hl, -hl + ramp, hl - ramp, hl];
    for (let i = 0; i < 3; i++) {
      if (s[i + 1] - s[i] < 0.01) continue;
      const a = P(s[i], t, -0.05), b = P(s[i + 1], t, -0.05), c = Q(s[i + 1], t), d = Q(s[i], t);
      if (e < 0) { o.tri(a, b, c, ASPHALT, asphalt); o.tri(a, c, d, ASPHALT, asphalt); } else { o.tri(b, a, d, ASPHALT, asphalt); o.tri(b, d, c, ASPHALT, asphalt); }
    }
  }
  o.low = false;
}

/** Half width of an island at s along its axis: rounded ends on narrow ones, a lens for wide ones; straight where cut. */
export function islandHalf(m: StreetMark, s: number): number {
  const hl = m.l / 2, hw = m.w / 2, cut = m.c ?? 0;
  if (s < 0 ? cut & 1 : cut & 2) return hw;
  const d = hl - Math.abs(s);
  if (m.w >= 2.8 && !cut) return Math.max(Math.min(0.35, d), hw * (1 - (Math.abs(s) / hl) ** 2.2));
  const r = Math.min(hw, hl);
  return d >= r ? hw : Math.sqrt(Math.max(0, r * r - (r - d) * (r - d))) * (hw / r);
}

/** Raised island: paving in the middle, kerb stones painted light and dark in turn round it. */
function island(o: Out, m: StreetMark, P: (s: number, t: number, h: number) => V3, L: (k: string) => number) {
  const hl = m.l / 2, n = Math.max(4, Math.ceil(m.l)), st: number[] = [];
  const cut = m.c ?? 0, r = Math.min(m.w / 2, hl);
  for (let i = 0; i <= n; i++) st.push(-hl + (m.l * i) / n);
  for (const e of [-1, 1]) if (!(cut & (e < 0 ? 1 : 2))) st.push(e * (hl - r * 0.05), e * (hl - r * 0.3)); // rounder ends
  st.sort((a, b) => a - b);
  const up = (a: V3, b: V3, c: V3, col: RGB, l: number) => { const cr = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (cr >= 0) o.tri(a, b, c, col, l); else o.tri(a, c, b, col, l); };
  for (let i = 0; i < st.length - 1; i++) {
    const [s0, s1] = [st[i], st[i + 1]], w0 = islandHalf(m, s0), w1 = islandHalf(m, s1), i0 = Math.max(0, w0 - KERB_W), i1 = Math.max(0, w1 - KERB_W);
    if (s1 - s0 < 1e-3) continue;
    if (i0 + i1 > 0) { const a = P(s0, -i0, ISLAND_H), b = P(s1, -i1, ISLAND_H), c = P(s1, i1, ISLAND_H), d = P(s0, i0, ISLAND_H); up(a, b, c, BRICK, L('paving_behaton')); up(a, c, d, BRICK, L('paving_behaton')); }
    o.low = true;
    for (const e of [-1, 1]) {
      const a = P(s0, e * w0, ISLAND_H + 0.01), b = P(s1, e * w1, ISLAND_H + 0.01), c = P(s1, e * i1, ISLAND_H + 0.01), d = P(s0, e * i0, ISLAND_H + 0.01), a0 = P(s0, e * w0, -0.1), b0 = P(s1, e * w1, -0.1);
      stone(o, [a0, b0], [a, b], [d, c], 0, s0 + hl, s1 + hl, kerbLayer('black'));
    }
    o.low = false;
  }
}

/** Marked bays in a row: the lines between them, and for bays along the street also the line on the traffic's side.
 * A line stops at a kerb that runs along the row; only the longer side of it is painted. */
function bays(o: Out, m: StreetMark, P: (s: number, t: number, h: number) => V3, kerbs: Standing) {
  const n = Math.max(1, m.n ?? Math.round(m.l / 2.5)), cut = m.c ?? 0, R = (m.l + m.w) / 2 + 2, stones: [XY, XY][] = [];
  for (const { k, keep, len } of kerbs) for (const [a, b] of keep) for (let s = a, q = along(k.pts, a).p; s < Math.min(b, len); ) {
    s = Math.min(b, s + 1); const p = along(k.pts, s).p; if (Math.hypot(p[0] - m.x, p[1] - m.y) < R) stones.push([q, p]); q = p;
  }
  /** Clear of the kerb stones, which are 0.22 m wide? */
  const clear = (p: V3) => !stones.some(([a, b]) => { const dx = b[0] - a[0], dy = b[1] - a[1], u = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(a[0] + dx * u - p[0], a[1] + dy * u - p[1]) < 0.3; });
  const paint = (l: number, at: (d: number) => V3, draw: (a: number, b: number) => void) => {
    const free = stones.length ? spans(l, (d) => clear(at(d)), 0.2).sort((p, q) => q[1] - q[0] - p[1] + p[0]) : [[0, l] as Span];
    if (free.length && free[0][1] - free[0][0] > 1) draw(...free[0]);
  };
  o.low = true;
  for (let i = 0; i <= n; i++) {
    if (i === 0 && cut & 1) continue; // the other half draws it
    const s = -m.l / 2 + (m.l * i) / n;
    paint(m.w, (d) => P(s, d - m.w / 2, 0), (a, b) => sheet(o, P, s - 0.06, s + 0.06, a - m.w / 2, b - m.w / 2, WHITE, PAINT_LAYER));
  }
  if (m.l / n > 4) for (const e of [-1, 1]) paint(m.l, (d) => P(d - m.l / 2, (e * m.w) / 2, 0), (a, b) => sheet(o, P, a - m.l / 2, b - m.l / 2, (e * m.w) / 2 - 0.06, (e * m.w) / 2 + 0.06, WHITE, PAINT_LAYER));
  o.low = false;
}

/** Outline of a mark's rectangle (ground class and grass: bays stand on asphalt). */
export function markRing(m: StreetMark): XY[] {
  const a = (m.a * Math.PI) / 180, u: XY = [Math.cos(a), Math.sin(a)];
  return ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as XY[]).map(([i, j]) => [m.x + (u[0] * i * m.l - u[1] * j * m.w) / 2, m.y + (u[1] * i * m.l + u[0] * j * m.w) / 2]);
}
