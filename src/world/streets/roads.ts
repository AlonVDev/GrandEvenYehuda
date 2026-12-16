// Road ribbons for the street shader (streets/material.ts): UV in metres along and across the road, plus what the
// shader needs to paint markings: class, lanes, one-way, distance to the nearest junction, half width.
// Pure: runs in the worker and in node tests. Data frame in, Three.js frame out.
import { CAR_ROADS } from '../mesher.ts';
import { rgb } from '../geom.ts';
import type { Road, XY } from '../types.ts';

type Height = (x: number, y: number) => number;

/** Marking classes: 0 none, 1 residential (dashed centre), 2 tertiary (dashed centre, edge lines),
 * 3 primary/secondary (double solid centre, edges), 4 trunk/motorway (edges, lane dividers), 5 links (edges). */
export function markingClass(r: Road): number {
  const k = r.kind;
  if (/_link$/.test(k)) return 5;
  if (k === 'trunk' || k === 'motorway') return 4;
  if (k === 'primary' || k === 'secondary') return 3;
  if (k === 'tertiary') return 2;
  if (k === 'residential' && r.w >= 6) return 1;
  if (k === 'unclassified' && r.w >= 6) return 1;
  return 0;
}

/** Lanes: from data when present, else from width (3.25 m lanes; two-way roads at least 2). */
export function lanesOf(r: Road & { lanes?: number }): number {
  if (r.lanes) return r.lanes;
  const n = Math.max(1, Math.round(r.w / 3.25));
  return r.oneway ? n : Math.max(2, n - (n % 2));
}

const ROAD_TINT: Record<string, string> = { motorway: '#3f4045', trunk: '#404146', primary: '#46474b', secondary: '#48494d', tertiary: '#4b4c50', residential: '#525256', service: '#5d5d60', living_street: '#6e6a66', unclassified: '#55555a' };
const lift = (k: string) => (/motorway|trunk|primary|secondary/.test(k) ? 0.12 : k === 'service' ? 0.07 : 0.09);

/** Junction nodes of a tile: an OSM node where roads meet (3+ road ends, a through road counting twice). */
export function junctionNodes(list: Road[]): XY[] {
  const count = new Map<number, number>(), at = new Map<number, XY>();
  for (const r of list) {
    if (!CAR_ROADS.has(r.kind) || !r.nodes) continue;
    r.nodes.forEach((id, i) => {
      if (id == null) return;
      const end = i === 0 || i === r.nodes!.length - 1;
      count.set(id, (count.get(id) ?? 0) + (end ? 1 : 2));
      at.set(id, r.pts[i]);
    });
  }
  return [...count].filter(([, c]) => c >= 3).map(([id]) => at.get(id)!);
}

const PARK_TYPE: Record<string, number> = { none: 0, parallel: 1, angled: 2, perpendicular: 3 };
/** Parking per side (type code for the shader, strip width m). */
export function parkingOf(r: Road): { left: { t: number; w: number }; right: { t: number; w: number } } {
  const p = (r as Road & { parking?: Record<string, { type?: string; width_m?: number }> }).parking ?? {};
  const side = (k: string) => { const s = p[k]; const t = PARK_TYPE[s?.type ?? 'none'] ?? 0; return t && (s?.width_m ?? 0) > 0 ? { t, w: s!.width_m! } : { t: 0, w: 0 }; };
  return { left: side('left'), right: side('right') };
}

export interface RoadArrays { pos: Float32Array; normal: Float32Array; color: Float32Array; uv: Float32Array; road: Float32Array; road2: Float32Array }

