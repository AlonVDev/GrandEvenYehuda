// Spatial cells inside a tile: triangles sorted by a square grid cell, so the main thread can draw (frustum and
// distance culling) and collide with small pieces of a tile that share one set of vertex buffers.
// Pure: runs in the worker and in node tests. Positions are in the Three.js frame (x, elevation, -y).

/** Floats per cell row: parent cell id (2 x 2 cells), first index, index count, box min x y z, box max x y z. */
export const CELL_STRIDE = 9;
export interface CellIndex { index: Uint32Array; cells: Float32Array }
export interface Box { min: [number, number, number]; max: [number, number, number] }
export interface CellRange extends Box { start: number; count: number }

/** The tile a mesh belongs to, by its smallest x and z: parts sticking out of it go to its border cells. */
export type Origin = [number, number];
export const originOf = (t: { ix: number; iy: number }): Origin => [t.ix * 256, -(t.iy + 1) * 256];
const grid = (v: number, size: number, o?: number) => Math.floor((o == null ? v : Math.min(o + 255.9, Math.max(o, v))) / size);

/** Sort triangles by grid cell (of their centroid). Cells of one parent (2 x 2) are neighbours in the index. */
export function cellsOf(pos: ArrayLike<number>, index: ArrayLike<number>, size: number, o?: Origin): CellIndex {
  const groups = new Map<string, { key: number[]; tris: number[] }>();
  for (let i = 0; i < index.length; i += 3) {
    let x = 0, z = 0;
    for (let k = 0; k < 3; k++) { x += pos[index[i + k] * 3]; z += pos[index[i + k] * 3 + 2]; }
    const cx = grid(x / 3, size, o?.[0]), cz = grid(z / 3, size, o?.[1]), k = `${cx},${cz}`;
    let g = groups.get(k);
    if (!g) groups.set(k, (g = { key: [cx >> 1, cz >> 1, cx, cz], tris: [] }));
    g.tris.push(i);
  }
  const list = [...groups.values()].sort((a, b) => a.key[0] - b.key[0] || a.key[1] - b.key[1] || a.key[2] - b.key[2] || a.key[3] - b.key[3]);
  const out = new Uint32Array(index.length), cells = new Float32Array(list.length * CELL_STRIDE);
  let n = 0, parent = -1, last = '';
  list.forEach((g, c) => {
    const p = `${g.key[0]},${g.key[1]}`, box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], start = n;
    if (p !== last) { parent++; last = p; }
    for (const i of g.tris) for (let k = 0; k < 3; k++) {
      const v = index[i + k]; out[n++] = v;
      for (let a = 0; a < 3; a++) { box[a] = Math.min(box[a], pos[v * 3 + a]); box[a + 3] = Math.max(box[a + 3], pos[v * 3 + a]); }
    }
    cells.set([parent, start, n - start, ...box], c * CELL_STRIDE);
  });
  return { index: out, cells };
}

/** Cell rows as ranges; `merge` joins the 2 x 2 cells of a parent into one range. */
export function ranges(cells: Float32Array, merge = false): CellRange[] {
  const out: CellRange[] = [];
  let last = -1;
  for (let i = 0; i < cells.length; i += CELL_STRIDE) {
    const [p, start, count, x0, y0, z0, x1, y1, z1] = cells.subarray(i, i + CELL_STRIDE), o = out[out.length - 1];
    if (merge && o && p === last) {
      o.count += count;
      o.min = [Math.min(o.min[0], x0), Math.min(o.min[1], y0), Math.min(o.min[2], z0)]; o.max = [Math.max(o.max[0], x1), Math.max(o.max[1], y1), Math.max(o.max[2], z1)];
    } else out.push({ start, count, min: [x0, y0, z0], max: [x1, y1, z1] });
    last = p;
  }
  return out;
}

/** Horizontal distance from a point to a box (0 inside). */
export const boxDist = (b: Box, x: number, z: number) => Math.hypot(Math.max(b.min[0] - x, 0, x - b.max[0]), Math.max(b.min[2] - z, 0, z - b.max[2]));

/** Join the vertices two neighbouring triangles share (the two halves of a quad): a third fewer vertices.
 * `attrs`: arrays with their item sizes, position first; the attribute at `loose` (normals) may differ by rounding. */
export function weld(attrs: [number[], number][], loose = 1): { index: Uint32Array; out: Float32Array[] } {
  const n = attrs[0][0].length / attrs[0][1], index = new Uint32Array(n), keep: number[] = [];
  const same = (a: number, b: number) => {
    for (let k = 0; k < attrs.length; k++) {
      const [arr, s] = attrs[k], tol = k === loose ? 1e-4 : 0;
      for (let j = 0; j < s; j++) if (Math.abs(arr[a * s + j] - arr[b * s + j]) > tol) return false;
    }
    return true;
  };
  for (let i = 0; i < n; i++) {
    const tri = i - (i % 3);
    let hit = -1;
    for (let j = tri - 3; j >= 0 && j < tri; j++) if (same(i, j)) { hit = index[j]; break; }
    index[i] = hit >= 0 ? hit : keep.push(i) - 1;
  }
  return { index, out: attrs.map(([arr, s]) => { const o = new Float32Array(keep.length * s); keep.forEach((v, i) => { for (let j = 0; j < s; j++) o[i * s + j] = arr[v * s + j]; }); return o; }) };
}

/** Pack unit normals into signed bytes, padded to 4 (GPU alignment). */
export function packNormals(n: Float32Array): Int8Array {
  const o = new Int8Array((n.length / 3) * 4);
  for (let i = 0, j = 0; i < n.length; i += 3, j += 4) for (let k = 0; k < 3; k++) o[j + k] = Math.round(n[i + k] * 127);
  return o;
}

/** Instanced small parts (window ledges, bars) sorted by cell: 4 x 4 matrices, colours (4 bytes), cell rows. */
export interface PartArrays { mat: Float32Array; col: Uint8Array; cells: Float32Array }
/** `list`: 19 numbers per part: 16 matrix values, linear r g b. The box is grown by `pad` for the part's own size. */
export function partCells(list: number[], size: number, pad = 2, o?: Origin): PartArrays {
  const S = 19, groups = new Map<string, number[]>();
  for (let i = 0; i < list.length; i += S) {
    const k = `${grid(list[i + 12], size, o?.[0])},${grid(list[i + 14], size, o?.[1])}`;
    const g = groups.get(k); if (g) g.push(i); else groups.set(k, [i]);
  }
  const n = list.length / S, mat = new Float32Array(n * 16), col = new Uint8Array(n * 4).fill(255), cells = new Float32Array(groups.size * CELL_STRIDE);
  let j = 0, c = 0;
  for (const g of groups.values()) {
    const start = j, box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (const i of g) {
      for (let k = 0; k < 16; k++) mat[j * 16 + k] = list[i + k];
      for (let k = 0; k < 3; k++) { col[j * 4 + k] = Math.round(list[i + 16 + k] * 255); box[k] = Math.min(box[k], list[i + 12 + k] - pad); box[k + 3] = Math.max(box[k + 3], list[i + 12 + k] + pad); }
      j++;
    }
    cells.set([c, start, j - start, ...box], c++ * CELL_STRIDE);
  }
  return { mat, col, cells };
}
