// Far layer for the whole town, built from chunks/skyline.json.
import { BASE_GROUND } from './bake.ts';
import { cellsOf, weld } from './cells.ts';
import { Soup, TILE, heightAt, rgb } from './geom.ts';
import { building } from './mesher.ts';
import type { FarMesh, Skyline } from './types.ts';

/** Side of a skyline block, m. */
export const FAR_BLOCK = 768;

/** Whole-town skyline from skyline.json: flat building blocks plus a 32 m ground grid, every vertex tagged with its tile. */
export function farMesh(sky: Skyline, minIx: number, minIy: number): FarMesh {
  const s = new Soup(), tile: number[] = [];
  const tag = (ix: number, iy: number) => { while (tile.length < (s.pos.length / 3) * 2) tile.push(ix - minIx, iy - minIy); };
  const terrain = new Map(sky.tiles.map((t) => [`${t.ix},${t.iy}`, t]));
  for (const t of sky.tiles) {
    const ground = rgb(t.col ?? BASE_GROUND); // average land-use colour of the tile (request 7)
    const n = 9, step = TILE / (n - 1), x0 = t.ix * TILE, y0 = t.iy * TILE;
    const at = (i: number, j: number): [number, number, number] => [x0 + i * step, y0 + j * step, t.cm9[j * n + i] / 100 - 0.3];
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) s.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), ground);
    tag(t.ix, t.iy);
  }
  for (const b of sky.buildings) {
    const t = terrain.get(`${b.t[0]},${b.t[1]}`);
    if (!t) continue;
    const hAt = (x: number, y: number) => heightAt(t.cm9, b.t[0] * TILE, b.t[1] * TILE, x, y, 9);
    building(s, { id: b.id, type: 'yes', roof: 'flat', h: b.h, ring: b.ring }, hAt, true);
    tag(b.t[0], b.t[1]);
  }
  // Blocks of 3 x 3 tiles, so the camera's frustum can skip most of the town.
  const { index, out: [pos, color, tiles] } = weld([[s.pos, 3], [s.col, 3], [tile, 2]], -1);
  return { pos, color, tile: tiles, ...cellsOf(pos, index, FAR_BLOCK) };
}
