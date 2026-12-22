// Road ribbons for the street shader (streets/material.ts): UV in metres along and across the road, plus what the
// shader needs to paint markings: class, lanes, one-way, distance to the nearest junction, half width, and where each
// line starts and stops (lines.ts).
// Pure: runs in the worker and in node tests. Data frame in, Three.js frame out.
import { CAR_ROADS } from '../mesher.ts';
import { rgb } from '../geom.ts';
import { type OnRoad, type Span, type Strip, blocks, dashes, join, roadLines, stripOf } from './lines.ts';
import type { Road, XY } from '../types.ts';

type Height = (x: number, y: number) => number;

/** Marking classes: 0 none, 1 residential and 2 tertiary (dashed centre; none of 40 places on the aerial had edge lines),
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

export interface RoadArrays { pos: Float32Array; normal: Float32Array; color: Float32Array; uv: Float32Array; road: Float32Array; road2: Float32Array;
  /** Metres to where the left, centre and right lines start (below 0: no line), and the dash count (lines.ts). */ cut: Float32Array }

/** The asphalt stays at least this far above the drawn ground (m), or the ground shows through it in speckles. */
const CLEAR = 0.05, STEP_M = 4;

/** Height of a cross-section ([x, y, z, v], left to right) at v. */
function zAcross(c: number[][], v: number) {
  const j = Math.max(1, c.findIndex((q) => q[3] <= v)), A = c[j - 1], B = c[j];
  return A[2] + ((B[2] - A[2]) * (A[3] - v)) / (A[3] - B[3] || 1);
}

/** `gAt`: the drawn ground (mesher.ts groundFn). A cross-section gets extra points where the ground bulges between its
 * two edges: with edges only, the crown of the street sank under it, and the centre line with it. */
