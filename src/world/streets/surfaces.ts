// S7: hard and wet surfaces on top of the ground: sports pitches (grass, acrylic courts, asphalt) with their
// lines painted in the shader, playgrounds (rubber), swimming pools (coping, tiled basin, water) and water
// bodies. Pure: runs in the worker and in node tests. Data frame in, Three.js frame out.
import { ShapeUtils, Vector2 } from 'three';
import { cellsOf, originOf, packNormals, weld } from '../cells.ts';
import { centroid, orientedBox, rgb, signedArea } from '../geom.ts';
import type { Area, Road, TileData, XY } from '../types.ts';
import { CAR_ROADS } from '../mesher.ts';
import type { Layers } from '../buildings/generate.ts';
import { DEFAULT_LAYERS } from '../buildings/generate.ts';
import { type Kerb, type KerbPaint, PAINT_LAYER, behind, kerbLayer, kerbPaint, standing } from './kerbs.ts';
import { type Span, type Strip, join, onStrip, spans, stripOf } from './lines.ts';
import { parkingOf } from './roads.ts';
import { BRICK, type RoadTop, drawMarks, sheet } from './marks.ts';

type Height = (x: number, y: number) => number;
export type V3 = [number, number, number];

/** Sports for the line painter: 0 none, 1 football, 2 basketball, 3 tennis, 4 generic (outline and halfway). */
export const SPORT: Record<string, number> = { football: 1, soccer: 1, basketball: 2, tennis: 3 };

export interface SurfArrays { pos: Float32Array; /** 4 signed bytes */ normal: Int8Array; color: Float32Array; uv: Float32Array; layer: Float32Array;
  /** Empty when the tile has no sports lines (the shader's defaults mean none). */ pitch: Float32Array; sport: Float32Array;
  /** Triangles sorted by 64 m cell (cells.ts), and the same without kerb and sidewalk side faces for far tiles. */
  index: Uint32Array; cells: Float32Array; far: Uint32Array }
export interface WaterArrays { pos: Float32Array; uv: Float32Array; /** pools light blue, ponds dark */ color: Float32Array }

/** Pool deck height (top of the coping), the pool's inner outline, where the water starts, and the foot of the
 * deck's outer face: below the lowest ground along the outline (sampled every <= 1 m), so nothing floats on a slope.
 * A pool split by a tile border: `cut` marks the edges on the border; with the data's shared deck height (deck_z, m)
 * both halves meet there, so those edges are `open` (no deck, no walls); without it they stay closed. */
export function poolDeck(a: { ring: XY[]; deck_z?: number }, hAt: (x: number, y: number) => number, bounds?: readonly number[]) {
  const ring = ccw(a.ring);
  const cut = ring.map((p, i) => { const q = ring[(i + 1) % ring.length]; return (bounds ?? []).some((v, k) => Math.abs(p[k % 2] - v) < 0.1 && Math.abs(q[k % 2] - v) < 0.1); });
  const open = cut.map((c) => c && a.deck_z != null);
  let lo = Infinity, hi = -Infinity;
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1])));
    for (let k = 0; k < n; k++) { const h = hAt(p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n); lo = Math.min(lo, h); hi = Math.max(hi, h); }
  });
  return { ring, cut, open, z: a.deck_z ?? hi + 0.15, inner: inset(ring, open.map((o) => (o ? 0 : 0.6))), foot: lo - 0.3 };
}

const POOL = rgb('#58b9cf'), POND = rgb('#2b5a66');

/** Bare concrete of kerb stones and sidewalk edges. */
export const KERB = rgb('#aba9a3');

