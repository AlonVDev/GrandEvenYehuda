// Web worker: fetches tiles and builds all geometry off the main thread.
import { bakeGround, bakeMap, bakeOverview, bakeSigns } from './bake.ts';
import { cellsOf, originOf, packNormals, partCells } from './cells.ts';
import { farMesh } from './far.ts';
import { Soup } from './geom.ts';
import { type Lang, building, ground, groundFn, junctions, mapLabels, nearestRoad, protectedIds, roads, signs, specSigns, terrainFn, trees } from './mesher.ts';
import type { Skyline, TileData, TileEntry, TileMesh } from './types.ts';
import { BSoup, type BuildingArrays, buildingTransfer } from './buildings/bsoup.ts';
import { roadRibbons, roadTop, roadTransfer } from './streets/roads.ts';
import { surfTransfer, surfaces } from './streets/surfaces.ts';
import { binGrass, grassPoints } from './grass.ts';
import { type LandmarkItem, landmarkProps, polesOf, propList } from './props.ts';
import { groundClasses } from './groundcls.ts';
import { DEFAULT_LAYERS, type Layers, generate } from './buildings/generate.ts';

let base = '';
let lang: Lang = 'he';
/** Building generator on (default) or the old boxes (?gen=0); texture layers from the manifest. */
let gen = true;
let landmarks: Record<string, LandmarkItem[]> = {}, partNames: string[] = [];
let layers: Layers = DEFAULT_LAYERS;
/** High graphics: finer hedges. */
let fine = true;
// A few parsed tiles kept for the detail pass, which comes soon after the tile itself.
const cache = new Map<string, Promise<TileData>>();
const load = (e: TileEntry): Promise<TileData> => {
  const k = `${e.file}?v=${e.sha1}`;
  let p = cache.get(k);
  if (!p) {
    p = fetch(`${base}${k}`).then((r) => r.json());
    p.catch(() => cache.delete(k)); // a failed or cut-off download is retried next time, not cached
    cache.set(k, p); if (cache.size > 16) cache.delete(cache.keys().next().value!);
  }
  return p;
};

