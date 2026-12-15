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

export interface RoadArrays { pos: Float32Array; normal: Float32Array; color: Float32Array; uv: Float32Array; road: Float32Array; road2: Float32Array }

export function roadRibbons(list: Road[], hAt: Height): RoadArrays {
  const J = junctionNodes(list);
  const pos: number[] = [], nor: number[] = [], col: number[] = [], uv: number[] = [], road: number[] = [], road2: number[] = [];
  for (const r of list) {
    if (!CAR_ROADS.has(r.kind) || r.tunnel) continue;
    const pts: XY[] = [];
    for (let i = 0; i < r.pts.length - 1; i++) {
      const a = r.pts[i], b = r.pts[i + 1];
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4));
      for (let k = 0; k < n; k++) pts.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
    }
    pts.push(r.pts[r.pts.length - 1]);
    if (pts.length < 2) continue;
    const hw = r.w / 2, lf = lift(r.kind), c = rgb(ROAD_TINT[r.kind.replace('_link', '')] ?? '#525256');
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
      const L: XY = [p[0] + nx * hw, p[1] + ny * hw], R: XY = [p[0] - nx * hw, p[1] - ny * hw];
      return { u, jd, L: [L[0], L[1], hAt(L[0], L[1]) + lf], R: [R[0], R[1], hAt(R[0], R[1]) + lf] };
    });
    const vert = (p: number[], uu: number, v: number, jd: number, n: number[]) => {
      pos.push(p[0], p[2], -p[1]); nor.push(n[0], n[1], n[2]); col.push(c[0], c[1], c[2]);
      uv.push(uu, v); road.push(cls, lanes, one, jd); road2.push(hw, 0);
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
      tri([[A.L, A.u, hw, A.jd], [A.R, A.u, -hw, A.jd], [B.R, B.u, -hw, B.jd]]);
      tri([[A.L, A.u, hw, A.jd], [B.R, B.u, -hw, B.jd], [B.L, B.u, hw, B.jd]]);
    }
  }
  const f = (a: number[]) => new Float32Array(a);
  return { pos: f(pos), normal: f(nor), color: f(col), uv: f(uv), road: f(road), road2: f(road2) };
}

export const roadTransfer = (a: RoadArrays) => [a.pos.buffer, a.normal.buffer, a.color.buffer, a.uv.buffer, a.road.buffer, a.road2.buffer];