export class Out {
  /** Own texture coordinates for the next triangle (kerbs), else the ground plan. */
  at: XY[] | null = null;
  pos: number[] = []; nor: number[] = []; col: number[] = []; uv: number[] = []; layer: number[] = []; pitch: number[] = []; sport: number[] = [];
  /** Texture steep faces by height (else they take the ground plan's coordinates and smear). */
  walls = false;
  /** Side faces a hand high (kerbs, sidewalk edges): under a pixel from the next tiles on. */
  low = false;
  private lows: boolean[] = [];
  tri(a: V3, b: V3, c: V3, col: [number, number, number], layer: number, local?: (p: V3) => [number, number], ext: [number, number] = [0, 0], sport = 0) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz); if (l < 1e-9) return; nx /= l; ny /= l; nz /= l;
    this.lows.push(this.low);
    for (const [i, p] of [a, b, c].entries()) {
      this.pos.push(p[0], p[2], -p[1]); this.nor.push(nx, nz, -ny); this.col.push(...col);
      if (this.at) this.uv.push(this.at[i][0], this.at[i][1]); else if (this.walls && Math.abs(nz) < 0.3) this.uv.push(p[0] * -ny + p[1] * nx, p[2]); else this.uv.push(p[0], p[1]); this.layer.push(layer);
      const lp = local ? local(p) : [0, 0]; this.pitch.push(lp[0], lp[1], ext[0], ext[1]); this.sport.push(sport);
    }
  }
  out(origin: [number, number]): SurfArrays {
    const { index, out: [pos, nor, color, uv, layer, pitch, sport] } = weld([[this.pos, 3], [this.nor, 3], [this.col, 3], [this.uv, 2], [this.layer, 1], [this.pitch, 4], [this.sport, 1]]);
    const plain = !this.sport.some((s) => s > 0), none = () => new Float32Array(0); // one buffer each: they are transferred
    return { pos, normal: packNormals(nor), color, uv, layer, pitch: plain ? none() : pitch, sport: plain ? none() : sport,
      ...cellsOf(pos, index, 64, origin), far: index.filter((_, i) => !this.lows[Math.floor(i / 3)]) };
  }
}

const ccw = (r: XY[]): XY[] => (signedArea(r) > 0 ? r : r.slice().reverse());

function triangulate(ring: XY[], holes: XY[][] = []) {
  const v = (r: XY[]) => r.map((p) => new Vector2(p[0], p[1]));
  const all = [ring, ...holes].flat();
  return ShapeUtils.triangulateShape(v(ring), holes.map(v)).map(([a, b, c]) => [all[a], all[b], all[c]] as [XY, XY, XY]);
}

/** Inset a CCW ring by d[i] on the edge from corner i to i + 1 (miter, capped). */
function inset(r: XY[], d: number[]): XY[] {
  const n = r.length;
  return r.map((p, i) => {
    const h = (i - 1 + n) % n, a = r[h], b = r[(i + 1) % n];
    const n1 = norm([p[1] - a[1], -(p[0] - a[0])]), n2 = norm([b[1] - p[1], -(b[0] - p[0])]);
    const det = n1[0] * n2[1] - n1[1] * n2[0];
    // Different distances (a cut edge stays on the tile border): where the two moved edges meet.
    if (d[h] !== d[i] && Math.abs(det) > 0.2) return [p[0] - (d[h] * n2[1] - d[i] * n1[1]) / det, p[1] - (n1[0] * d[i] - n2[0] * d[h]) / det];
    const m = norm([n1[0] + n2[0], n1[1] + n2[1]]), k = Math.max(d[h], d[i]) / Math.max(0.35, m[0] * n1[0] + m[1] * n1[1]);
    return [p[0] - m[0] * k, p[1] - m[1] * k];
  });
}
const norm = (v: XY): XY => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };

/** A flat slab on the ground: top at the mean ground height + lift, with a short skirt so slopes show no gap. */
function slab(o: Out, a: Area, hAt: Height, lift: number, col: [number, number, number], layer: number, local?: (p: V3) => [number, number], ext?: [number, number], sport = 0) {
  const ring = ccw(a.ring), hs = ring.map((p) => hAt(p[0], p[1]));
  const z = hs.reduce((s, h) => s + h, 0) / hs.length + lift, zmin = Math.min(...hs) - 0.3;
  for (const [p, q, r] of triangulate(ring, a.holes)) o.tri([p[0], p[1], z], [q[0], q[1], z], [r[0], r[1], z], col, layer, local, ext, sport);
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length], skirt = shade(col, 0.8);
    o.tri([p[0], p[1], zmin], [q[0], q[1], zmin], [q[0], q[1], z], skirt, layer);
    o.tri([p[0], p[1], zmin], [q[0], q[1], z], [p[0], p[1], z], skirt, layer);
  });
  return z;
}
const shade = (c: [number, number, number], k: number): [number, number, number] => [c[0] * k, c[1] * k, c[2] * k];
const hash = (s: string) => { let h = 0; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) | 0; return Math.abs(h % 1000) / 1000; };

