// S7: hard and wet surfaces on top of the ground: sports pitches (grass, acrylic courts, asphalt) with their
// lines painted in the shader, playgrounds (rubber), swimming pools (coping, tiled basin, water) and water
// bodies. Pure: runs in the worker and in node tests. Data frame in, Three.js frame out.
import { ShapeUtils, Vector2 } from 'three';
import { cellsOf, originOf, packNormals, weld } from '../cells.ts';
import { centroid, orientedBox, rgb, signedArea } from '../geom.ts';
import type { Area, TileData, XY } from '../types.ts';
import type { Layers } from '../buildings/generate.ts';
import { DEFAULT_LAYERS } from '../buildings/generate.ts';

type Height = (x: number, y: number) => number;
type V3 = [number, number, number];
/** Height of the asphalt at a point (roads.ts roadTop). */
type RoadTop = (x: number, y: number) => number | null;
/** Painted markings lie this far above the asphalt (m). */
const PAINT = 0.025;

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

class Out {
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
    for (const p of [a, b, c]) {
      this.pos.push(p[0], p[2], -p[1]); this.nor.push(nx, nz, -ny); this.col.push(...col);
      if (this.walls && Math.abs(nz) < 0.3) this.uv.push(p[0] * -ny + p[1] * nx, p[2]); else this.uv.push(p[0], p[1]); this.layer.push(layer);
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

export function surfaces(t: TileData, hAt: Height, layers: Layers = DEFAULT_LAYERS, road: RoadTop = () => null): { surf: SurfArrays; water: WaterArrays } {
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
  sidewalksAndKerbs(o, t, hAt, L);
  crossingsAndIslands(o, t, hAt, L, road);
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

/** S4: raised sidewalks (paving on top, concrete edges) and kerb stones along the roads, lowered at
 * crossings and driveways (data kerbs[].drops). Sidewalks stand 0.15 m above the ground. */
function sidewalksAndKerbs(o: Out, t: TileData & { kerbs?: { pts: XY[]; side?: string; drops?: [number, number, string][]; ring?: boolean }[] }, hAt: Height, L: (k: string) => number) {
  const H = 0.15, pave: [number, number, number] = [1, 1, 1], edge = rgb('#c9c5bc');
  for (const sw of t.sidewalks) {
    if (sw.pts.length < 2 || (sw as { ring?: boolean }).ring) continue;
    const P = resample(sw.pts), N = normals(P), hw = Math.max(0.8, sw.w / 2);
    const L1 = P.map((q, i): V3 => { const x = q.p[0] + N[i][0] * hw, y = q.p[1] + N[i][1] * hw; return [x, y, hAt(x, y) + H]; });
    const R1 = P.map((q, i): V3 => { const x = q.p[0] - N[i][0] * hw, y = q.p[1] - N[i][1] * hw; return [x, y, hAt(x, y) + H]; });
    for (let i = 0; i < P.length - 1; i++) {
      o.tri(R1[i], R1[i + 1], L1[i + 1], pave, L('paving_behaton')); o.tri(R1[i], L1[i + 1], L1[i], pave, L('paving_behaton'));
      // edges down to the ground (left edge faces left, right edge faces right)
      o.low = true;
      const dn = (p: V3): V3 => [p[0], p[1], p[2] - H - 0.12];
      o.tri(dn(L1[i]), L1[i + 1], dn(L1[i + 1]), edge, L('curb_concrete')); o.tri(dn(L1[i]), L1[i], L1[i + 1], edge, L('curb_concrete'));
      o.tri(dn(R1[i]), dn(R1[i + 1]), R1[i + 1], edge, L('curb_concrete')); o.tri(dn(R1[i]), R1[i + 1], R1[i], edge, L('curb_concrete'));
      o.low = false;
    }
  }
  // Kerb stones: 0.22 m wide, top 0.17 m above the road edge; dropped to 0.03 m with short ramps at drops.
  const kerbCol = rgb('#d6d2ca');
  for (const k of t.kerbs ?? []) {
    if (k.ring || k.pts.length < 2) continue;
    const P = resample(k.pts, 3), N = normals(P), drops = k.drops ?? [];
    const top = (s: number) => {
      let h = 0.17;
      for (const [s0, s1] of drops) { const d = Math.max(s0 - s, s - s1); h = Math.min(h, d <= 0 ? 0.03 : d < 1 ? 0.03 + 0.14 * d : 0.17); }
      return h;
    };
    // The kerb sits on the road edge; its face looks towards the road (right of the line for a left kerb).
    const toRoad = k.side === 'left' ? -1 : 1;
    for (let i = 0; i < P.length - 1; i++) {
      const pt = (j: number, off: number, up: boolean): V3 => {
        const x = P[j].p[0] + N[j][0] * off * toRoad * -1, y = P[j].p[1] + N[j][1] * off * toRoad * -1;
        return [x, y, hAt(x, y) + (up ? top(P[j].s) : -0.1)];
      };
      const fa = pt(i, 0, true), fb = pt(i + 1, 0, true), ba = pt(i, 0.22, true), bb = pt(i + 1, 0.22, true);
      const fa0 = pt(i, 0, false), fb0 = pt(i + 1, 0, false);
      const up = (a: V3, b: V3, c: V3) => { const cr = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (cr >= 0) o.tri(a, b, c, kerbCol, L('curb_concrete')); else o.tri(a, c, b, kerbCol, L('curb_concrete')); };
      up(fa, fb, bb); up(fa, bb, ba);
      // face towards the road: pick the winding whose normal points away from the back edge
      const n1x = (fb[1] - fa[1]), n1y = -(fb[0] - fa[0]), away = (n1x * (fa[0] - ba[0]) + n1y * (fa[1] - ba[1])) > 0;
      o.low = true;
      if (away) { o.tri(fa0, fb0, fb, shade(kerbCol, 0.9), L('curb_concrete')); o.tri(fa0, fb, fa, shade(kerbCol, 0.9), L('curb_concrete')); }
      else { o.tri(fb0, fa0, fa, shade(kerbCol, 0.9), L('curb_concrete')); o.tri(fb0, fa, fb, shade(kerbCol, 0.9), L('curb_concrete')); }
      o.low = false;
    }
  }
}

/** S5: zebra crossings (data crossings[]: OSM, footway, photo and rule ones) with stop lines at signalised ones,
 * painted in the shader (sport 5/6); roundabout islands as raised lawns with a kerb. */
function crossingsAndIslands(o: Out, t: TileData & { crossings?: { x: number; y: number; ang: number; road_w: number; kind: string }[] }, hAt: Height, L: (k: string) => number, road: RoadTop) {
  const white: [number, number, number] = [1, 1, 1];
  for (const c of t.crossings ?? []) {
    const a = (c.ang * Math.PI) / 180, u: XY = [Math.cos(a), Math.sin(a)], v: XY = [-u[1], u[0]];
    const hl = c.kind === 'signal' ? 3.4 : 1.6, hw = c.road_w / 2;
    const P = (su: number, sv: number): V3 => { const x = c.x + u[0] * su + v[0] * sv, y = c.y + u[1] * su + v[1] * sv; return [x, y, (road(x, y) ?? hAt(x, y) + 0.11) + PAINT]; };
    const local = (p: V3): [number, number] => [(p[0] - c.x) * u[0] + (p[1] - c.y) * u[1], (p[0] - c.x) * v[0] + (p[1] - c.y) * v[1]];
    // Paint only: white bars across the road (0.5 m wide, 0.5 m gaps), and stop lines 1 m before signalised ones.
    const paint: [number, number, number] = [0.85, 0.85, 0.82], zl = Math.min(hl, 1.6);
    const quad = (u0: number, u1: number, v0: number, v1: number) => { const a = P(u0, v0), b = P(u1, v0), cc = P(u1, v1), d = P(u0, v1); o.tri(a, b, cc, paint, L('flat'), local); o.tri(a, cc, d, paint, L('flat'), local); };
    for (let vv = -hw + 0.4; vv + 0.5 <= hw - 0.3; vv += 1) quad(-zl, zl, vv, vv + 0.5);
    if (c.kind === 'signal') { quad(zl + 1, zl + 1.4, 0, hw - 0.3); quad(-zl - 1.4, -zl - 1, -hw + 0.3, 0); }
  }
  const seen = new Set<string>();
  for (const r of t.roads as (typeof t.roads[number] & { roundabout_c?: [number, number, number] })[]) {
    const rc = r.roundabout_c;
    if (!rc) continue;
    const k = `${rc[0].toFixed(1)},${rc[1].toFixed(1)}`;
    if (seen.has(k)) continue;
    seen.add(k);
    const ri = rc[2] - r.w / 2 - 0.3;
    if (ri < 1.5) continue;
    const ring: XY[] = Array.from({ length: 24 }, (_, i) => [rc[0] + ri * Math.cos((i / 24) * Math.PI * 2), rc[1] + ri * Math.sin((i / 24) * Math.PI * 2)]);
    slab(o, { id: `rb${k}`, kind: 'island', ring } as Area, hAt, 0.18, [1, 1, 1], L('grass'));
  }
}
