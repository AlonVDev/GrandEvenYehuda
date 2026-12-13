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
  assert.ok(verts > sky.tiles.length * 64 * 6 + sky.buildings.length * 12);
  for (let i = 0; i < m.tile.length; i++) assert.ok(m.tile[i] >= 0 && Number.isInteger(m.tile[i]));
  // Elevations stay in a plausible band for Even Yehuda (sea level to ~100 m).
  for (let i = 1; i < m.pos.length; i += 3) assert.ok(m.pos[i] > -5 && m.pos[i] < 120);
});