export function surfaces(t: TileData, hAt: Height, layers: Layers = DEFAULT_LAYERS, road: RoadTop = () => null, gAt: Height = hAt): { surf: SurfArrays; water: WaterArrays } {
  const o = new Out(), wpos: number[] = [], wuv: number[] = [], wcol: number[] = [];
  const L = (k: string) => layers[k] ?? 0;
  const white: [number, number, number] = [1, 1, 1];
  for (const a of t.areas as (Area & { surface?: string; sport_guess?: string })[]) {
    if (a.ring_zone || a.ring.length < 3) continue;
    if (a.kind === 'pitch' || a.kind === 'sports') {
      const ob = orientedBox(a.ring), u = ob.u, v: XY = [-u[1], u[0]];
      const local = (p: V3): [number, number] => [(p[0] - ob.c[0]) * u[0] + (p[1] - ob.c[1]) * u[1], (p[0] - ob.c[0]) * v[0] + (p[1] - ob.c[1]) * v[1]];
      const sport = SPORT[a.sport_guess ?? ''] ?? (a.kind === 'pitch' ? 4 : 0);
      const surf = a.surface ?? 'grass';
      const [col, layer] = surf === 'acrylic' ? [rgb(sport === 2 ? '#b65a3e' : '#3f6f86'), L('flat')] : surf === 'asphalt' ? [rgb('#7c7d80'), L('asphalt_new')]
        : [white, L('grass')];
      slab(o, a, hAt, 0.04, col as [number, number, number], layer as number, local, [ob.a, ob.b], sport);
    } else if (a.kind === 'playground') {
      const k = hash(a.id), col = rgb(k < 0.4 ? '#b5523f' : k < 0.7 ? '#4f8a4a' : '#3f6d9c');
      slab(o, a, hAt, 0.05, col, L('playground_rubber'));
    } else if (a.kind === 'pool') {
      const { ring, z, inner, foot, open } = poolDeck(a, hAt, t.bounds), deep = z - 1.5;
      o.walls = true;
      const coping = rgb('#e8e2d6'), tiles = rgb('#ffffff');
      // Coping strip, basin walls, floor, water.
      ring.forEach((p, i) => {
        if (open[i]) return;
        const q = ring[(i + 1) % ring.length], pi = inner[i], qi = inner[(i + 1) % inner.length];
        o.tri([p[0], p[1], z], [q[0], q[1], z], [qi[0], qi[1], z], coping, L('paving_slab'));
        o.tri([p[0], p[1], z], [qi[0], qi[1], z], [pi[0], pi[1], z], coping, L('paving_slab'));
        o.tri([p[0], p[1], foot], [q[0], q[1], foot], [q[0], q[1], z], shade(coping, 0.85), L('paving_slab'));
        o.tri([p[0], p[1], foot], [q[0], q[1], z], [p[0], p[1], z], shade(coping, 0.85), L('paving_slab'));
        // basin wall faces inwards
        o.tri([qi[0], qi[1], deep], [pi[0], pi[1], deep], [pi[0], pi[1], z], tiles, L('pool_tiles'));
        o.tri([qi[0], qi[1], deep], [pi[0], pi[1], z], [qi[0], qi[1], z], tiles, L('pool_tiles'));
      });
      for (const [p, q, r] of triangulate(inner)) o.tri([p[0], p[1], deep], [q[0], q[1], deep], [r[0], r[1], deep], tiles, L('pool_tiles'));
      for (const [p, q, r] of triangulate(inner)) for (const s of [p, q, r]) { wpos.push(s[0], z - 0.2, -s[1]); wuv.push(s[0], s[1]); wcol.push(...POOL); }
      o.walls = false;
    } else if (a.kind === 'water') {
      const ring = ccw(a.ring), z = Math.min(...ring.map((p) => hAt(p[0], p[1]))) + 0.05;
      for (const [p, q, r] of triangulate(ring, a.holes)) for (const s of [p, q, r]) { wpos.push(s[0], z, -s[1]); wuv.push(s[0], s[1]); wcol.push(...POND); }
    }
  }
  const kerbs = standing(t);
  sidewalksAndKerbs(o, t, kerbs, hAt, L);
  /** The asphalt (roads.ts roadTop), else the drawn ground just beside it. */
  const top = (x: number, y: number) => Math.max(road(x, y) ?? -Infinity, gAt(x, y) + 0.02);
  crossingsAndIslands(o, t, hAt, L, top);
  drawMarks(o, t.marks ?? [], top, L, kerbs);
  void centroid;
  return { surf: o.out(originOf(t)), water: { pos: new Float32Array(wpos), uv: new Float32Array(wuv), color: new Float32Array(wcol) } };
}

