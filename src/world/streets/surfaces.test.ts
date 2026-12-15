import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TileData } from '../types.ts';
import { surfaces } from './surfaces.ts';

const base = { v: 1, ix: 0, iy: 0, bounds: [0, 0, 256, 256], roads: [], sidewalks: [], buildings: [], pois: [], terrain: { n: 33, cm: new Array(33 * 33).fill(5000) } } as unknown as TileData;
const sq = (x: number, y: number, w: number, h: number): [number, number][] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];

test('pitch, playground, pool and water make finite surfaces; the pool has a basin below the ground', () => {
  const t = { ...base, areas: [
    { id: 'a1', kind: 'pitch', ring: sq(10, 10, 100, 60), surface: 'grass', sport_guess: 'football' },
    { id: 'a2', kind: 'playground', ring: sq(120, 10, 20, 20) },
    { id: 'a3', kind: 'pool', ring: sq(150, 10, 25, 12) },
    { id: 'a4', kind: 'water', ring: sq(10, 150, 40, 30) },
  ] } as TileData;
  const { surf, water } = surfaces(t, () => 50);
  for (const a of Object.values(surf)) assert.ok(a.every(Number.isFinite));
  assert.ok(surf.pos.length > 0 && water.pos.length > 0);
  const ys = surf.pos.filter((_, i) => i % 3 === 1);
  assert.ok(Math.min(...ys) < 49, 'basin floor under the ground');
  assert.ok(surf.sport.some((s) => s === 1), 'football lines');
  for (let i = 0; i < surf.normal.length; i += 3) assert.ok(Math.abs(Math.hypot(surf.normal[i], surf.normal[i + 1], surf.normal[i + 2]) - 1) < 1e-4);
});
