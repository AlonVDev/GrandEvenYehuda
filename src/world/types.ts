// Tile format v1, see data/README.md. All x/y in meters, local frame (+X east, +Y north).
export type XY = [number, number];

export interface Road { id: string; kind: string; w: number; pts: XY[]; name?: string; name_en?: string; bridge?: boolean | number; tunnel?: boolean | number;
  /** OSM node id per point, null where the tile edge cut the road. */
  nodes?: (number | null)[];
  /** Outside the play area: decor only (no signs, spawns or targets). */
  ring?: boolean;
  /** 1 forward, -1 reverse; lanes when OSM has them; surface tag; deck for bridges. */
  oneway?: number; lanes?: number; surface?: string; layer?: number }
export interface Building {
  id: string; type: string; ring: XY[]; holes?: XY[][]; h: number; roof: string;
  color?: string; roof_color?: string; name?: string; name_en?: string; tier?: string; addr?: string;
  /** Rule and source fields (data/README.md): guessed height rule, levels from OSM, materials, roof equipment. */
  height_rule?: string; levels?: number; wall_material?: string; roof_material?: string; solar_heaters?: number;
  /** Seen on the roof on the aerial (docs/requests.md, 10). A missing one was not noted, which proves nothing. */
  roof_extras?: import('./buildings/roofextras.ts').RoofExtra[];
  /** Edge i (ring[i] -> ring[i+1]) faces the nearest car road within 40 m; null when none. */
  street_edge?: { i: number; road?: string; d?: number } | null;
  /** Compact building spec merged at build time (data/scripts/merge_specs.py). */
  spec?: import('./buildings/spec.ts').CompactSpec;
}
/** Approximate plot outline per building (data/scripts/add_plots.py); one tag per edge. */
export interface Plot { id: string; ring: XY[]; holes?: XY[][]; edges: ('street' | 'side' | 'back')[]; area_m2?: number }
/** `ring` is the outline here, so areas outside the play area use `ring_zone`. */
export interface Area { /** pools: deck height, m above sea level, shared by the halves of a split pool */ deck_z?: number; id: string; kind: string; ring: XY[]; holes?: XY[][]; name?: string; ring_zone?: boolean }
export interface Poi { id: string; kind: string; x: number; y: number; name?: string; name_en?: string; ring?: boolean; protected?: boolean }
/** Street detail seen on the aerial (docs/requests.md, 11). a: degrees counter-clockwise from east; l: length along a, w: across it (m). */
export interface StreetMark {
  k: 'bump' | 'stop' | 'island' | 'bays'; x: number; y: number; a: number; l: number; w: number;
  /** Bays in the row. */ n?: number; /** Bump on a one-way road: 1 = traffic along a, -1 = against it. */ o?: number;
  /** Cut at a tile border: 1 = at its start, 2 = at its end, 3 = both. */ c?: number;
}
export interface TileData {
  v: number; ix: number; iy: number; bounds: [number, number, number, number];
  roads: Road[]; sidewalks: Road[]; buildings: Building[]; areas: Area[]; pois: Poi[];
  trees?: XY[]; trees_v2?: [number, number, number][]; trees_complete?: boolean; terrain: { n: number; cm: number[] };
  /** Trees outside the play area (decor). */
  ring_trees?: XY[]; ring_trees_v2?: [number, number, number][]; ring?: boolean;
  plots?: Plot[];
  marks?: StreetMark[];
  /** Species per tree, parallel to trees_v2 / ring_trees_v2 (data/README.md "Tree species"). */
  trees_sp?: string[]; ring_trees_sp?: string[];
}
/** in_town: the tile touches the play area. ring: it lies wholly in the 200 m decor strip outside it. */
export interface TileEntry { ix: number; iy: number; file: string; sha1: string; empty: boolean; in_town: boolean; ring?: boolean }
/** The owner's play area: polygon in local meters, bounds [x0, y0, x1, y1], decor strip width. */
export interface PlayAreaInfo { polygon: XY[]; bounds: [number, number, number, number]; ring_m: number }
export interface TileIndex { tile_size: number; terrain_grid: number; attribution: string[]; tiles: TileEntry[]; skyline: { file: string; sha1: string }; playarea: PlayAreaInfo }
/** chunks/skyline.json: whole-town summary for the far layer (data/README.md, request 5). */
export interface Skyline {
  /** col: average ground colour of the tile from land use (request 7); use: dominant land use; tree: canopy fraction. */
  tiles: { ix: number; iy: number; cm9: number[]; col?: string; use?: string; tree?: number }[];
  buildings: { id: string; t: [number, number]; h: number; ring: XY[] }[];
}

/** What the worker sends back for one tile. Positions are in Three.js frame (x, elevation, -y). */
export interface TileMesh {
  ix: number; iy: number;
  ground: { pos: Float32Array; uv: Float32Array; index: Uint32Array; image: ImageBitmap | null; /** 256x256 land-cover classes (groundcls.ts) */ cls?: Uint8Array };
  roads: import('./streets/roads.ts').RoadArrays;
  /** Street furniture instances (props.ts PROP_STRIDE). */
  props: Float32Array;
  /** Electricity poles, for the cables between them (wires.ts). */
  poles: import('./wires.ts').Pole[];
  /** Pitches, playgrounds, pools and water (streets/surfaces.ts). */
  surfaces: { surf: import('./streets/surfaces.ts').SurfArrays; water: import('./streets/surfaces.ts').WaterArrays };
  /** Generated building massing (also the collider); details come separately near the player. */
  buildings: import('./buildings/bsoup.ts').BuildingArrays;
  /** Worker time for the buildings of this tile, ms. */
  buildMs?: number;
  trees: Float32Array; // x, elevation, z, crown radius, height, rotation, species per tree (TREE_STRIDE)
  signs: { pos: Float32Array; uv: Float32Array; image: ImageBitmap } | null;
  /** Named buildings and POIs: never targets of crime or fights (decisions.md). */
  protectedIds: string[];
  /** Mini-map picture of the tile (1 m per pixel, north up) and its text labels. */
  map: { image: ImageBitmap; labels: MapLabel[] };
}

/** Text for the big map. angle: radians, counter-clockwise from east (data frame). */
export interface MapLabel { kind: 'street' | 'house' | 'poi'; x: number; y: number; text: string; angle?: number }

/** Low-detail whole-town layer: flat building boxes and a coarse ground, each vertex tagged with its tile. */
export interface FarMesh { pos: Float32Array; color: Float32Array; tile: Float32Array; /** Triangles sorted by block (cells.ts). */ index: Uint32Array; cells: Float32Array }
