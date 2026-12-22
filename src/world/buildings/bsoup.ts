// Triangle soup for generated buildings: position, normal, tint colour, wall/roof UV in metres, texture layer and
// the window pattern the shader paints (see material.ts). Input in the data frame, stored in the Three.js frame.
import { packNormals, weld } from '../cells.ts';
import type { XY } from '../types.ts';

export type V3 = [number, number, number];
export type RGB = [number, number, number];
/** Window pattern for a wall: floor height, bay width, floor count, height of floor 0 above the wall's v = 0,
 * window width share of a bay, flags (1 = shop front on the ground
 * floor, 2 = window sill, 4 = shutter box, 8 = bars). bay 0 = no windows. */
export type Win = [number, number, number, number, number, number];
export interface Paint { col: RGB; layer: number; win?: Win }
const NO_WIN: Win = [0, 0, 0, 0, 0, 0];

export class BSoup {
  pos: number[] = [];
  nor: number[] = [];
  col: number[] = [];
  uv: number[] = [];
  layer: number[] = [];
  win: number[] = [];
  win2: number[] = [];
  /** Fine parts drawn as instances of one unit piece (FINE geometries in tiles.ts), only close to the camera:
   * window ledges and window bars. 19 numbers each: 4 x 4 matrix (Three.js frame), linear colour. */
  ledges: number[] = [];
  bars: number[] = [];
  /** Fence panels and gates, and loose hedge twigs (gardens.ts CARD_STRIDE), drawn by ../gardencards.ts. */
  cards: number[] = [];
  twigs: number[] = [];

