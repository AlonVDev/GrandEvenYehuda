// S7: hard and wet surfaces on top of the ground: sports pitches (grass, acrylic courts, asphalt) with their
// lines painted in the shader, playgrounds (rubber), swimming pools (coping, tiled basin, water) and water
// bodies. Pure: runs in the worker and in node tests. Data frame in, Three.js frame out.
import { ShapeUtils, Vector2 } from 'three';
import { centroid, orientedBox, rgb, signedArea } from '../geom.ts';
import type { Area, TileData, XY } from '../types.ts';
import type { Layers } from '../buildings/generate.ts';
import { DEFAULT_LAYERS } from '../buildings/generate.ts';

type Height = (x: number, y: number) => number;
type V3 = [number, number, number];

/** Sports for the line painter: 0 none, 1 football, 2 basketball, 3 tennis, 4 generic (outline and halfway). */
export const SPORT: Record<string, number> = { football: 1, soccer: 1, basketball: 2, tennis: 3 };

export interface SurfArrays { pos: Float32Array; normal: Float32Array; color: Float32Array; uv: Float32Array; layer: Float32Array; pitch: Float32Array; sport: Float32Array }
export interface WaterArrays { pos: Float32Array; uv: Float32Array }

class Out {
  pos: number[] = []; nor: number[] = []; col: number[] = []; uv: number[] = []; layer: number[] = []; pitch: number[] = []; sport: number[] = [];
  tri(a: V3, b: V3, c: V3, col: [number, number, number], layer: number, local?: (p: V3) => [number, number], ext: [number, number] = [0, 0], sport = 0) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz); if (l < 1e-9) return; nx /= l; ny /= l; nz /= l;
    for (const p of [a, b, c]) {
      this.pos.push(p[0], p[2], -p[1]); this.nor.push(nx, nz, -ny); this.col.push(...col);
      this.uv.push(p[0], p[1] + p[2] * 0.0); this.layer.push(layer);
      const lp = local ? local(p) : [0, 0]; this.pitch.push(lp[0], lp[1], ext[0], ext[1]); this.sport.push(sport);
    }
  }
  out(): SurfArrays {
    const f = (a: number[]) => new Float32Array(a);
    return { pos: f(this.pos), normal: f(this.nor), color: f(this.col), uv: f(this.uv), layer: f(this.layer), pitch: f(this.pitch), sport: f(this.sport) };
  }
}

const ccw = (r: XY[]): XY[] => (signedArea(r) > 0 ? r : r.slice().reverse());

function triangulate(ring: XY[], holes: XY[][] = []) {
  const v = (r: XY[]) => r.map((p) => new Vector2(p[0], p[1]));
  const all = [ring, ...holes].flat();
  return ShapeUtils.triangulateShape(v(ring), holes.map(v)).map(([a, b, c]) => [all[a], all[b], all[c]] as [XY, XY, XY]);
}

/** Inset a CCW ring by d (miter, capped). */
function inset(r: XY[], d: number): XY[] {
  const n = r.length;
  return r.map((p, i) => {
    const a = r[(i - 1 + n) % n], b = r[(i + 1) % n];
    const n1 = norm([p[1] - a[1], -(p[0] - a[0])]), n2 = norm([b[1] - p[1], -(b[0] - p[0])]);
    const m = norm([n1[0] + n2[0], n1[1] + n2[1]]), k = d / Math.max(0.35, m[0] * n1[0] + m[1] * n1[1]);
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

export function surfaces(t: TileData, hAt: Height, layers: Layers = DEFAULT_LAYERS): { surf: SurfArrays; water: WaterArrays } {
  const o = new Out(), wpos: number[] = [], wuv: number[] = [];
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
      const ring = ccw(a.ring), hs = ring.map((p) => hAt(p[0], p[1])), z = Math.max(...hs) + 0.15, inner = inset(ring, 0.6), deep = z - 1.5;
      const coping = rgb('#e8e2d6'), tiles = rgb('#ffffff');
      // Coping strip, basin walls, floor, water.
      ring.forEach((p, i) => {
        const q = ring[(i + 1) % ring.length], pi = inner[i], qi = inner[(i + 1) % inner.length];
        o.tri([p[0], p[1], z], [q[0], q[1], z], [qi[0], qi[1], z], coping, L('paving_slab'));
        o.tri([p[0], p[1], z], [qi[0], qi[1], z], [pi[0], pi[1], z], coping, L('paving_slab'));
        o.tri([p[0], p[1], z - 0.6], [q[0], q[1], z - 0.6], [q[0], q[1], z], shade(coping, 0.85), L('paving_slab'));
        o.tri([p[0], p[1], z - 0.6], [q[0], q[1], z], [p[0], p[1], z], shade(coping, 0.85), L('paving_slab'));
        // basin wall faces inwards
        o.tri([qi[0], qi[1], deep], [pi[0], pi[1], deep], [pi[0], pi[1], z], tiles, L('pool_tiles'));
        o.tri([qi[0], qi[1], deep], [pi[0], pi[1], z], [qi[0], qi[1], z], tiles, L('pool_tiles'));
      });
      for (const [p, q, r] of triangulate(inner)) o.tri([p[0], p[1], deep], [q[0], q[1], deep], [r[0], r[1], deep], tiles, L('pool_tiles'));
      for (const [p, q, r] of triangulate(inner)) for (const s of [p, q, r]) { wpos.push(s[0], z - 0.2, -s[1]); wuv.push(s[0], s[1]); }
    } else if (a.kind === 'water') {
      const ring = ccw(a.ring), z = Math.min(...ring.map((p) => hAt(p[0], p[1]))) + 0.05;
      for (const [p, q, r] of triangulate(ring, a.holes)) for (const s of [p, q, r]) { wpos.push(s[0], z, -s[1]); wuv.push(s[0], s[1]); }
    }
  }
  void centroid;
  return { surf: o.out(), water: { pos: new Float32Array(wpos), uv: new Float32Array(wuv) } };
}

export const surfTransfer = (s: { surf: SurfArrays; water: WaterArrays }) =>
  [...Object.values(s.surf).map((a) => a.buffer), s.water.pos.buffer, s.water.uv.buffer];