/** Old look (?gen=0): flat-coloured boxes from mesher.building(), padded to the generator's attributes. */
function oldBuildings(t: TileData, hAt: ReturnType<typeof terrainFn>): BuildingArrays {
  const s = new Soup(); for (const x of t.buildings) building(s, x, hAt);
  const { pos, color } = s.out(), n = pos.length / 3, normal = new Float32Array(pos.length);
  for (let i = 0; i < pos.length; i += 9) {
    const ux = pos[i + 3] - pos[i], uy = pos[i + 4] - pos[i + 1], uz = pos[i + 5] - pos[i + 2], vx = pos[i + 6] - pos[i], vy = pos[i + 7] - pos[i + 1], vz = pos[i + 8] - pos[i + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    for (let k = 0; k < 3; k++) normal.set([nx, ny, nz], i + k * 3);
  }
  return { index: new Uint32Array(n).map((_, i) => i), cells: new Float32Array(0), pos, normal: packNormals(normal), color, uv: new Float32Array(n * 2), layer: new Float32Array(n), win: new Float32Array(n * 4), win2: new Float32Array(n * 2) };
}

function genBuildings(t: TileData, hAt: ReturnType<typeof terrainFn>, detail: BSoup | null, walls?: number[]) {
  const mass = new BSoup(), plots = new Map((t.plots ?? []).map((p) => [p.id, p]));
  for (const b of t.buildings) {
    try { generate(b, hAt, mass, { layers, pois: t.pois, plot: plots.get(b.id), detail, walls, fine }); }
    catch (err) { console.warn('building', b.id, err); }
  }
  return mass;
}

function meshTile(t: TileData): { mesh: TileMesh; transfer: Transferable[] } {
  const hAt = terrainFn(t);
  const rd = roadRibbons(t.roads, hAt, groundFn(t), t);
  const sf = surfaces(t, hAt, layers, roadTop(rd), groundFn(t));
  // Landmark parts: roof heights come from the generator (parts' roof slabs) for the buildings that have them.
  const lmIds = t.buildings.filter((b) => landmarks[b.id]);
  const tops = new Map<string, Map<string, number>>();
  for (const b of lmIds) { const m = new Map<string, number>(); try { generate(b, hAt, new BSoup(), { layers, pois: t.pois, tops: m }); } catch { /* keep ground */ } tops.set(b.id, m); }
  const props = new Float32Array([...propList(t, hAt), ...landmarkProps(t, hAt, landmarks, partNames, (id, part) => tops.get(id)?.get(part))]);
  const t0 = performance.now();
  const bld = gen ? genBuildings(t, hAt, null).out() : oldBuildings(t, hAt);
  Object.assign(bld, cellsOf(bld.pos, bld.index, 64, originOf(t))); // colliders are built per cell near the player
  const ms = performance.now() - t0;
  // Shop and POI sign boards are gone for good (owner, 2026-12-16); only signs written in a building spec remain.
  const pois = specSigns(t, lang), streets = junctions(t, lang);
  let sign: TileMesh['signs'] = null;
  if (pois.length || streets.length) { const s = signs(t, hAt, pois, streets); sign = { pos: s.pos, uv: s.uv, image: bakeSigns(s.texts, s.atlas) }; }
  const g = ground(t);
  const mesh: TileMesh = {
    ix: t.ix, iy: t.iy,
    ground: { ...g, image: null, cls: groundClasses(t) },
    roads: rd, surfaces: sf, props, poles: polesOf(t, hAt), buildings: bld, buildMs: ms, trees: trees(t, hAt), signs: sign, protectedIds: protectedIds(t),
    map: { image: bakeMap(t), labels: mapLabels(t, lang) },
  };
  const transfer: Transferable[] = [g.pos.buffer, g.uv.buffer, g.index.buffer, mesh.ground.cls!.buffer, ...roadTransfer(rd), ...surfTransfer(sf), props.buffer,
    ...buildingTransfer(bld), mesh.trees.buffer, mesh.map.image];
  if (sign) transfer.push(sign.pos.buffer, sign.uv.buffer, sign.image);
  return { mesh, transfer };
}

// Spawn and teleport ask for the nearest road: those answers go first (they gate Play), so tile and detail
// meshing waits while one is pending.
let urgent = 0, urgentDone: Promise<void> = Promise.resolve(), release = () => {};
const yieldToUrgent = async () => { while (urgent) await urgentDone; };

self.onmessage = async (ev: MessageEvent) => {
  const m = ev.data;
  try {
    if (m.type === 'base') { base = m.base; gen = m.gen ?? true; layers = m.layers ?? DEFAULT_LAYERS; landmarks = m.landmarks ?? {}; partNames = m.partNames ?? []; fine = m.fine ?? true; }
    else if (m.type === 'lang') lang = m.lang;
    else if (m.type === 'tile') {
      const t = await load(m.entry);
      await yieldToUrgent();
      const { mesh, transfer } = meshTile(t);
      postMessage({ type: 'tile', mesh }, { transfer });
    } else if (m.type === 'detail') {
      // Near-player details (generator L0): sills, shutters, doors, balconies, AC units, roof equipment.
      const t = await load(m.entry);
      await yieldToUrgent();
      const t0 = performance.now(), d = new BSoup();
      const wl: number[] = [];
      if (gen) genBuildings(t, terrainFn(t), d, wl);
      const wp = new Float32Array(wl), walls = { pos: wp, ...cellsOf(wp, new Uint32Array(wp.length / 3).map((_, i) => i), 64, originOf(t)) };
      const detail = d.out();
      Object.assign(detail, cellsOf(detail.pos, detail.index, 128, originOf(t)));
      const ledges = partCells(d.ledges, 64, 3, originOf(t)), bars = partCells(d.bars, 64, 3, originOf(t));
      const garden = { cards: new Float32Array(d.cards), twigs: new Float32Array(d.twigs) };
      const t1 = performance.now(), grass = binGrass(grassPoints(t, terrainFn(t), 1.5), t.bounds[0], -t.bounds[3]);
      postMessage({ type: 'detail', ledges, bars, ix: t.ix, iy: t.iy, detail, grass, garden, walls, ms: t1 - t0, grassMs: performance.now() - t1 }, { transfer: [...buildingTransfer(detail), garden.cards.buffer, garden.twigs.buffer, grass.pts.buffer, grass.start.buffer, walls.pos.buffer, walls.index.buffer, ...[ledges, bars].flatMap((p) => [p.mat.buffer, p.col.buffer])] });
    } else if (m.type === 'mapTile') {
      // Big map only: picture and labels, no meshing.
      const t = await load(m.entry), image = bakeMap(t, m.size);
      postMessage({ type: 'mapTile', ix: t.ix, iy: t.iy, size: m.size, image, labels: mapLabels(t, lang) }, { transfer: [image] });
    } else if (m.type === 'far') {
      const sky: Skyline = await fetch(`${base}${m.skyline.file}?v=${m.skyline.sha1}`).then((r) => r.json());
      const far = farMesh(sky, m.minIx, m.minIy), overview = bakeOverview(sky, m.minIx, m.minIy, m.maxIx, m.maxIy);
      postMessage({ type: 'far', far, overview }, { transfer: [far.pos.buffer, far.color.buffer, far.tile.buffer, far.index.buffer, overview] });
    } else if (m.type === 'nearestRoad') {
      if (!urgent++) urgentDone = new Promise((r) => { release = r; });
      let best: { d2: number; x: number; y: number; z: number } | null = null;
      const tiles = await Promise.all((m.tiles as TileEntry[]).map(load)).finally(() => { if (!--urgent) release(); });
      for (const t of tiles) {
        const c = nearestRoad(t, m.x, m.y);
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
