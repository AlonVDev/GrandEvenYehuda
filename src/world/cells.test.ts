import assert from 'node:assert/strict';
import { test } from 'node:test';
import { boxDist, cellsOf, partCells, ranges, weld } from './cells.ts';
import { GRASS_CELL, GRASS_STRIDE, binGrass } from './grass.ts';

// 60 quads scattered over a tile as loose triangles.
const pos: number[] = [], nor: number[] = [];
for (let i = 0; i < 60; i++) { const x = (i * 37) % 250, z = -((i * 91) % 250); for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { pos.push(x + a, 5, z + b); nor.push(0, 1, 0); } }
const tris = (p: ArrayLike<number>, idx: ArrayLike<number>) => Array.from({ length: idx.length / 3 }, (_, t) => [0, 1, 2].map((k) => [0, 1, 2].map((a) => p[idx[t * 3 + k] * 3 + a]).join()).join('|')).sort();

test('weld: quads share two vertices and the triangles stay the same', () => {
  const { index, out } = weld([[pos, 3], [nor, 3]]);
  assert.equal(out[0].length / 3, 60 * 4);
  assert.deepEqual(tris(out[0], index), tris(pos, Array.from({ length: pos.length / 3 }, (_, i) => i)));
});

test('cellsOf: ranges cover every triangle once, boxes hold their triangles, parents join 2 x 2 cells', () => {
  const { index, out } = weld([[pos, 3], [nor, 3]]), c = cellsOf(out[0], index, 64);
  assert.deepEqual(tris(out[0], c.index), tris(out[0], index));
  for (const merge of [false, true]) {
    const r = ranges(c.cells, merge);
    let n = 0;
    for (const x of r) {
      assert.equal(x.start, n); n += x.count;
      for (let i = x.start; i < x.start + x.count; i++) assert.equal(boxDist(x, out[0][c.index[i] * 3], out[0][c.index[i] * 3 + 2]), 0);
    }
    assert.equal(n, index.length);
    assert.ok(r.length <= (merge ? 6 : 20), `${r.length} cells`);
  }
});

test('cellsOf: with an origin, parts sticking out of the tile stay in its border cells', () => {
  const p = [-9, 0, -300, -8, 0, -300, -8, 0, -299, 260, 0, 5, 261, 0, 5, 261, 0, 6, 100, 0, -100, 101, 0, -100, 101, 0, -99];
  const r = ranges(cellsOf(p, [0, 1, 2, 3, 4, 5, 6, 7, 8], 64, [0, -256]).cells);
  assert.equal(r.length, 3); assert.equal(ranges(cellsOf(p, [0, 1, 2, 3, 4, 5, 6, 7, 8], 256, [0, -256]).cells).length, 1);
});

test('partCells and binGrass keep every item, in its own square', () => {
  const list: number[] = [], g: number[] = [];
  for (let i = 0; i < 40; i++) { const m = new Array(19).fill(0.5); m[12] = (i * 53) % 256; m[14] = (i * 29) % 256; list.push(...m); g.push(m[12], i, m[14], 0); }
  const p = partCells(list, 64);
  assert.equal(ranges(p.cells).reduce((s, r) => s + r.count, 0), 40);
  for (const r of ranges(p.cells)) for (let i = r.start; i < r.start + r.count; i++) assert.equal(boxDist(r, p.mat[i * 16 + 12], p.mat[i * 16 + 14]), 0);
  const b = binGrass(new Float32Array(g), 0, 0), seen = new Set<number>();
  for (let c = 0; c < 256; c++) for (let i = b.start[c]; i < b.start[c + 1]; i++) {
    seen.add(b.pts[i * GRASS_STRIDE + 1]);
    assert.equal(Math.floor(b.pts[i * GRASS_STRIDE + 2] / GRASS_CELL) * 16 + Math.floor(b.pts[i * GRASS_STRIDE] / GRASS_CELL), c);
  }
  assert.equal(seen.size, 40);
});