export const surfTransfer = (s: { surf: SurfArrays; water: WaterArrays }) =>
  [...Object.values(s.surf).map((a) => a.buffer), s.water.pos.buffer, s.water.uv.buffer, s.water.color.buffer];

/** Points every <= 3 m along a polyline, with the distance along it. */
function resample(pts: XY[], step = 3) {
  const out: { p: XY; s: number }[] = [];
  let s = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(l / step));
    for (let k = 0; k < n; k++) out.push({ p: [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n], s: s + (l * k) / n });
    s += l;
  }
  out.push({ p: pts[pts.length - 1], s });
  return out;
}

/** Offsets (left/right normals) along resampled points. */
function normals(pts: { p: XY }[]) {
  return pts.map((q, i) => {
    const a = pts[Math.max(0, i - 1)].p, b = pts[Math.min(pts.length - 1, i + 1)].p, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l] as XY;
  });
}

/** Does a sidewalk run round the island of a roundabout? (The map gives each road one on both sides; the island has its own surface.) */
function inRoundabout(pts: XY[], rings: Strip[]): boolean {
  if (!rings.length) return false;
  const [x, y] = pts[pts.length >> 1];
  return rings.some((s) => {
    const c = ringOf(s.r)!, p = s.r.pts; let best = s.r.w / 2 + 6, inside = false;
    for (let i = 1; i < p.length; i++) {
      const [ax, ay] = p[i - 1], dx = p[i][0] - ax, dy = p[i][1] - ay, l2 = dx * dx + dy * dy || 1, u = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)), qx = ax + dx * u, qy = ay + dy * u, d = Math.hypot(x - qx, y - qy);
      if (d < best) { best = d; inside = (x - qx) * (c[0] - qx) + (y - qy) * (c[1] - qy) > 0; }
    }
    return inside;
  });
}

/** A sidewalk's stations with the part of its width that lies off the asphalt ([right, left] of the line, m; null: none):
 * its square ends and bends stuck out past the kerbs at corners. */
function clipped(pts: XY[], hw: number, streets: Strip[]) {
  const P = resample(pts), N = normals(P), e = hw + 8, b = [0, 1].flatMap((k) => { const v = pts.map((p) => p[k]); return [Math.min(...v) - e, Math.max(...v) + e]; });
  const near = streets.filter((s) => s.box[0] < b[1] && s.box[2] > b[0] && s.box[1] < b[3] && s.box[3] > b[2]);
  const free = (p: XY, n: XY): Span | null => {
    if (!near.length) return [-hw, hw];
    // Up to the back of the kerb stones a little under them, so no gap shows.
    const l = spans(2 * hw, (d) => { const x = p[0] + n[0] * (d - hw), y = p[1] + n[1] * (d - hw); return !near.some((s) => onStrip(s, x, y, 0.08)); }, 0.3).sort((p, q) => q[1] - q[0] - p[1] + p[0])[0];
    return l && l[1] - l[0] > 0.25 ? [l[0] - hw, l[1] - hw] : null;
  };
  const across = P.map((q, i) => free(q.p, N[i]));
  const own = new Set(P);
  // More stations where a street cuts in, down to a hand's width: the cut then follows its edge.
  for (let i = 0; i < P.length - 1; i++) {
    const A = across[i], B = across[i + 1], l = P[i + 1].s - P[i].s;
    if (l < 0.25 || (!A && !B) || (A && B && Math.abs(A[0] - B[0]) < 0.3 && Math.abs(A[1] - B[1]) < 0.3)) continue;
    const p: XY = [(P[i].p[0] + P[i + 1].p[0]) / 2, (P[i].p[1] + P[i + 1].p[1]) / 2], n = norm([N[i][0] + N[i + 1][0], N[i][1] + N[i + 1][1]]);
    P.splice(i + 1, 0, { p, s: P[i].s + l / 2 }); N.splice(i + 1, 0, n); across.splice(i + 1, 0, free(p, n));
    i--;
  }
  // The ones that turned out to lie in line with their neighbours go again.
  for (let i = P.length - 2; i > 0; i--) {
    const A = across[i - 1], B = across[i], C = across[i + 1], u = (P[i].s - P[i - 1].s) / (P[i + 1].s - P[i - 1].s || 1);
    if (!own.has(P[i]) && A && B && C && [0, 1].every((k) => Math.abs(A[k] + (C[k] - A[k]) * u - B[k]) < 0.06)) { P.splice(i, 1); N.splice(i, 1); across.splice(i, 1); }
  }
  return { P, N, across };
}