export function roadRibbons(list: Road[], hAt: Height, gAt: Height = hAt, on: OnRoad = {}): RoadArrays {
  const J = junctionNodes(list);
  const pos: number[] = [], nor: number[] = [], col: number[] = [], uv: number[] = [], road: number[] = [], road2: number[] = [], cut: number[] = [];
  const strips = list.filter((r) => CAR_ROADS.has(r.kind) && !r.tunnel && r.pts.length > 1).map((r): Strip => {
    const pk = parkingOf(r);
    return stripOf(r, pk.left.w, pk.right.w);
  });
  join(strips);
  const things = blocks(on, list);
  for (const me of strips) {
    const r = me.r;
    const pts: XY[] = [], dz: number[] = [];
    // S9 bridges: the deck height (data deck.z_cm per point) instead of the terrain, eased in at the ends.
    const deck = r.bridge && (r as Road & { deck?: { z_cm?: number[] } }).deck?.z_cm;
    for (let i = 0; i < r.pts.length - 1; i++) {
      const a = r.pts[i], b = r.pts[i + 1];
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / STEP_M));
      for (let k = 0; k < n; k++) { pts.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]); if (deck) dz.push((deck[i] + ((deck[i + 1] - deck[i]) * k) / n) / 100); }
    }
    pts.push(r.pts[r.pts.length - 1]);
    if (deck) dz.push(deck[deck.length - 1] / 100);
    if (pts.length < 2) continue;
    const hw = r.w / 2, lf = lift(r.kind), c = rgb(ROAD_TINT[r.kind.replace('_link', '')] ?? '#525256');
    // Parking strips beside the carriageway (data parking.left/right, 2026-12-16): the ribbon reaches the asphalt edge.
    const pk = parkingOf(r), eL = hw + pk.left.w, eR = hw + pk.right.w, pcode = pk.left.t * 4 + pk.right.t;
    const cls = markingClass(r), lanes = lanesOf(r), one = r.oneway ? 1 : 0;
    let u = 0;
    const at = (p: XY, nx: number, ny: number, u: number, dzi: number) => {
      let jd = 999;
      for (const q of J) jd = Math.min(jd, Math.hypot(q[0] - p[0], q[1] - p[1]));
      const L: XY = [p[0] + nx * eL, p[1] + ny * eL], R: XY = [p[0] - nx * eR, p[1] - ny * eR];
      const edge = (q: XY) => (deck ? Math.max(dzi, hAt(q[0], q[1])) : hAt(q[0], q[1])) + lf;
      // Left to right: [x, y, z, v].
      const cross: number[][] = [[L[0], L[1], edge(L), eL], [R[0], R[1], edge(R), -eR]];
      for (let k = 0; k < 4 && !deck; k++) {
        let worst = 0, add: number[] | null = null, slot = 0;
        for (let v = eL - 0.5; v > -eR; v -= 0.5) {
          const x = p[0] + nx * v, y = p[1] + ny * v, g = Math.max(gAt(x, y), hAt(x, y)), miss = g + CLEAR - zAcross(cross, v);
          if (miss > worst) { worst = miss; add = [x, y, g + lf, v]; slot = cross.findIndex((c) => c[3] <= v); }
        }
        if (!add) break;
        cross.splice(slot, 0, add);
      }
      return { p, nx, ny, u, jd, L: cross[0], R: cross[cross.length - 1], cross };
    };
    let rows = pts.map((p, i) => {
      if (i) u += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const j = i === 0 ? me.from : i === pts.length - 1 ? me.to : undefined; // two roads that carry on meet edge to edge
      return j ? at(p, -j.dir[1], j.dir[0], u, dz[i]) : at(p, -(b[1] - a[1]) / len, (b[0] - a[0]) / len, u, dz[i]);
    });
    // The same between two cross-sections: one more in the middle where the ground comes too close.
    if (!deck) for (let pass = 0; pass < 3; pass++) rows = rows.flatMap((A, i) => {
      const B = rows[i + 1];
      if (!B) return [A];
      for (const f of [0.25, 0.5, 0.75]) for (let v = eL - 0.5; v > -eR; v -= 0.5) {
        const x = (A.p[0] + A.nx * v) * (1 - f) + (B.p[0] + B.nx * v) * f, y = (A.p[1] + A.ny * v) * (1 - f) + (B.p[1] + B.ny * v) * f;
        if (gAt(x, y) + CLEAR * 0.6 <= zAcross(A.cross, v) * (1 - f) + zAcross(B.cross, v) * f) continue;
        const nx = A.nx + B.nx, ny = A.ny + B.ny, l = Math.hypot(nx, ny) || 1;
        return [A, at([(A.p[0] + B.p[0]) / 2, (A.p[1] + B.p[1]) / 2], nx / l, ny / l, (A.u + B.u) / 2, 0)];
      }
      return [A];
    });
    // Lines: where they show, on the ribbon as drawn. One more cross-section where a piece needs two ends within one step.
    const len = u, seg = (q: number) => { let i = 0; while (i < rows.length - 2 && rows[i + 1].u <= q) i++; return i; };
    const point = (q: number, v: number): XY => { const i = seg(q), A = rows[i], B = rows[i + 1], f = (q - A.u) / (B.u - A.u || 1); return [(A.p[0] + A.nx * v) * (1 - f) + (B.p[0] + B.nx * v) * f, (A.p[1] + A.ny * v) * (1 - f) + (B.p[1] + B.ny * v) * f]; };
    const side = (w: number) => (cls >= 3 || w || lanes > 2 ? [hw - 0.35, ...(w ? [hw + w * 0.6] : [])] : []);
    const ln = roadLines(me, strips, cls || pcode ? things : [], len, point, { left: side(pk.left.w), right: side(pk.right.w).map((v) => -v) });
    const slice = (q: number) => {
      const i = seg(q), A = rows[i], B = rows[i + 1], f = (q - A.u) / (B.u - A.u || 1); if (Math.min(q - A.u, B.u - q) < 0.02) return;
      const nx = A.nx * (1 - f) + B.nx * f, ny = A.ny * (1 - f) + B.ny * f, l = Math.hypot(nx, ny) || 1, mix = (a: number, b: number) => a * (1 - f) + b * f;
      rows.splice(i + 1, 0, at([mix(A.p[0], B.p[0]), mix(A.p[1], B.p[1])], nx / l, ny / l, q, deck ? mix(dz[i], dz[i + 1]) : 0)); if (deck) dz.splice(i + 1, 0, mix(dz[i], dz[i + 1]));
    };
    for (const [a, b] of ln.hidden) { slice(a); slice(b); }
    for (const l of [ln.left, ln.centre, ln.right]) {
      const ends = l.flat().filter((q) => q > 0.02 && q < len - 0.02);
      for (let i = 1; i < ends.length; i++) if (seg(ends[i]) === seg(ends[i - 1])) slice((ends[i] + ends[i - 1]) / 2);
    }
    const steps = ln.centre.map((s) => dashes(s, len, [!!me.from || r.nodes?.[0] === null, !!me.to || r.nodes?.[r.nodes.length - 1] === null]));
    /** Metres to the end of the line's piece at both ends of a step: the shader's straight line through them is 0 at the end. */
    const reach = (l: Span[], a: number, b: number): [number, number] => {
      for (const [p, q] of l) { if (q <= a + 0.01 || p >= b - 0.01) continue; if (p > a + 0.01) return [a - p, b - p]; if (q < b - 0.01) return [q - a, q - b]; return [9, 9]; }
      return [-9, -9];
    };
    // Where the road that carries on is narrower, the edge lines close in on it over the last 12 m.
    const slim = (j: Strip['from'], d: number) => (j && !pcode && cls >= 3 && j.with.r.w < r.w ? ((r.w - j.with.r.w) / 2) * Math.max(0, 1 - d / 12) : 0);
    let c0 = [0, 0, 0, 0], c1 = c0;
    const vert = (p: number[], uu: number, v: number, jd: number, n: number[], c4: number[]) => {
      pos.push(p[0], p[2], -p[1]); nor.push(n[0], n[1], n[2]); col.push(c[0], c[1], c[2]);
      uv.push(uu, v); road.push(cls, lanes, one, jd); road2.push(hw - slim(me.from, uu) - slim(me.to, len - uu), pcode); cut.push(c4[0], c4[1], c4[2], c4[3]);
    };
    for (let i = 0; i < rows.length - 1; i++) {
      const A = rows[i], B = rows[i + 1], mid = (A.u + B.u) / 2;
      if (ln.hidden.some(([a, b]) => mid > a && mid < b)) continue;
      const [l0, l1] = reach(ln.left, A.u, B.u), [m0, m1] = reach(ln.centre, A.u, B.u), [r0, r1] = reach(ln.right, A.u, B.u);
      // The dashes of the piece this step lies in, else of the nearest one (lane lines run on where the centre stops).
      let best = 0, bd = Infinity;
      ln.centre.forEach(([a, b], k) => { const d = Math.max(a - B.u + 0.01, A.u + 0.01 - b, 0); if (d < bd) { bd = d; best = k; } });
      const count = steps[best] ?? ((q: number) => q / 4.7);
      c0 = [l0, m0, r0, count(A.u)]; c1 = [l1, m1, r1, count(B.u)];
      // Strip between the two cross-sections, stepping along whichever is behind; normals per triangle (Three.js frame).
      type P = [number[], (typeof rows)[number]];
      const tri = (list: P[]) => {
        const [a, b, cc] = list.map((q) => q[0]);
        let [x, y, z] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], [x2, y2, z2] = [cc[0] - a[0], cc[1] - a[1], cc[2] - a[2]];
        const up = x * y2 - y * x2, s = up >= 0 ? 1 : -1, n = [(y * z2 - z * y2) * s, up * s, -(z * x2 - x * z2) * s], l = Math.hypot(n[0], n[1], n[2]);
        if (l < 1e-9) return;
        for (const [q, row] of up >= 0 ? list : [list[0], list[2], list[1]]) vert(q, row.u, q[3], row.jd, n.map((c) => c / l), row === A ? c0 : c1);
      };
      for (let i = 0, j = 0; i < A.cross.length - 1 || j < B.cross.length - 1;) {
        const p: P = [A.cross[i], A], q: P = [B.cross[j], B], pn = A.cross[i + 1], qn = B.cross[j + 1];
        if (pn && (!qn || p[0][3] + pn[3] >= q[0][3] + qn[3])) { tri([p, [pn, A], q]); i++; } else { tri([p, [qn, B], q]); j++; }
      }
      if (deck) {
        // Parapets (0.9 m) and the deck's side faces (0.8 m slab), in concrete grey (no markings: class 0).
        const save = [c[0], c[1], c[2]], cls0 = cls; c[0] = c[1] = c[2] = 0.55; (road as number[]);
        const wall = (a: number[], b: number[], z0a: number, z1a: number, z0b: number, z1b: number) => {
          const p1 = [a[0], a[1], z0a], p2 = [b[0], b[1], z0b], p3 = [b[0], b[1], z1b], p4 = [a[0], a[1], z1a];
          const ex = p2[0] - p1[0], ey = p2[1] - p1[1], el = Math.hypot(ex, ey) || 1, nx = ey / el, ny = -ex / el; // horizontal normal
          for (const [tri, sgn] of [[[p1, p2, p3, p1, p3, p4], 1], [[p1, p3, p2, p1, p4, p3], -1]] as [number[][], number][])
            for (const q of tri) { pos.push(q[0], q[2], -q[1]); nor.push(nx * sgn, 0, -ny * sgn); col.push(c[0], c[1], c[2]); uv.push(0, 0); road.push(0, 1, 0, 999); road2.push(hw, 0); cut.push(-9, -9, -9, 0); }
        };
        for (const [P, Q] of [[A.L, B.L], [B.R, A.R]] as [number[], number[]][]) { wall(P, Q, P[2], P[2] + 0.9, Q[2], Q[2] + 0.9); wall(Q, P, Q[2] - 0.8, Q[2], P[2] - 0.8, P[2]); }
        c[0] = save[0]; c[1] = save[1]; c[2] = save[2]; void cls0;
      }
    }
  }
  const f = (a: number[]) => new Float32Array(a);
  return { pos: f(pos), normal: f(nor), color: f(col), uv: f(uv), road: f(road), road2: f(road2), cut: f(cut) };
}

