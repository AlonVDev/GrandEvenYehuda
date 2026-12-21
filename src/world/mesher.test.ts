import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Soup, heightAt, orientedBox, pointInRing } from './geom.ts';
import { SPECIES, TREE_STRIDE, specSigns, building, ground, junctions, mapLabels, nearestRoad, protectedIds, roads, signPois, signs, terrainFn, treeSize, trees } from './mesher.ts';
import type { TileData } from './types.ts';

const tile: TileData = JSON.parse(readFileSync(new URL('../../data/sample/c_0_0.json', import.meta.url), 'utf8'));

/** Every triangle's normal (Three.js frame) for checking winding. */
function normals(pos: Float32Array) {
  const out: [number, number, number][] = [];
  for (let i = 0; i < pos.length; i += 9) {
    const a = [pos[i + 3] - pos[i], pos[i + 4] - pos[i + 1], pos[i + 5] - pos[i + 2]];
    const b = [pos[i + 6] - pos[i], pos[i + 7] - pos[i + 1], pos[i + 8] - pos[i + 2]];
    out.push([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]);
  }
  return out;
}

test('terrain sampling hits grid points and edges', () => {
  const cm = tile.terrain.cm, [x0, y0] = tile.bounds;
  assert.equal(heightAt(cm, x0, y0, x0, y0), cm[0] / 100);
  assert.equal(heightAt(cm, x0, y0, x0 + 256, y0 + 256), cm[33 * 33 - 1] / 100);
  assert.equal(heightAt(cm, x0, y0, x0 + 8, y0), cm[1] / 100); // column 1 is 8 m east
  assert.equal(heightAt(cm, x0, y0, x0, y0 + 8), cm[33] / 100); // row 1 is 8 m north
});

test('box building: walls face outward, flat roof faces up', () => {
  const s = new Soup();
  building(s, { id: 'w1', type: 'yes', roof: 'flat', h: 6, ring: [[0, 0], [10, 0], [10, 10], [0, 10]] }, () => 50);
  const { pos } = s.out();
  for (const [i, n] of normals(pos).entries()) {
    const cx = (pos[i * 9] + pos[i * 9 + 3] + pos[i * 9 + 6]) / 3, cz = (pos[i * 9 + 2] + pos[i * 9 + 5] + pos[i * 9 + 8]) / 3;
    const out = (cx - 5) * n[0] + (cz + 5) * n[2] + n[1]; // centre is (5, -5) in Three frame
    assert.ok(out > 0, `triangle ${i} faces inward`);
  }
});

test('clockwise rings and hipped roofs still face outward', () => {
  const s = new Soup();
  building(s, { id: 'w2', type: 'house', roof: 'hipped', h: 7, ring: [[0, 0], [0, 8], [12, 8], [12, 0]] }, () => 0);
  const { pos } = s.out();
  for (const [i, n] of normals(pos).entries()) {
    const cx = (pos[i * 9] + pos[i * 9 + 3] + pos[i * 9 + 6]) / 3, cz = (pos[i * 9 + 2] + pos[i * 9 + 5] + pos[i * 9 + 8]) / 3;
    assert.ok((cx - 6) * n[0] + (cz + 4) * n[2] + n[1] * 0.01 > -1e-6, `triangle ${i} faces inward`);
  }
  // Walls keep the floors (h minus the data's 1 m roof allowance); the 2.4 m roof (0.6 x half-width 4) rises above.
  const ys = pos.filter((_, k) => k % 3 === 1);
  assert.ok(Math.abs(Math.max(...ys) - 8.4) < 1e-5, `ridge at ${Math.max(...ys)}`);
  assert.ok(ys.some((y) => Math.abs(y - 6) < 1e-5), 'eave at h - 1');
});

test('oriented box of a rotated rectangle', () => {
  const r: [number, number][] = [[0, 0], [8, 6], [5, 10], [-3, 4]];
  const b = orientedBox(r);
  assert.ok(Math.abs(b.a - 5) < 1e-6 && Math.abs(b.b - 2.5) < 1e-6);
});

test('sample tile meshes without NaN and roads lie above terrain', () => {
  const hAt = terrainFn(tile);
  const r = new Soup(); roads(r, tile.roads, hAt);
  const b = new Soup(); for (const x of tile.buildings) building(b, x, hAt);
  for (const arr of [r.out().pos, b.out().pos, ground(tile).pos, trees(tile, hAt)]) assert.ok(arr.length && arr.every(Number.isFinite));
  const rp = r.out().pos;
  for (let i = 0; i < rp.length; i += 3) assert.ok(rp[i + 1] >= hAt(rp[i], -rp[i + 2]) + 0.05);
  const t = trees(tile, hAt);
  for (let i = 0; i < t.length; i += TREE_STRIDE) assert.ok(!tile.buildings.some((x) => pointInRing(t[i], -t[i + 2], x.ring)));
});

test('signs and protected ids for named POIs', () => {
  const t: TileData = JSON.parse(readFileSync(new URL('../../data/chunks/c_3_0.json', import.meta.url), 'utf8'));
  assert.ok(signPois(t).length > 3);
  const pois = signPois(t), s = signs(t, terrainFn(t), pois);
  assert.ok(s.pos.length > 0 && s.pos.every(Number.isFinite));
  const ids = protectedIds(t);
  for (const p of pois) assert.ok(ids.includes(p.id));
});