type Standing = ReturnType<typeof standing>;
/** Kerbs of two roads nearer than this (m) join to one nose. */
const NOSE = 1.6;

/** S4: raised sidewalks (paving on top, concrete edges) and kerb stones along the roads, lowered at
 * crossings and driveways (data kerbs[].drops). Sidewalks stand 0.15 m above the ground. */
function sidewalksAndKerbs(o: Out, t: TileData, kerbs: Standing, hAt: Height, L: (k: string) => number) {
  const H = 0.15, pave: [number, number, number] = [1, 1, 1], edge = shade(KERB, 0.92);
  const streets = t.roads.filter((r) => CAR_ROADS.has(r.kind) && !r.bridge && !r.tunnel && r.pts.length > 1).map((r) => { const k = parkingOf(r); return stripOf(r, k.left.w, k.right.w); });
  const rings = streets.filter((s) => ringOf(s.r));
  for (const sw of t.sidewalks) {
    if (sw.pts.length < 2 || (sw as { ring?: boolean }).ring || inRoundabout(sw.pts, rings)) continue;
    const { P, N, across } = clipped(sw.pts, sw.w / 2, streets);
    const L1 = P.map((q, i): V3 => { const d = across[i]?.[1] ?? 0, x = q.p[0] + N[i][0] * d, y = q.p[1] + N[i][1] * d; return [x, y, hAt(x, y) + H]; });
    const R1 = P.map((q, i): V3 => { const d = across[i]?.[0] ?? 0, x = q.p[0] + N[i][0] * d, y = q.p[1] + N[i][1] * d; return [x, y, hAt(x, y) + H]; });
    for (let i = 0; i < P.length - 1; i++) {
      if (!across[i] || !across[i + 1]) continue;
      o.tri(R1[i], R1[i + 1], L1[i + 1], pave, L('paving_behaton')); o.tri(R1[i], L1[i + 1], L1[i], pave, L('paving_behaton'));
      // edges down to the ground (left edge faces left, right edge faces right)
      o.low = true;
      const dn = (p: V3): V3 => [p[0], p[1], p[2] - H - 0.12], s0 = P[i].s, s1 = P[i + 1].s, lo = -H - 0.12, conc = kerbLayer('plain');
      const face = (a: V3, b: V3, c: V3, ta: XY, tb: XY, tc: XY) => { o.at = [ta, tb, tc]; o.tri(a, b, c, edge, conc); o.at = null; };
      face(dn(L1[i]), L1[i + 1], dn(L1[i + 1]), [s0, lo], [s1, 0], [s1, lo]); face(dn(L1[i]), L1[i], L1[i + 1], [s0, lo], [s0, 0], [s1, 0]);
      face(dn(R1[i]), dn(R1[i + 1]), R1[i + 1], [s0, lo], [s1, lo], [s1, 0]); face(dn(R1[i]), R1[i + 1], R1[i], [s0, lo], [s1, 0], [s0, 0]);
      o.low = false;
    }
  }
  // Kerb stones: 0.22 m wide, top 0.17 m above the road edge; dropped to 0.03 m with short ramps at drops.
  for (const { k, keep } of kerbs) {
    if (!keep.length) continue;
    const drops = k.drops ?? [], paint = kerbPaint(k, t), P = kerbStations(k.pts, paint, keep.flat()), N = normals(P);
    const top = (s: number) => {
      let h = 0.17;
      for (const [s0, s1] of drops) { const d = Math.max(s0 - s, s - s1); h = Math.min(h, d <= 0 ? 0.03 : d < 1 ? 0.03 + 0.14 * d : 0.17); }
      return h;
    };
    // The kerb sits on the road edge; its face looks towards the road (right of the line for a left kerb).
    const out = k.side === 'left' ? 1 : -1;
    const line = (off: number | number[], h: (s: number) => number) => P.map((q, j): V3 => { const w = typeof off === 'number' ? off : off[j], x = q.p[0] + N[j][0] * w * out, y = q.p[1] + N[j][1] * w * out; return [x, y, hAt(x, y) + h(q.s)]; });
    const foot = line(0, () => -0.1), front = line(0, top), // Two kerbs back to back with hardly a sidewalk between them, as beside an island: one solid nose up to the middle.
      back = line(P.map((q, j) => { const d = behind(kerbs, k, q.p, [N[j][0] * out, N[j][1] * out], NOSE); return d < NOSE ? d / 2 : 0.22; }), top);
    for (let i = 0; i < P.length - 1; i++) if (keep.some(([a, b]) => a < P[i].s + 0.05 && b > P[i + 1].s - 0.05)) stone(o, foot, front, back, i, P[i].s, P[i + 1].s, kerbLayer(paint[Math.min(paint.length - 1, Math.floor((P[i].s + P[i + 1].s) / 2))]));
  }
}