export function roadRibbons(list: Road[], hAt: Height): RoadArrays {
  const J = junctionNodes(list);
  const pos: number[] = [], nor: number[] = [], col: number[] = [], uv: number[] = [], road: number[] = [], road2: number[] = [];
  for (const r of list) {
    if (!CAR_ROADS.has(r.kind) || r.tunnel) continue;
    const pts: XY[] = [], dz: number[] = [];
    // S9 bridges: the deck height (data deck.z_cm per point) instead of the terrain, eased in at the ends.
    const deck = r.bridge && (r as Road & { deck?: { z_cm?: number[] } }).deck?.z_cm;
    for (let i = 0; i < r.pts.length - 1; i++) {
      const a = r.pts[i], b = r.pts[i + 1];
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4));
      for (let k = 0; k < n; k++) { pts.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]); if (deck) dz.push((deck[i] + ((deck[i + 1] - deck[i]) * k) / n) / 100); }
    }
    pts.push(r.pts[r.pts.length - 1]);
    if (deck) dz.push(deck[deck.length - 1] / 100);
    if (pts.length < 2) continue;
    const hw = r.w / 2, lf = lift(r.kind), c = rgb(ROAD_TINT[r.kind.replace('_link', '')] ?? '#525256');
    // Parking strips beside the carriageway (data parking.left/right, 2026-12-16): the ribbon reaches the asphalt edge.
    const pk = parkingOf(r), eL = hw + pk.left.w, eR = hw + pk.right.w, pcode = pk.left.t * 4 + pk.right.t;
    const cls = markingClass(r), lanes = lanesOf(r), one = r.oneway ? 1 : 0;
    // Start the dash pattern from the road's position in the world so pieces cut at tile edges line up.
    let u = Math.hypot(r.pts[0][0], r.pts[0][1]) % 9;
    const rows = pts.map((p, i) => {
      if (i) u += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nx = -(b[1] - a[1]) / len, ny = (b[0] - a[0]) / len;
      let jd = 999;
      for (const q of J) jd = Math.min(jd, Math.hypot(q[0] - p[0], q[1] - p[1]));
      const L: XY = [p[0] + nx * eL, p[1] + ny * eL], R: XY = [p[0] - nx * eR, p[1] - ny * eR];
      const zL = deck ? Math.max(dz[i], hAt(L[0], L[1])) + lf : hAt(L[0], L[1]) + lf, zR = deck ? Math.max(dz[i], hAt(R[0], R[1])) + lf : hAt(R[0], R[1]) + lf;
      return { u, jd, L: [L[0], L[1], zL], R: [R[0], R[1], zR] };
    });
    const vert = (p: number[], uu: number, v: number, jd: number, n: number[]) => {
      pos.push(p[0], p[2], -p[1]); nor.push(n[0], n[1], n[2]); col.push(c[0], c[1], c[2]);
      uv.push(uu, v); road.push(cls, lanes, one, jd); road2.push(hw, pcode);
    };
    for (let i = 0; i < rows.length - 1; i++) {
      const A = rows[i], B = rows[i + 1];
      // Two triangles L0 R0 R1, L0 R1 L1 facing up; normal from the quad (Three.js frame).
      const e1 = [B.R[0] - A.L[0], B.R[2] - A.L[2], -(B.R[1] - A.L[1])], e2 = [A.R[0] - A.L[0], A.R[2] - A.L[2], -(A.R[1] - A.L[1])];
      let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      if (n[1] < 0) n = n.map((x) => -x);
      const l = Math.hypot(n[0], n[1], n[2]) || 1; n = n.map((x) => x / l);
      const tri = (p: [number[], number, number, number][]) => {
        // keep counter-clockwise seen from above (Three.js +y): check winding in x/-z
        const [a, b, cc] = p, cr = (b[0][0] - a[0][0]) * (cc[0][1] - a[0][1]) - (b[0][1] - a[0][1]) * (cc[0][0] - a[0][0]);
        for (const q of cr >= 0 ? [a, b, cc] : [a, cc, b]) vert(q[0], q[1], q[2], q[3], n);
      };
      tri([[A.L, A.u, eL, A.jd], [A.R, A.u, -eR, A.jd], [B.R, B.u, -eR, B.jd]]);
      tri([[A.L, A.u, eL, A.jd], [B.R, B.u, -eR, B.jd], [B.L, B.u, eL, B.jd]]);
      if (deck) {
        // Parapets (0.9 m) and the deck's side faces (0.8 m slab), in concrete grey (no markings: class 0).
        const save = [c[0], c[1], c[2]], cls0 = cls; c[0] = c[1] = c[2] = 0.55; (road as number[]);
        const wall = (a: number[], b: number[], z0a: number, z1a: number, z0b: number, z1b: number) => {
          const p1 = [a[0], a[1], z0a], p2 = [b[0], b[1], z0b], p3 = [b[0], b[1], z1b], p4 = [a[0], a[1], z1a];
          const ex = p2[0] - p1[0], ey = p2[1] - p1[1], el = Math.hypot(ex, ey) || 1, nx = ey / el, ny = -ex / el; // horizontal normal
          for (const [tri, sgn] of [[[p1, p2, p3, p1, p3, p4], 1], [[p1, p3, p2, p1, p4, p3], -1]] as [number[][], number][])
            for (const q of tri) { pos.push(q[0], q[2], -q[1]); nor.push(nx * sgn, 0, -ny * sgn); col.push(c[0], c[1], c[2]); uv.push(0, 0); road.push(0, 1, 0, 999); road2.push(hw, 0); }
        };
        for (const [P, Q] of [[A.L, B.L], [B.R, A.R]] as [number[], number[]][]) { wall(P, Q, P[2], P[2] + 0.9, Q[2], Q[2] + 0.9); wall(Q, P, Q[2] - 0.8, Q[2], P[2] - 0.8, P[2]); }
        c[0] = save[0]; c[1] = save[1]; c[2] = save[2]; void cls0;
      }
    }
  }
  const f = (a: number[]) => new Float32Array(a);
  return { pos: f(pos), normal: f(nor), color: f(col), uv: f(uv), road: f(road), road2: f(road2) };
}

export const roadTransfer = (a: RoadArrays) => [a.pos.buffer, a.normal.buffer, a.color.buffer, a.uv.buffer, a.road.buffer, a.road2.buffer];
