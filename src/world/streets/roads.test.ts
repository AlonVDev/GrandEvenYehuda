import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { CAR_ROADS, groundFn, terrainFn } from '../mesher.ts';
import type { Road, TileData } from '../types.ts';
import { junctionNodes, lanesOf, markingClass, roadRibbons, roadTop } from './roads.ts';

const tile: TileData = JSON.parse(readFileSync(new URL('../../../data/chunks/c_3_0.json', import.meta.url), 'utf8'));
const road = (o: Partial<Road>): Road => ({ id: 'r', kind: 'residential', w: 7, pts: [[0, 0], [10, 0]], ...o });

test('marking classes and lanes by road class and width', () => {
  assert.equal(markingClass(road({ kind: 'service' })), 0);
  assert.equal(markingClass(road({ w: 4.5 })), 0);
  assert.equal(markingClass(road({})), 1);
  assert.equal(markingClass(road({ kind: 'tertiary' })), 2);
  assert.equal(markingClass(road({ kind: 'primary' })), 3);
  assert.equal(markingClass(road({ kind: 'trunk_link' })), 5);
  assert.equal(lanesOf(road({ w: 7 })), 2);
  assert.equal(lanesOf(road({ w: 7, oneway: 1 })), 2);
  assert.equal(lanesOf(road({ w: 3.5, oneway: 1 })), 1);
  assert.equal(lanesOf(road({ w: 13 })), 4);
});

test('junctions: a T meeting counts, a plain way split does not', () => {
  const a = road({ nodes: [1, 2], pts: [[0, 0], [10, 0]] }), b = road({ nodes: [2, 3], pts: [[10, 0], [20, 0]] });
  assert.equal(junctionNodes([a, b]).length, 0);
  const c = road({ nodes: [2, 4], pts: [[10, 0], [10, 10]] });
  assert.deepEqual(junctionNodes([a, b, c]), [[10, 0]]);
});

test('ribbons for a real tile: finite, facing up, uv across within the half width', () => {
  const r = roadRibbons(tile.roads, terrainFn(tile));
  const n = r.pos.length / 3;
  assert.ok(n > 300);
  assert.equal(r.uv.length, n * 2); assert.equal(r.road.length, n * 4);
  for (const a of Object.values(r)) assert.ok(a.every(Number.isFinite));
  for (let i = 0; i < n; i++) {
    assert.ok(r.normal[i * 3 + 1] > 0.5, 'faces up');
    assert.ok(Math.abs(r.uv[i * 2 + 1]) <= r.road2[i * 2] + 6, 'v stays on the asphalt');
  }
  const flat = roadRibbons([road({ w: 7 })], () => 50); // no bulge: two edges only
  for (let i = 1; i < flat.uv.length; i += 2) assert.ok(Math.abs(Math.abs(flat.uv[i]) - 3.5) < 1e-5);
});

test('parking strips widen the ribbon to the asphalt edge on their side only', () => {
  const r = { id: 'p', kind: 'residential', w: 6, pts: [[0, 0], [20, 0]] as [number, number][], parking: { left: { type: 'parallel', width_m: 2.3 }, right: { type: 'none', width_m: 0 } } } as Road;
  const a = roadRibbons([r], () => 50);
  const vs = Array.from(a.uv).filter((_, i) => i % 2 === 1);
  assert.ok(Math.abs(Math.max(...vs) - 5.3) < 1e-5 && Math.abs(Math.min(...vs) + 3) < 1e-5);
  assert.equal(a.road2[1], 1 * 4 + 0, 'parking code left parallel, right none');
});

test('the asphalt never sinks under the drawn ground, centre lines included, and stays cheap', () => {
  const gAt = groundFn(tile), hAt = terrainFn(tile), all = roadRibbons(tile.roads, hAt, gAt);
  let low = Infinity, n = 0;
  for (const r of tile.roads) {
    if (r.bridge || r.tunnel) continue;
    const a = roadRibbons([r], hAt, gAt); if (!a.pos.length) continue;
    const top = roadTop(a);
    for (let i = 0; i < r.pts.length - 1; i++) {
      const [p, q] = [r.pts[i], r.pts[i + 1]], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      for (let s = 0.5; s < l; s += 0.5) { const x = p[0] + ((q[0] - p[0]) * s) / l, y = p[1] + ((q[1] - p[1]) * s) / l, z = top(x, y); if (z == null) continue; low = Math.min(low, z - gAt(x, y)); n++; }
    }
  }
  assert.ok(n > 1000 && low > 0.015, `lowest ${low.toFixed(3)} m of ${n} points`);
  const before = tile.roads.reduce((s, r) => s + (CAR_ROADS.has(r.kind) && !r.tunnel ? r.pts.slice(1).reduce((k, p, i) => k + 2 * Math.max(1, Math.ceil(Math.hypot(p[0] - r.pts[i][0], p[1] - r.pts[i][1]) / 4)), 0) : 0), 0);
  assert.ok(all.pos.length / 9 < before * 2.2, `${all.pos.length / 9} triangles, plain ${before}`);
});

test('roadTop: the height of the ribbon on the road, null beside it', () => {
  const top = roadTop(roadRibbons([road({ pts: [[0, 0], [20, 0]] })], () => 50));
  assert.ok(Math.abs(top(10, 1)! - 50.09) < 1e-4); assert.equal(top(10, 6), null);
});

test('road shader: whole numbers carried per vertex are rounded before they are compared', () => {
  const src = readFileSync(new URL('./material.ts', import.meta.url), 'utf8');
  for (const v of ['vRoad.x', 'vRoad.y', 'vRoad2.y']) for (const m of src.matchAll(new RegExp(v.replace('.', '\\.') + '(.{6})', 'g'))) assert.equal(m[1], ' + 0.5', `${v}${m[1]}`);
});