/** One piece of kerb between stations i and i + 1: top and road face, textured by the metres along it (s) and over it. */
export function stone(o: Out, foot: V3[], front: V3[], back: V3[], i: number, s0: number, s1: number, layer: number) {
  const j = (i + 1) % front.length, a = front[i], b = front[j], c = back[j], d = back[i];
  const turn = (p: V3, q: V3, r: V3) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const up = turn(a, b, c) + turn(a, c, d) >= 0; // else the road is on the other side
  const tri = (p: V3, q: V3, r: V3, tp: XY, tq: XY, tr: XY, ok: boolean) => { o.at = ok ? [tp, tq, tr] : [tp, tr, tq]; if (ok) o.tri(p, q, r, KERB, layer); else o.tri(p, r, q, KERB, layer); };
  // Each half of the top on its own: at the tip of an island one of them may be folded over.
  tri(a, b, c, [s0, 0], [s1, 0], [s1, 0.22], turn(a, b, c) >= 0); tri(a, c, d, [s0, 0], [s1, 0.22], [s0, 0.22], turn(a, c, d) >= 0);
  o.low = true;
  tri(foot[i], foot[j], b, [s0, -0.27], [s1, -0.27], [s1, 0], up); tri(foot[i], b, a, [s0, -0.27], [s1, 0], [s0, 0], up);
  o.low = false; o.at = null;
}

/** Stations every <= 3 m along the kerb, wherever its paint changes and at `cuts`. */
function kerbStations(pts: XY[], paint: KerbPaint[], cuts: number[]) {
  const P = resample(pts, 3), end = P[P.length - 1].s;
  for (const m of [...paint.keys(), ...cuts]) {
    if (m < 0.05 || m >= end - 0.05 || (paint[m] && paint[m] === paint[m - 1])) continue;
    const i = P.findIndex((q) => q.s > m - 0.05), q = P[i], p = P[i - 1];
    if (!p || Math.abs(q.s - m) < 0.05) continue;
    const u = (m - p.s) / (q.s - p.s);
    P.splice(i, 0, { p: [p.p[0] + (q.p[0] - p.p[0]) * u, p.p[1] + (q.p[1] - p.p[1]) * u], s: m });
  }
  return P;
}

/** S5: zebra crossings (data crossings[]: OSM, footway, photo and rule ones) with stop lines at signalised ones,
 * painted in the shader (sport 5/6); roundabout islands as raised lawns with a kerb. */
