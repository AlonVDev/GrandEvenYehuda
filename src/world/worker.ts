// Web worker: fetches tiles and builds all geometry off the main thread.
import { bakeGround, bakeMap, bakeOverview, bakeSigns } from './bake.ts';
import { farMesh } from './far.ts';
import { Soup } from './geom.ts';
import { type Lang, building, ground, junctions, mapLabels, nearestRoad, protectedIds, roads, signPois, signs, terrainFn, trees } from './mesher.ts';
import type { Skyline, TileData, TileEntry, TileMesh } from './types.ts';

let base = '';
let lang: Lang = 'he';
const load = (e: TileEntry): Promise<TileData> => fetch(`${base}${e.file}?v=${e.sha1}`).then((r) => r.json());

function meshTile(t: TileData): { mesh: TileMesh; transfer: Transferable[] } {
  const hAt = terrainFn(t);
  const r = new Soup(); roads(r, t.roads, hAt);
  const b = new Soup(); for (const x of t.buildings) building(b, x, hAt);
  const pois = signPois(t), streets = junctions(t, lang);
  let sign: TileMesh['signs'] = null;
  if (pois.length || streets.length) { const s = signs(t, hAt, pois, streets); sign = { pos: s.pos, uv: s.uv, image: bakeSigns(s.texts, s.atlas) }; }
  const g = ground(t);
  const mesh: TileMesh = {
    ix: t.ix, iy: t.iy,
    ground: { ...g, image: bakeGround(t) },
    roads: r.out(), buildings: b.out(), trees: trees(t, hAt), signs: sign, protectedIds: protectedIds(t),
    map: { image: bakeMap(t), labels: mapLabels(t, lang) },
  };
  const transfer: Transferable[] = [g.pos.buffer, g.uv.buffer, g.index.buffer, mesh.ground.image!, mesh.roads.pos.buffer, mesh.roads.color.buffer,
    mesh.buildings.pos.buffer, mesh.buildings.color.buffer, mesh.trees.buffer, mesh.map.image];
  if (sign) transfer.push(sign.pos.buffer, sign.uv.buffer, sign.image);
  return { mesh, transfer };
}

self.onmessage = async (ev: MessageEvent) => {
  const m = ev.data;
  try {
    if (m.type === 'base') base = m.base;
    else if (m.type === 'lang') lang = m.lang;
    else if (m.type === 'tile') {
      const { mesh, transfer } = meshTile(await load(m.entry));
      postMessage({ type: 'tile', mesh }, { transfer });
    } else if (m.type === 'mapTile') {
      // Big map only: picture and labels, no meshing.
      const t = await load(m.entry), image = bakeMap(t, m.size);
      postMessage({ type: 'mapTile', ix: t.ix, iy: t.iy, size: m.size, image, labels: mapLabels(t, lang) }, { transfer: [image] });
    } else if (m.type === 'far') {
      const sky: Skyline = await fetch(`${base}${m.skyline.file}?v=${m.skyline.sha1}`).then((r) => r.json());
      const far = farMesh(sky, m.minIx, m.minIy), overview = bakeOverview(sky, m.minIx, m.minIy, m.maxIx, m.maxIy);
      postMessage({ type: 'far', far, overview }, { transfer: [far.pos.buffer, far.color.buffer, far.tile.buffer, overview] });
    } else if (m.type === 'nearestRoad') {
      let best: { d2: number; x: number; y: number; z: number } | null = null;
      for (const e of m.tiles as TileEntry[]) {
        const t = await load(e), c = nearestRoad(t, m.x, m.y);
        if (c && (!best || c.d2 < best.d2)) best = { ...c, z: terrainFn(t)(c.x, c.y) };
        // No road nearby: stand on the ground right here rather than at a guessed height.
        if (!best && t.ix === Math.floor(m.x / 256) && t.iy === Math.floor(m.y / 256)) best = { d2: Infinity, x: m.x, y: m.y, z: terrainFn(t)(m.x, m.y) };
      }
      postMessage({ type: 'nearestRoad', id: m.id, result: best });
    }
  } catch (err) {
    postMessage({ type: 'error', id: m.id, entry: m.entry, size: m.size, message: String(err) });
  }
};
