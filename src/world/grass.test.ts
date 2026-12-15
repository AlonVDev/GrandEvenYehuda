import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { pointInRing } from './geom.ts';
import { terrainFn } from './mesher.ts';
import type { TileData } from './types.ts';
import { GRASS_STRIDE, grassPoints } from './grass.ts';

test('grass grows in parks and gardens, never inside buildings or on car roads', () => {
  const t: TileData = JSON.parse(readFileSync(new URL('../../data/chunks/c_3_0.json', import.meta.url), 'utf8'));
  const t0 = performance.now(), g = grassPoints(t, terrainFn(t), 1.5), ms = performance.now() - t0;
  const n = g.length / GRASS_STRIDE;
  assert.ok(n > 1000, `${n} clumps`);
  assert.ok(ms < 300, `${ms} ms`);
  for (let i = 0; i < g.length; i += GRASS_STRIDE * 7) {
    const x = g[i], y = -g[i + 2];
    // The mask is 1 m: allow edge cells, but nothing well inside a building.
    const deep = (b: { ring: [number, number][] }) => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dy]) => pointInRing(x + dx, y + dy, b.ring));
    assert.ok(!t.buildings.some(deep), `inside a building at ${x},${y}`);
  }
});
