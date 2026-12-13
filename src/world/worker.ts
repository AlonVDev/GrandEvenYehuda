// Web worker: fetches tiles and builds all geometry off the main thread.
import { AREA_COLOR, BASE_GROUND, bakeGround, bakeSigns } from './bake.ts';
import { GRID, Soup, inPolygon, rgb } from './geom.ts';
import { building, ground, nearestRoad, protectedIds, roads, signPois, signs, terrainFn, trees } from './mesher.ts';
import type { FarMesh, TileData, TileEntry, TileMesh } from './types.ts';

let base = '';
const load = (e: TileEntry): Promise<TileData> => fetch(`${base}${e.file}?v=${e.sha1}`).then((r) => r.json());

function meshTile(t: TileData): { mesh: TileMesh; transfer: Transferable[] } {
  const hAt = terrainFn(t);
  const r = new Soup(); roads(r, t.roads, hAt);
  const b = new Soup(); for (const x of t.buildings) building(b, x, hAt);
  const pois = signPois(t);
  let sign: TileMesh['signs'] = null;
  if (pois.length) { const s = signs(t, hAt, pois); sign = { pos: s.pos, uv: s.uv, image: bakeSigns(pois, s.atlas) }; }
  const g = ground(t);
  const mesh: TileMesh = {
    ix: t.ix, iy: t.iy,
    ground: { ...g, image: bakeGround(t) },
    roads: r.out(), buildings: b.out(), trees: trees(t, hAt), signs: sign, protectedIds: protectedIds(t),
  };
  const transfer: Transferable[] = [g.pos.buffer, g.uv.buffer, g.index.buffer, mesh.ground.image!, mesh.roads.pos.buffer, mesh.roads.color.buffer,
    mesh.buildings.pos.buffer, mesh.buildings.color.buffer, mesh.trees.buffer];
  if (sign) transfer.push(sign.pos.buffer, sign.uv.buffer, sign.image);
  return { mesh, transfer };
}

/** Whole-town skyline: flat building blocks plus a 32 m ground grid, every vertex tagged with its tile. */
async function farMesh(tiles: TileEntry[], minIx: number, minIy: number): Promise<FarMesh> {
  const s = new Soup(), tile: number[] = [];
  const tag = (t: TileData) => { while (tile.length < (s.pos.length / 3) * 2) tile.push(t.ix - minIx, t.iy - minIy); };
  // Fetch in small parallel batches; the browser cache serves them again when they stream in near the player.
  for (let i = 0; i < tiles.length; i += 8) {
    for (const t of await Promise.all(tiles.slice(i, i + 8).map(load))) {
      const hAt = terrainFn(t);
      for (const b of t.buildings) building(s, b, hAt, true);
      const areas = t.areas.filter((a) => AREA_COLOR[a.kind]).reverse();
      const n = 9, step = 256 / (n - 1), [x0, y0] = t.bounds;
      const col = (x: number, y: number) => rgb(AREA_COLOR[areas.find((a) => inPolygon(x, y, a.ring, a.holes))?.kind ?? ''] ?? BASE_GROUND);
      const at = (i: number, j: number): [number, number, number] => [x0 + i * step, y0 + j * step, t.terrain.cm[j * 4 * GRID + i * 4] / 100 - 0.3];
      for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
        const c = col(x0 + (i + 0.5) * step, y0 + (j + 0.5) * step);
        s.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), c);
      }
      tag(t);
    }
  }
  const out = s.out();
  return { ...out, tile: new Float32Array(tile) };
}

self.onmessage = async (ev: MessageEvent) => {
  const m = ev.data;
  try {
    if (m.type === 'base') base = m.base;
    else if (m.type === 'tile') {
      const { mesh, transfer } = meshTile(await load(m.entry));
      postMessage({ type: 'tile', mesh }, { transfer });
    } else if (m.type === 'far') {
      const far = await farMesh(m.tiles, m.minIx, m.minIy);
      postMessage({ type: 'far', far }, { transfer: [far.pos.buffer, far.color.buffer, far.tile.buffer] });
    } else if (m.type === 'nearestRoad') {
      let best: { d2: number; x: number; y: number; z: number } | null = null;
      for (const e of m.tiles as TileEntry[]) {
        const t = await load(e), c = nearestRoad(t, m.x, m.y);
        if (c && (!best || c.d2 < best.d2)) best = { ...c, z: terrainFn(t)(c.x, c.y) };
      }
      postMessage({ type: 'nearestRoad', id: m.id, result: best });
    }
  } catch (err) {
    postMessage({ type: 'error', id: m.id, entry: m.entry, message: String(err) });
  }
};