  /** One triangle with explicit uvs (metres). Its face normal is used for all three vertices. */
  tri(a: V3, b: V3, c: V3, ua: XY, ub: XY, uc: XY, p: Paint) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) return;
    nx /= l; ny /= l; nz /= l;
    const w = p.win ?? NO_WIN;
    for (const [q, t] of [[a, ua], [b, ub], [c, uc]] as [V3, XY][]) {
      this.pos.push(q[0], q[2], -q[1]);
      this.nor.push(nx, nz, -ny);
      this.col.push(p.col[0], p.col[1], p.col[2]);
      this.uv.push(t[0], t[1]);
      this.layer.push(p.layer);
      this.win.push(w[0], w[1], w[2], w[3]);
      this.win2.push(w[4], w[5]);
    }
  }

  /** One triangle with its own normals and colours per corner (hedges); no windows. */
  smooth(a: V3, b: V3, c: V3, na: V3, nb: V3, nc: V3, ca: RGB, cb: RGB, cc: RGB, ua: XY, ub: XY, uc: XY, layer: number) {
    for (const [q, n, k, t] of [[a, na, ca, ua], [b, nb, cb, ub], [c, nc, cc, uc]] as [V3, V3, RGB, XY][]) {
      this.pos.push(q[0], q[2], -q[1]); this.nor.push(n[0], n[2], -n[1]); this.col.push(k[0], k[1], k[2]);
      this.uv.push(t[0], t[1]); this.layer.push(layer); this.win.push(0, 0, 0, 0); this.win2.push(0, 0);
    }
  }

  quad(a: V3, b: V3, c: V3, d: V3, ua: XY, ub: XY, uc: XY, ud: XY, p: Paint) {
    this.tri(a, b, c, ua, ub, uc, p);
    this.tri(a, c, d, ua, uc, ud, p);
  }

  /** Vertical wall from p to q (outward = right-hand side for a CCW ring), uv: u along the wall from p, v = z - v0. */
  wall(p: XY, q: XY, z0: number, z1: number, v0: number, paint: Paint, zq0 = z0, zq1 = z1) {
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    this.quad([p[0], p[1], z0], [q[0], q[1], zq0], [q[0], q[1], zq1], [p[0], p[1], z1],
      [0, z0 - v0], [L, zq0 - v0], [L, zq1 - v0], [0, z1 - v0], paint);
  }

  /** Horizontal triangle, facing up or down; uv = world x, y. */
  flat(a: V3, b: V3, c: V3, p: Paint, up = true) {
    const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const [x, y] = cross >= 0 === up ? [b, c] : [c, b];
    this.tri(a, x, y, [a[0], a[1]], [x[0], x[1]], [y[0], y[1]], p);
  }

  /** Box on the ground plane, axis u, half sizes hu, hv; faces: walls and top (bottom optional). */
  box(cx: number, cy: number, u: XY, hu: number, hv: number, z0: number, z1: number, p: Paint, bottom = false) {
    const v: XY = [-u[1], u[0]];
    const c = (su: number, sv: number): XY => [cx + u[0] * hu * su + v[0] * hv * sv, cy + u[1] * hu * su + v[1] * hv * sv];
    const r = [c(-1, -1), c(1, -1), c(1, 1), c(-1, 1)];
    for (let i = 0; i < 4; i++) this.wall(r[i], r[(i + 1) % 4], z0, z1, z0, p);
    const at = (q: XY, z: number): V3 => [q[0], q[1], z];
    this.flat(at(r[0], z1), at(r[1], z1), at(r[2], z1), p); this.flat(at(r[0], z1), at(r[2], z1), at(r[3], z1), p);
    if (bottom) { this.flat(at(r[0], z0), at(r[1], z0), at(r[2], z0), p, false); this.flat(at(r[0], z0), at(r[2], z0), at(r[3], z0), p, false); }
  }

  /** Thin ledge on a wall (sill, shutter box): front, top and bottom faces only; the ends are too small to see. */
  ledge(cx: number, cy: number, u: XY, hu: number, depth: number, z0: number, z1: number, p: Paint) {
    fine(this.ledges, cx, cy, u, hu, depth, z0, z1, p);
  }

  /** Window bar: a thin upright with its back `off` m from the wall; front and side faces. */
  bar(cx: number, cy: number, u: XY, hu: number, depth: number, z0: number, z1: number, p: Paint) { fine(this.bars, cx, cy, u, hu, depth, z0, z1, p); }

  /** Vertical prism (cylinder approximation) with n sides. */
  cylinder(cx: number, cy: number, r: number, z0: number, z1: number, p: Paint, n = 8) {
    const pt = (k: number): XY => [cx + r * Math.cos((k / n) * Math.PI * 2), cy + r * Math.sin((k / n) * Math.PI * 2)];
    for (let k = 0; k < n; k++) {
      const a = pt(k), b = pt(k + 1);
      this.wall(a, b, z0, z1, z0, p);
      this.flat([cx, cy, z1], [a[0], a[1], z1], [b[0], b[1], z1], p);
    }
  }

  get count() { return this.pos.length / 3; }

  /** Indexed arrays (quads share two vertices), normals packed to bytes. */
  out(): BuildingArrays {
    const { index, out: [pos, nor, color, uv, layer, win, win2] } = weld([[this.pos, 3], [this.nor, 3], [this.col, 3], [this.uv, 2], [this.layer, 1], [this.win, 4], [this.win2, 2]]);
    return { pos, normal: packNormals(nor), color, uv, layer, win, win2, index, cells: new Float32Array(0) };
  }
}

export interface BuildingArrays {
  pos: Float32Array; /** 4 signed bytes */ normal: Int8Array; color: Float32Array; uv: Float32Array; layer: Float32Array; win: Float32Array; win2: Float32Array;
  /** Triangles, sorted by grid cell when `cells` is filled (cells.ts). */
  index: Uint32Array; cells: Float32Array;
}

/** Unit piece: x -1..1 along the wall, y 0..1 up, z 0..1 outwards; `u` runs along the wall with outside on its right. */
function fine(list: number[], cx: number, cy: number, u: XY, hu: number, depth: number, z0: number, z1: number, p: Paint) {
  list.push(u[0] * hu, 0, -u[1] * hu, 0, 0, z1 - z0, 0, 0, u[1] * depth, 0, u[0] * depth, 0, cx, z0, -cy, 1, p.col[0], p.col[1], p.col[2]);
}
export const buildingTransfer = (a: BuildingArrays) => [a.pos.buffer, a.normal.buffer, a.color.buffer, a.uv.buffer, a.layer.buffer, a.win.buffer, a.win2.buffer, a.index.buffer, a.cells.buffer];