test('street-name poles at junctions of named streets, in the chosen language', () => {
  const t: TileData = JSON.parse(readFileSync(new URL('../../data/chunks/c_3_0.json', import.meta.url), 'utf8'));
  const he = junctions(t, 'he'), en = junctions(t, 'en');
  assert.ok(he.length > 0 && he.length === en.length);
  for (const j of he) {
    assert.ok(j.streets.length >= 2 && j.streets.length <= 3);
    assert.ok(j.x >= t.bounds[0] && j.x < t.bounds[2] && j.y >= t.bounds[1] && j.y < t.bounds[3]);
    assert.equal(new Set(j.streets.map((s) => s.name)).size, j.streets.length);
  }
  for (let a = 0; a < he.length; a++) for (let b = a + 1; b < he.length; b++) assert.ok(Math.hypot(he[a].x - he[b].x, he[a].y - he[b].y) >= 25);
  assert.ok(en.some((j) => j.streets.some((s) => /^[A-Za-z]/.test(s.text))));
  const s = signs(t, terrainFn(t), [], he);
  assert.ok(s.pos.length > 0 && s.pos.every(Number.isFinite) && s.uv.every((v) => v >= 0 && v <= 1));
  assert.ok(s.texts.every((x) => x.street));
});

test('ring records (outside the play area) are decor: no street signs, POI boards, map labels or spawn roads', () => {
  const [x0, y0] = tile.bounds;
  assert.ok(junctions(tile, 'he').length && signPois(tile).length, 'sample has junctions and POIs to start with');
  const ring: TileData = structuredClone(tile);
  for (const r of ring.roads) r.ring = true;
  for (const p of ring.pois) p.ring = true;
  assert.equal(junctions(ring, 'he').length, 0);
  assert.equal(signPois(ring).length, 0);
  assert.ok(!mapLabels(ring, 'he').some((l) => l.kind === 'street' || l.kind === 'poi'));
  assert.equal(nearestRoad(ring, x0 + 128, y0 + 128), null);
  assert.ok(nearestRoad(tile, x0 + 128, y0 + 128));
  // Named ring POIs still count as protected: protecting more is always safe.
  assert.deepEqual(protectedIds(ring).sort(), protectedIds(tile).sort());
});

test('ring trees are drawn', () => {
  const hAt = terrainFn(tile), base = trees(tile, hAt).length / TREE_STRIDE;
  const t: TileData = { ...tile, ring_trees: [[tile.bounds[0] + 3, tile.bounds[1] + 3], [tile.bounds[0] + 9, tile.bounds[1] + 3]] };
  assert.equal(trees(t, hAt).length / TREE_STRIDE, base + 2);
});

test('Overture places marked protected are protected ids', () => {
  const t: TileData = { ...tile, pois: [...tile.pois, { id: 'ov_test', kind: 'overture:cafe', x: tile.bounds[0] + 5, y: tile.bounds[1] + 5, protected: true }] };
  assert.ok(protectedIds(t).includes('ov_test'));
});

test('canopy tiles: real trees only, sized from their crown radius with a little spread', () => {
  const t: TileData = JSON.parse(readFileSync(new URL('../../data/chunks/c_3_0.json', import.meta.url), 'utf8'));
  assert.ok(t.trees_complete && t.trees_v2?.length);
  const out = trees(t, terrainFn(t));
  assert.equal(out.length / TREE_STRIDE, t.trees_v2!.length + (t.ring_trees_v2 ?? t.ring_trees ?? []).length, 'no placeholders');
  // Broadleaf trees keep their data crown radius (small spread); species come from trees_sp.
  for (let i = 0; i < t.trees_v2!.length; i++) {
    const sp = SPECIES[out[i * TREE_STRIDE + 6]], r: number = t.trees_v2![i][2], cr = out[i * TREE_STRIDE + 3], h = out[i * TREE_STRIDE + 4];
    if (t.trees_sp) assert.equal(sp, t.trees_sp[i]);
    if (sp === 'ficus' || sp === 'jacaranda') assert.ok(Math.abs(cr - r) <= r * 0.09, `crown ${cr} vs ${r}`);
    assert.ok(h > 2 && h < 16, `${sp} height ${h}`);
  }
  const hs = new Set(Array.from({ length: 50 }, (_, i) => treeSize(i * 7.3, i * 3.1, 3.5)[1].toFixed(3)));
  assert.ok(hs.size > 30, 'heights vary');
  for (const [x, y] of [[0, 0], [1e4, -1e4]]) for (const r of [0.5, 3.5, 12]) for (const sp of SPECIES) for (const v of treeSize(x, y, r, sp)) assert.ok(Number.isFinite(v) && v > 0);
});

test('sign boards: only signs written in a building spec, no shop or POI boards', () => {
  const t: TileData = JSON.parse(readFileSync(new URL('../../data/chunks/c_2_0.json', import.meta.url), 'utf8'));
  const s = specSigns(t, 'he');
  const withSpec = t.buildings.filter((b) => (b as { spec?: { signs?: unknown[] } }).spec?.signs?.length).length;
  assert.ok(s.length >= withSpec && s.every((p) => p.kind === 'spec:sign'));
  assert.ok(!s.some((p) => t.pois.some((q) => q.id === p.id)), 'no POI from the tile');
});

test('jacaranda, pine and eucalyptus keep their own height range', () => {
  for (const [sp, lo, hi] of [['jacaranda', 7, 10], ['pine', 9, 14], ['eucalyptus', 14, 20]] as const)
    for (let i = 0; i < 60; i++) { const [cr, h] = treeSize(i * 7.3, i * 3.1, 0.5 + i / 5, sp); assert.ok(h >= lo && h <= hi && cr > h * 0.2 && cr < h * 0.7); }
});