/** Height of the asphalt at a point (the top one where roads overlap), or null off the road: paint, bumps and islands lie on it. */
export function roadTop(a: RoadArrays): (x: number, y: number) => number | null {
  const cells = new Map<string, number[]>(), S = 8, p = a.pos;
  for (let i = 0; i < p.length; i += 9) {
    if (Math.abs(a.normal[i + 1]) < 0.5) continue; // bridge parapets
    const xs = [p[i], p[i + 3], p[i + 6]], ys = [-p[i + 2], -p[i + 5], -p[i + 8]];
    for (let cx = Math.floor(Math.min(...xs) / S); cx <= Math.floor(Math.max(...xs) / S); cx++) for (let cy = Math.floor(Math.min(...ys) / S); cy <= Math.floor(Math.max(...ys) / S); cy++) {
      const k = `${cx},${cy}`, l = cells.get(k); if (l) l.push(i); else cells.set(k, [i]);
    }
  }
  return (x, y) => {
    let best: number | null = null;
    for (const i of cells.get(`${Math.floor(x / S)},${Math.floor(y / S)}`) ?? []) {
      const x0 = p[i], y0 = -p[i + 2], x1 = p[i + 3], y1 = -p[i + 5], x2 = p[i + 6], y2 = -p[i + 8], d = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2);
      if (Math.abs(d) < 1e-6) continue;
      const s = ((y1 - y2) * (x - x2) + (x2 - x1) * (y - y2)) / d, t = ((y2 - y0) * (x - x2) + (x0 - x2) * (y - y2)) / d;
      if (s < -1e-4 || t < -1e-4 || s + t > 1.0001) continue;
      const z = s * p[i + 1] + t * p[i + 4] + (1 - s - t) * p[i + 7];
      if (best == null || z > best) best = z;
    }
    return best;
  };
}

export const roadTransfer = (a: RoadArrays) => [a.pos.buffer, a.normal.buffer, a.color.buffer, a.uv.buffer, a.road.buffer, a.road2.buffer, a.cut.buffer];
