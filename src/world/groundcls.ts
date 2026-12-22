// S3 ground: a 1 m land-cover class map per tile (worker) that the ground shader turns into blended real
// textures (grass, dry grass, ploughed fields, soil, sand, gravel, paving, asphalt). Pure; runs in the worker.
import { CAR_ROADS } from './mesher.ts';
import { markRing } from './streets/marks.ts';
import { parkingOf } from './streets/roads.ts';
import { Raster } from './raster.ts';
import type { TileData } from './types.ts';

/** Class ids (index into GROUND_CLASSES). tint = the class's average colour; the texture adds its detail on top. */
export const GROUND_CLASSES = [
  { name: 'base', layer: 'dry_grass', tint: '#c6b98e' },
  { name: 'farmland', layer: 'ploughed', tint: '#a88f6a' },
  { name: 'built', layer: 'dry_grass', tint: '#c2bb96' },
  { name: 'lawn', layer: 'grass', tint: '#86a85c' },
  { name: 'wild', layer: 'dry_grass', tint: '#a1a35f' },
  { name: 'sand', layer: 'sand', tint: '#e1d3a0' },
  { name: 'soil', layer: 'soil', tint: '#a8916c' },
  { name: 'parking', layer: 'asphalt_old', tint: '#6f6f70' },
  { name: 'square', layer: 'paving_slab', tint: '#d6cfbf' },
  { name: 'sidewalk', layer: 'paving_behaton', tint: '#d2cdc2' },
  { name: 'path', layer: 'gravel', tint: '#c2a77a' },
  { name: 'track', layer: 'soil', tint: '#b59a6c' },
  { name: 'cycleway', layer: 'asphalt_old', tint: '#b8705e' },
  { name: 'road', layer: 'asphalt_old', tint: '#4f5054' },
  { name: 'cemetery', layer: 'gravel', tint: '#b9b3a5' },
  { name: 'forest', layer: 'soil', tint: '#7d7a52' },
] as const;
const C = Object.fromEntries(GROUND_CLASSES.map((c, i) => [c.name, i])) as Record<(typeof GROUND_CLASSES)[number]['name'], number>;

const AREA_CLASS: Record<string, number> = {
  farmland: C.farmland, residential: C.built, commercial: C.built, industrial: C.built, education: C.built, religious: C.built,
  military: C.wild, railway: C.path, construction: C.soil, cemetery: C.cemetery, grass: C.lawn, park: C.lawn, nature: C.wild,
  scrub: C.wild, forest: C.forest, sports: C.lawn, pitch: C.lawn, playground: C.sand, parking: C.parking, square: C.square,
  pedestrian: C.square, plaza: C.square, sand: C.sand, rock: C.path,
};
// Paint order: broad land use first, then nature, then small detailed areas on top.
const ORDER = ['farmland', 'residential', 'commercial', 'industrial', 'education', 'religious', 'military', 'railway', 'construction',
  'cemetery', 'grass', 'nature', 'scrub', 'forest', 'park', 'sports', 'pitch', 'playground', 'parking', 'square', 'pedestrian', 'plaza', 'sand', 'rock'];
const LINE_CLASS: Record<string, number> = { sidewalk: C.sidewalk, footway: C.sidewalk, pedestrian: C.square, steps: C.square, cycleway: C.cycleway, path: C.path, track: C.track, construction: C.soil };

/** 256 x 256 class ids for a tile (row j = y0 + j, south first). Gardens (plot minus house) are lawn. */
export function groundClasses(t: TileData): Uint8Array {
  const [x0, y0] = t.bounds, R = new Raster(x0, y0, 256);
  const areas = t.areas.filter((a) => AREA_CLASS[a.kind] != null).sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
  for (const a of areas) {
    if (a.kind === 'parking' || a.kind === 'square' || a.kind === 'pedestrian' || a.kind === 'plaza') continue; // after gardens
    R.fill([a.ring, ...(a.holes ?? [])], AREA_CLASS[a.kind]);
  }
  for (const p of t.plots ?? []) R.fill([p.ring, ...(p.holes ?? [])], C.lawn);
  for (const a of areas) if (a.kind === 'parking' || a.kind === 'square' || a.kind === 'pedestrian' || a.kind === 'plaza') R.fill([a.ring, ...(a.holes ?? [])], AREA_CLASS[a.kind]);
  for (const r of [...t.sidewalks, ...t.roads.filter((r) => !CAR_ROADS.has(r.kind))]) R.stroke(r.pts, Math.max(0.6, r.w) / 2, LINE_CLASS[r.kind] ?? C.path);
  for (const m of t.marks ?? []) if (m.k === 'bays') R.fill([markRing(m)], C.parking);
  // Under the car-road ribbons, so junction gaps never show grass.
  for (const r of t.roads) if (CAR_ROADS.has(r.kind)) { const p = parkingOf(r); R.stroke(r.pts, r.w / 2 + Math.max(p.left.w, p.right.w), C.road); }
  return R.data;
}
