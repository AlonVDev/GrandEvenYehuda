import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { pointInRing } from '../geom.ts';
import { terrainFn } from '../mesher.ts';
import type { TileData } from '../types.ts';
import { poolDeck, surfTransfer, surfaces } from './surfaces.ts';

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
  for (let i = 0; i < surf.normal.length; i += 4) assert.ok(Math.abs(Math.hypot(surf.normal[i], surf.normal[i + 1], surf.normal[i + 2]) / 127 - 1) < 0.01);
});

test('pools in the data: the deck face reaches below the ground all round, the basin stays inside the deck', () => {
  const dir = new URL('../../../data/chunks/', import.meta.url);
  let n = 0;
  for (const f of readdirSync(dir).filter((x) => /^c_/.test(x))) {
    const t = JSON.parse(readFileSync(new URL(f, dir), 'utf8')) as TileData, h = terrainFn(t);
    for (const a of t.areas) if (a.kind === 'pool') {
      n++;
      const { ring, inner, z, foot } = poolDeck(a, h);
      ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]; for (let k = 0; k <= 20; k++) { const g = h(p[0] + ((q[0] - p[0]) * k) / 20, p[1] + ((q[1] - p[1]) * k) / 20); assert.ok(foot < g - 0.1 && z > g, `${f} ${a.id}`); } });
      for (const p of inner) assert.ok(pointInRing(p[0], p[1], ring), `${f} ${a.id} basin corner ${p} outside the deck`);
      if (process.env.POOLS) console.log(f, a.id, 'deck above lowest ground', (z - foot - 0.3).toFixed(2), 'm');
    }
  }
  assert.ok(n > 0);
});

test('a pool split by the tile border: one deck height, open at the cut; without deck_z it stays closed', () => {
  const h = (x: number, y: number) => 40 + y * 0.02 + x * 0;
  const half = (iy: number, y: number, deck_z?: number) => ({ ...base, iy, bounds: [0, iy * 256, 256, iy * 256 + 256], areas: [{ id: 'p', kind: 'pool', ring: sq(100, y, 20, 10), deck_z }] }) as unknown as TileData;
  const tiles = [half(0, 246, 47), half(1, 256, 47)];
  // Triangles lying in the border plane (three z = -256): the wall across the pool.
  const inCut = (t: TileData) => { const { pos: p, index: x } = surfaces(t, h).surf; let n = 0; for (let i = 0; i < x.length; i += 3) if ([0, 1, 2].every((k) => Math.abs(p[x[i + k] * 3 + 2] + 256) < 1e-3)) n++; return n; };
  for (const t of tiles) {
    const { water } = surfaces(t, h), z = [...water.pos].filter((_, i) => i % 3 === 2), y = [...water.pos].filter((_, i) => i % 3 === 1);
    assert.ok(y.every((v) => Math.abs(v - 46.8) < 1e-4), 'same water level');
    assert.ok(z.some((v) => Math.abs(v + 256) < 1e-4), 'water reaches the border');
    const xs = [...water.pos].filter((_, i) => i % 3 === 0);
    assert.ok(Math.abs(Math.min(...xs) - 100.6) < 1e-3 && Math.abs(Math.max(...xs) - 119.4) < 1e-3);
    assert.equal(inCut(t), 0);
  }
  assert.ok(inCut(half(0, 246)) > 0);
  assert.ok(Math.abs(poolDeck({ ring: sq(0, 0, 10, 10) }, () => 40).z - 40.15) < 1e-9);
});

test('the transfer list has no buffer twice, with and without sports lines', () => {
  for (const areas of [[], [{ id: 'a', kind: 'pitch', ring: sq(10, 10, 100, 60), sport_guess: 'football' }]]) {
    const l = surfTransfer(surfaces({ ...base, areas } as unknown as TileData, () => 50));
    assert.equal(new Set(l).size, l.length);
  }
});