function crossingsAndIslands(o: Out, t: TileData & { crossings?: { x: number; y: number; ang: number; road_w: number; kind: string }[] }, hAt: Height, L: (k: string) => number, top: Height) {
  for (const c of t.crossings ?? []) {
    const a = (c.ang * Math.PI) / 180, u: XY = [Math.cos(a), Math.sin(a)], v: XY = [-u[1], u[0]];
    const hl = c.kind === 'signal' ? 3.4 : 1.6, hw = c.road_w / 2;
    const P = (su: number, sv: number, h: number): V3 => { const x = c.x + u[0] * su + v[0] * sv, y = c.y + u[1] * su + v[1] * sv; return [x, y, top(x, y) + h]; };
    // Paint only: white bars across the road (0.5 m wide, 0.5 m gaps), and stop lines 1 m before signalised ones.
    const paint: [number, number, number] = [0.85, 0.85, 0.82], zl = Math.min(hl, 1.6);
    const quad = (u0: number, u1: number, v0: number, v1: number) => sheet(o, P, u0, u1, v0, v1, paint, PAINT_LAYER);
    for (let vv = -hw + 0.4; vv + 0.5 <= hw - 0.3; vv += 1) quad(-zl, zl, vv, vv + 0.5);
    if (c.kind === 'signal') { quad(zl + 1, zl + 1.4, 0, hw - 0.3); quad(-zl - 1.4, -zl - 1, -hw + 0.3, 0); }
  }
  // Roundabout islands: lawn from the inner edge of each piece of the ring to the middle, on the ground's own slope, with
  // painted stones round it. It follows the ring as drawn (not a circle: some are drops), piece by piece across tiles.
  const strips = t.roads.filter((r) => CAR_ROADS.has(r.kind) && r.pts.length > 1).map((r) => stripOf(r, 0, 0));
  if (strips.some((s) => ringOf(s.r))) join(strips);
  for (const s of strips) {
    const c = ringOf(s.r); if (!c) continue;
    const P = resample(s.r.pts), N = normals(P), off = s.r.w / 2 + 0.02;
    if (s.from) N[0] = [-s.from.dir[1], s.from.dir[0]]; if (s.to) N[N.length - 1] = [-s.to.dir[1], s.to.dir[0]];
    if (P.some((q) => Math.hypot(q.p[0] - c[0], q.p[1] - c[1]) < off + 1.5)) continue;
    const line = (d: number, h: number, k = 0) => P.map((q, i): V3 => {
      const e = N[i][0] * (c[0] - q.p[0]) + N[i][1] * (c[1] - q.p[1]) >= 0 ? d : -d, x0 = q.p[0] + N[i][0] * e, y0 = q.p[1] + N[i][1] * e, x = x0 + (c[0] - x0) * k, y = y0 + (c[1] - y0) * k;
      return [x, y, hAt(x, y) + h];
    });
    const foot = line(off, -0.12), front = line(off, 0.2), back = line(off + 0.22, 0.2), rim = line(off + 0.2, 0.18), mid: V3 = [c[0], c[1], hAt(c[0], c[1]) + 0.18];
    const len = P[P.length - 1].s, k = Math.max(2, Math.round(len / 2) * 2) / len;
    // All of the bigger islands on the aerial have a paved rim, about 1.3 m wide, round the plants.
    const wide = rim.every((p) => Math.hypot(p[0] - c[0], p[1] - c[1]) > 4.5), bed = wide ? line(off + 1.5, 0.18) : rim, half = bed.map(([x, y]): V3 => { const a = (x + c[0]) / 2, b = (y + c[1]) / 2; return [a, b, hAt(a, b) + 0.18]; });
    const up = (a: V3, b: V3, d: V3, col = PLANTS, l = L('grass')) => ((b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]) >= 0 ? o.tri(a, b, d, col, l) : o.tri(a, d, b, col, l));
    for (let i = 0; i < P.length - 1; i++) {
      stone(o, foot, front, back, i, P[i].s * k, P[i + 1].s * k, kerbLayer('black'));
      if (wide) { up(rim[i], rim[i + 1], bed[i + 1], BRICK, L('paving_behaton')); up(rim[i], bed[i + 1], bed[i], BRICK, L('paving_behaton')); }
      up(bed[i], bed[i + 1], half[i + 1]); up(bed[i], half[i + 1], half[i]); up(half[i], half[i + 1], mid);
    }
  }
}
/** Plants on a roundabout: duller than the lawn of a pitch. */
const PLANTS: [number, number, number] = [1.1, 0.72, 2.2];
const ringOf = (r: Road) => (r as Road & { roundabout_c?: [number, number, number] }).roundabout_c;
