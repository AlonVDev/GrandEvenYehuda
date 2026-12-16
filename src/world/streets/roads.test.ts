import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { terrainFn } from '../mesher.ts';
import type { Road, TileData } from '../types.ts';
import { junctionNodes, lanesOf, markingClass, roadRibbons } from './roads.ts';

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
    assert.ok(Math.abs(r.uv[i * 2 + 1]) >= r.road2[i * 2] - 1e-5, 'v reaches at least the carriageway edge');
  }
});

test('parking strips widen the ribbon to the asphalt edge on their side only', () => {
  const r = { id: 'p', kind: 'residential', w: 6, pts: [[0, 0], [20, 0]] as [number, number][], parking: { left: { type: 'parallel', width_m: 2.3 }, right: { type: 'none', width_m: 0 } } } as Road;
  const a = roadRibbons([r], () => 50);
  const vs = Array.from(a.uv).filter((_, i) => i % 2 === 1);
  assert.ok(Math.abs(Math.max(...vs) - 5.3) < 1e-5 && Math.abs(Math.min(...vs) + 3) < 1e-5);
  assert.equal(a.road2[1], 1 * 4 + 0, 'parking code left parallel, right none');
});
