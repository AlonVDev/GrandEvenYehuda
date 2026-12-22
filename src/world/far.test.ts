import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { farMesh } from './far.ts';
import type { Skyline } from './types.ts';

test('skyline.json builds a tagged far mesh for the whole town', () => {
  const sky: Skyline = JSON.parse(readFileSync(new URL('../../data/chunks/skyline.json', import.meta.url), 'utf8'));
  const minIx = Math.min(...sky.tiles.map((t) => t.ix)), minIy = Math.min(...sky.tiles.map((t) => t.iy));
  const m = farMesh(sky, minIx, minIy);
  const verts = m.pos.length / 3;
  assert.equal(m.tile.length, verts * 2);
  assert.equal(m.color.length, m.pos.length);
  assert.ok(m.pos.every(Number.isFinite));
  // Ground (8x8 quads per tile) plus at least walls and a roof per building.
  assert.ok(verts > sky.tiles.length * 64 * 4 + sky.buildings.length * 12);
  assert.equal(m.index.length % 3, 0);
  assert.ok(m.cells.length / 9 < 60, 'few blocks');
  for (let i = 0; i < m.tile.length; i++) assert.ok(m.tile[i] >= 0 && Number.isInteger(m.tile[i]));
  // Elevations stay in a plausible band for Even Yehuda (sea level to ~100 m).
  for (let i = 1; i < m.pos.length; i += 3) assert.ok(m.pos[i] > -5 && m.pos[i] < 120);
  // Far ground takes each tile's land-use colour (request 7): more than one colour in the first 64 quads per tile.
  const cols = new Set<string>();
  for (let t = 0; t < sky.tiles.length; t++) { const i = t * 64 * 4 * 3; cols.add(`${m.color[i]},${m.color[i + 1]},${m.color[i + 2]}`); }
  assert.ok(cols.size > 3, `${cols.size} ground colours`);
});
