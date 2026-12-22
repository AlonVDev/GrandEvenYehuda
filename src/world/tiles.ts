// Chunk streaming: asks the worker for tiles near the player, adds/removes meshes and colliders.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Physics } from '../physics.ts';
import type { Collider } from '@dimforge/rapier3d';
import { edgeFog } from './edgefog.ts';
import { TILE } from './geom.ts';
import type { BuildingArrays } from './buildings/bsoup.ts';
import { type Box, type CellRange, type PartArrays, boxDist, ranges } from './cells.ts';
import type { GrassCells } from './grass.ts';
import type { GardenCards } from './gardencards.ts';
import { TREE_STRIDE } from './mesher.ts';
import { createGroundMaterial } from './groundmat.ts';
import type { FarMesh, TileEntry, TileIndex, TileMesh } from './types.ts';

const key = (ix: number, iy: number) => `${ix},${iy}`;
export const tileOf = (x: number, y: number) => [Math.floor(x / TILE), Math.floor(y / TILE)] as const;

/** A piece of static collision near the player: made and dropped by distance to its box. */
interface Solid extends Box { make: () => Collider; collider?: Collider; walls?: boolean }
interface Loaded {
  group: THREE.Group; mesh: TileMesh; collider?: Collider; solids: Solid[]; bmesh?: THREE.Mesh; smesh?: THREE.Mesh;
  /** Pitches, sidewalks and kerbs: in cells for the tiles around the player, one mesh without the low side faces further out. */
  surfNear?: THREE.Group; surfFar?: THREE.Mesh;
  detail?: THREE.Group; fine?: { mesh: THREE.InstancedMesh; box: Box; dist: number }[]; grass?: GrassCells; garden?: GardenCards; dispose: () => void;
}
interface DetailMessage { ix: number; iy: number; detail: BuildingArrays; ms: number; grass?: GrassCells; garden?: GardenCards; walls?: { pos: Float32Array; index: Uint32Array; cells: Float32Array }; ledges?: PartArrays; bars?: PartArrays }
/** Static collision exists within SOLID_IN metres of the player (the camera ray needs it too) and goes past SOLID_OUT. */
const SOLID_IN = 75, SOLID_OUT = 110;

const flat = (o: THREE.MeshLambertMaterialParameters = {}) => edgeFog(new THREE.MeshLambertMaterial({ flatShading: true, ...o }));
type Attrs = Record<string, [Float32Array | Int8Array, number]>;
/** Generated-building attributes: BSoup (generator) or the old boxes padded to them (?gen=0). Detail has no windows. */
const buildingAttrs = (b: BuildingArrays, windows = true): Attrs => ({ normal: [b.normal, 4], color: [b.color, 3], aUvm: [b.uv, 2], aLayer: [b.layer, 1], ...(windows ? { aWin: [b.win, 4], aWin2: [b.win2, 2] } : {}) });

const sphereOf = (b: Box) => new THREE.Box3(new THREE.Vector3(...b.min), new THREE.Vector3(...b.max)).getBoundingSphere(new THREE.Sphere());

/** One mesh per range of the index, all sharing the same buffers, so the frustum can skip most of a tile. */
function pieces(whole: THREE.BufferGeometry, list: CellRange[], mat: THREE.Material): THREE.Mesh[] {
  return list.map((r) => {
    const g = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(whole.attributes)) g.setAttribute(k, a);
    g.setIndex(whole.index); g.setDrawRange(r.start, r.count); g.boundingSphere = sphereOf(r);
    const m = new THREE.Mesh(g, mat);
    m.matrixAutoUpdate = false; m.receiveShadow = true;
    return m;
  });
}

/** Unit window ledge (front, top, bottom) and window bar (front, sides): x -1..1 along the wall, y up, z outwards.
 * The vertex colours repeat the building shader's darkening of wall faces near their foot. */
function fineGeometry(bar: boolean) {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [];
  const quad = (p: number[][], n: number[], c: number[]) => { const o = pos.length / 3; p.forEach((q, i) => { pos.push(...q); nor.push(...n); col.push(c[i], c[i], c[i]); }); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  const lo = 0.745, hi = bar ? 0.9 : lo;
  quad([[-1, 0, 1], [1, 0, 1], [1, 1, 1], [-1, 1, 1]], [0, 0, 1], [lo, lo, hi, hi]);
  if (bar) {
    quad([[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], [1, 0, 0], [lo, lo, hi, hi]);
    quad([[-1, 0, 0], [-1, 0, 1], [-1, 1, 1], [-1, 1, 0]], [-1, 0, 0], [lo, lo, hi, hi]);
  } else {
    quad([[-1, 1, 1], [1, 1, 1], [1, 1, 0], [-1, 1, 0]], [0, 1, 0], [1, 1, 1, 1]);
    quad([[-1, 0, 0], [1, 0, 0], [1, 0, 1], [-1, 0, 1]], [0, -1, 0], [1, 1, 1, 1]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  return g;
}
const FINE = { ledges: fineGeometry(false), bars: fineGeometry(true) };

const flatMat = new THREE.MeshLambertMaterial({ vertexColors: true });
const treeMat = flat({ vertexColors: true });

function treeGeometry() {
  const paint = (g: THREE.BufferGeometry, c: string) => {
    const k = new THREE.Color(c), n = g.attributes.position.count;
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => [k.r, k.g, k.b][i % 3]), 3));
    return g;
  };
  const trunk = paint(new THREE.CylinderGeometry(0.13, 0.2, 2.4, 5).translate(0, 1.2, 0).toNonIndexed(), '#7a5a3c');
  const crown = paint(new THREE.IcosahedronGeometry(1.6, 0).scale(1, 0.85, 1).translate(0, 3.4, 0), '#5c8f3a');
  return mergeGeometries([trunk, crown])!;
}
const treeGeo = treeGeometry();

function geometry(pos: Float32Array, attrs: Attrs = {}, index?: Uint32Array) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  for (const [k, [a, n]] of Object.entries(attrs)) if (a.length) g.setAttribute(k, new THREE.BufferAttribute(a, n, a instanceof Int8Array));
  if (index) g.setIndex(new THREE.BufferAttribute(index, 1));
  g.computeBoundingSphere();
  return g;
}

function texture(img: ImageBitmap, renderer: THREE.WebGLRenderer) {
  const t = new THREE.Texture(img);
  t.flipY = false; // ImageBitmaps ignore flipY; our uv rows already run north to south
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  t.needsUpdate = true;
  return t;
}

/** After upload: let the JS copy go (three only needs it again if the attribute is updated). */
function freeArray(this: THREE.BufferAttribute) { (this as unknown as { array: ArrayLike<number> | null }).array = null; }
const NONE = new Float32Array(0), NONE8 = new Int8Array(0);
/** Drop a tile's mesh arrays that only fed the GPU, keeping collider inputs, trees, props and the map picture. */
function stripMesh(m: TileMesh) {
  const r = m.roads, s = m.surfaces;
  m.roads = { pos: NONE, normal: NONE, color: NONE, uv: NONE, road: NONE, road2: NONE, cut: NONE } as typeof r;
  m.surfaces = { surf: { ...s.surf, far: new Uint32Array(0), normal: NONE8, color: NONE, uv: NONE, layer: NONE, pitch: NONE, sport: NONE }, water: { pos: NONE, uv: NONE, color: NONE } };
  m.buildings = { ...m.buildings, normal: NONE8, color: NONE, uv: NONE, layer: NONE, win: NONE, win2: NONE };
  m.ground = { ...m.ground, uv: NONE as unknown as Float32Array, cls: undefined };
  if (m.signs) m.signs = { ...m.signs, pos: NONE, uv: NONE };
}

export class World {
  readonly entries = new Map<string, TileEntry>();
  readonly loaded = new Map<string, Loaded>();
  readonly inflight = new Set<string>();
  /** Named buildings and POIs: never targets of crime or fights (decisions.md). */
  readonly protectedIds = new Set<string>();
  readonly root = new THREE.Group();
  private worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  private mask: THREE.DataTexture;
  private minIx: number;
  private minIy: number;
  private waiters = new Map<number, (v: unknown) => void>();
  private nextId = 1;
  private farRequested = false;
  /** Skyline job time (request to mesh in scene), ms; for ?debug and docs/perf. */
  farMs = 0;
  /** Whole-town overview picture for the big map (OVERVIEW_MPP meters per pixel), once the far worker is done. */
  overview: { image: ImageBitmap; x0: number; y1: number } | null = null;
  /** Called when tiles or the overview change, so the mini-map redraws. */
  onMapChange = () => {};
  /** Goes up whenever tiles come, go or change visibility: the tree and prop systems re-sort then. */
  version = 0;
  radius = 3;
  /** Old placeholder trees (no tree models: ?gen=0 or the manifest failed); else treesys.ts draws them. */
  oldTrees = false;
  /** Grass clumps of the tiles next to the player (grass.ts). */
  *grassArrays() { for (const t of this.loaded.values()) if (t.grass && t.group.visible) yield t.grass; }
  /** Fences, gates and hedge twigs of the tiles next to the player (gardencards.ts). */
  *gardenCards() { for (const t of this.loaded.values()) if (t.garden && t.group.visible) yield t.garden; }
  /** Street furniture of the tiles in view (propsys.ts). */
  *propArrays() { for (const t of this.loaded.values()) if (t.group.visible && t.mesh.props?.length) yield t.mesh.props; }
  /** Electricity poles per tile in view (cables: propsys.ts). */
  *poleLists() { for (const t of this.loaded.values()) if (t.group.visible && t.mesh.poles.length) yield t.mesh.poles; }
  /** Tree arrays of the tiles in view (for treesys.ts). */
  *treeArrays() { for (const t of this.loaded.values()) if (t.group.visible && t.mesh.trees.length) yield t.mesh.trees; }
  /** Tiles within this distance get the near-player building details (generator L0). */
  detailRadius = 1;
  /** Building material (buildings/material.ts), set by main before tiles arrive. */
  buildingMat: THREE.Material = new THREE.MeshLambertMaterial({ vertexColors: true });
  /** High graphics (Standard materials, 512 px textures). */
  highQuality = true;
  /** Road material (streets/material.ts), set by main. */
  roadMat: THREE.Material = new THREE.MeshLambertMaterial({ vertexColors: true });
  surfMat: THREE.Material = new THREE.MeshLambertMaterial({ vertexColors: true });
  waterMat: THREE.Material = new THREE.MeshLambertMaterial({ vertexColors: true });
  /** Worker ms for buildings, last tile and last detail pass (?debug). */
  workerMs = { tile: 0, detail: 0, grass: 0 };
  private detailInflight = new Set<string>();
  /** Finished detail passes, added one per frame so a tile entering radius 1 doesn't stall a frame. */
  private detailQueue: DetailMessage[] = [];
  /** Window ledges are drawn within this distance (m) of the camera, bars within twice that; further away the wall shader paints them. */
  fineDist = 80;
  /** Material of the instanced ledges and bars (set by main with the graphics setting). */
  fineMat: THREE.Material = flatMat;

  constructor(readonly index: TileIndex, readonly base: string, private scene: THREE.Scene, private physics: Physics, private renderer: THREE.WebGLRenderer,
    options: { gen?: boolean; layers?: Record<string, number>; landmarks?: unknown; partNames?: string[]; /** High graphics */ fine?: boolean } = {}) {
    for (const e of index.tiles) this.entries.set(key(e.ix, e.iy), e);
    this.minIx = Math.min(...index.tiles.map((t) => t.ix));
    this.minIy = Math.min(...index.tiles.map((t) => t.iy));
    const w = Math.max(...index.tiles.map((t) => t.ix)) - this.minIx + 1, h = Math.max(...index.tiles.map((t) => t.iy)) - this.minIy + 1;
    this.mask = new THREE.DataTexture(new Uint8Array(w * h), w, h, THREE.RedFormat);
    this.mask.needsUpdate = true;
    scene.add(this.root);
    this.worker.postMessage({ type: 'base', base, gen: options.gen, layers: options.layers, landmarks: options.landmarks, partNames: options.partNames, fine: options.fine });
    this.worker.onmessage = (ev) => this.onMessage(ev.data);
  }

  private onMessage(m: any) {
    if (m.type === 'tile') this.add(m.mesh);
    else if (m.type === 'detail') { this.detailQueue.push(m); this.workerMs.grass = m.grassMs ?? 0; }
    else if (m.type === 'error') { console.error('tile worker:', m.message); if (m.entry) this.inflight.delete(key(m.entry.ix, m.entry.iy)); }
    if (m.id && this.waiters.has(m.id)) { this.waiters.get(m.id)!(m.result ?? null); this.waiters.delete(m.id); }
  }

  /** Nearest point on a car road to (x, y), searching that tile and its neighbours. Data frame plus ground height z. */
  nearestRoad(x: number, y: number): Promise<{ x: number; y: number; z: number } | null> {
    const [ix, iy] = tileOf(x, y), tiles: TileEntry[] = [];
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const e = this.entries.get(key(ix + dx, iy + dy)); if (e) tiles.push(e); }
    const id = this.nextId++;
    this.worker.postMessage({ type: 'nearestRoad', id, x, y, tiles });
    return new Promise((res) => this.waiters.set(id, res as (v: unknown) => void));
  }

  /** Call every frame with the player's data-frame position and the camera (Three.js frame). */
  update(x: number, y: number, cam: THREE.Vector3) {
    const dq = this.detailQueue.shift();
    if (dq) this.addDetail(dq);
    this.updateSolids(x, -y);
    const [px, py] = tileOf(x, y), R = this.radius;
    for (const [k, t] of this.loaded) {
      const d = Math.max(Math.abs(t.mesh.ix - px), Math.abs(t.mesh.iy - py));
      if (d > R + 1) { t.dispose(); this.loaded.delete(k); this.setMask(t.mesh.ix, t.mesh.iy, 0); continue; }
      // The ring at R + 1 stays loaded (no reload when stepping back) but is drawn by the far skyline instead.
      const show = d <= R;
      if (t.group.visible !== show) { t.group.visible = show; this.setMask(t.mesh.ix, t.mesh.iy, show ? 255 : 0); }
      // Perf fix 5: buildings cast shadows and street-name signs are drawn only within radius 1.
      if (t.bmesh) t.bmesh.castShadow = d <= 1;
      if (t.smesh) t.smesh.visible = d <= 1;
      if (d <= 1 && !t.collider) t.collider = this.physics.addTile(t.mesh);
      else if (d > 1 && t.collider) { this.physics.remove(t.collider); t.collider = undefined; }
      if (t.surfNear) { t.surfNear.visible = d <= 1; t.surfFar!.visible = d > 1; }
      if (t.fine) for (const f of t.fine) f.mesh.visible = Math.hypot(boxDist(f.box, cam.x, cam.z), Math.max(0, cam.y - f.box.max[1])) < this.fineDist * f.dist;
      if (d <= this.detailRadius && !t.detail && !this.detailInflight.has(k) && this.detailInflight.size < 2) {
        const e = this.entries.get(k);
        if (e) { this.detailInflight.add(k); this.worker.postMessage({ type: 'detail', entry: e }); }
      } else if (d > this.detailRadius && t.detail) this.dropDetail(t);
    }
    if (this.inflight.size >= 2) return;
    let best: TileEntry | null = null, bestD = Infinity;
    for (let dx = -R; dx <= R; dx++) for (let dy = -R; dy <= R; dy++) {
      const k = key(px + dx, py + dy), e = this.entries.get(k);
      const d = dx * dx + dy * dy;
      if (e && !this.loaded.has(k) && !this.inflight.has(k) && d < bestD) { best = e; bestD = d; }
    }
    if (best) {
      this.inflight.add(key(best.ix, best.iy));
      this.worker.postMessage({ type: 'tile', entry: best });
    } else if (!this.inflight.size && !this.farRequested) this.requestFar();
  }

  /** Street signs follow the UI language: tell the worker and rebuild the loaded tiles. */
  setLang(lang: 'he' | 'en') {
    this.worker.postMessage({ type: 'lang', lang });
    for (const t of this.loaded.values()) { t.dispose(); this.setMask(t.mesh.ix, t.mesh.iy, 0); }
    this.loaded.clear();
  }

  private addDetail(m: DetailMessage) {
    const k = key(m.ix, m.iy), t = this.loaded.get(k), arr = m.detail;
    this.detailInflight.delete(k);
    this.workerMs.detail = m.ms;
    if (!t || t.detail) return;
    t.grass = m.grass; t.garden = m.garden; this.version++;
    // A tile with no buildings still gets an (empty) group, so it is not asked for again every frame.
    t.detail = new THREE.Group(); t.group.add(t.detail);
    if (arr.pos.length) {
      const g = geometry(arr.pos, buildingAttrs(arr, false), arr.index);
      for (const at of [...Object.values(g.attributes), g.index!] as THREE.BufferAttribute[]) at.onUpload(freeArray);
      t.detail.add(...pieces(g, ranges(arr.cells), this.buildingMat)); // no shadows: small parts would cost more than they show
    }
    t.fine = [];
    for (const kind of ['ledges', 'bars'] as const) {
      const p = m[kind];
      for (const r of p ? ranges(p.cells) : []) {
        const mesh = new THREE.InstancedMesh(FINE[kind], this.fineMat, 0);
        mesh.instanceMatrix = new THREE.InstancedBufferAttribute(p!.mat.subarray(r.start * 16, (r.start + r.count) * 16), 16).onUpload(freeArray);
        mesh.instanceColor = new THREE.InstancedBufferAttribute(p!.col.subarray(r.start * 4, (r.start + r.count) * 4), 4, true).onUpload(freeArray);
        mesh.count = r.count; mesh.boundingSphere = sphereOf(r); mesh.matrixAutoUpdate = false; mesh.receiveShadow = true; mesh.visible = false;
        t.fine.push({ mesh, box: r, dist: kind === 'bars' ? 2 : 1 }); // few and high-contrast: bars stay longer
        t.detail.add(mesh);
      }
    }
    // Only garden walls collide; sills, shutters, AC units and the like are too small to matter on foot.
    if (m.walls) for (const r of ranges(m.walls.cells)) t.solids.push({ ...r, walls: true, make: () => this.physics.addTris(m.walls!.pos, m.walls!.index, r.start, r.count) });
  }

  private dropDetail(t: Loaded) {
    if (!t.detail) return;
    t.group.remove(t.detail);
    for (const o of t.detail.children as THREE.Mesh[]) if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose(); else o.geometry.dispose();
    t.detail = undefined; t.fine = undefined; t.grass = undefined; t.garden = undefined; this.version++;
    for (const s of t.solids) if (s.walls && s.collider) this.physics.remove(s.collider);
    t.solids = t.solids.filter((s) => !s.walls);
  }

  /** Make the nearest missing collision pieces (at once within a few metres, else within a small time budget per
   * frame) and drop the far ones. x, z: Three.js frame. */
  private updateSolids(x: number, z: number) {
    const want: { s: Solid; d: number }[] = [];
    for (const t of this.loaded.values()) for (const s of t.solids) {
      const d = boxDist(s, x, z);
      if (s.collider) { if (d > SOLID_OUT) { this.physics.remove(s.collider); s.collider = undefined; } } else if (d < SOLID_IN) want.push({ s, d });
    }
    if (!want.length) return;
    want.sort((a, b) => a.d - b.d);
    const t0 = performance.now();
    for (const { s, d } of want) { if (d > 4 && performance.now() - t0 > 2) break; s.collider = s.make(); }
  }

  /** Nothing left to load around the player, the skyline included. */
  get settled() { return this.farMs > 0 && !this.inflight.size && !this.detailInflight.size && !this.detailQueue.length; }

  hasTile(x: number, y: number) { return this.entries.has(key(...tileOf(x, y))); }

  /** Solid ground at (x, y): the tile's terrain and every piece of collision right around the point. */
  hasCollider(x: number, y: number) {
    const t = this.loaded.get(key(...tileOf(x, y)));
    return !!t?.collider && t.solids.every((s) => s.walls || s.collider || boxDist(s, x, -y) > 4);
  }

  private setMask(ix: number, iy: number, v: number) {
    this.version++;
    const img = this.mask.image as { data: Uint8Array; width: number };
    img.data[(iy - this.minIy) * img.width + (ix - this.minIx)] = v;
    this.mask.needsUpdate = true;
  }

  private add(m: TileMesh) {
    const k = key(m.ix, m.iy);
    this.inflight.delete(k);
    if (this.loaded.has(k)) return;
    const group = new THREE.Group();
    const disposables: { dispose(): void }[] = [];
    const add = (o: THREE.Mesh, cast = false) => {
      o.castShadow = cast; o.receiveShadow = true; group.add(o);
      disposables.push(o.geometry);
      return o;
    };
    // Ground: real textures from the land-cover class map (S3), smooth normals from the terrain grid.
    const gm = createGroundMaterial(m.ground.cls!, m.ix * TILE, m.iy * TILE, this.highQuality);
    disposables.push(gm);
    const gg = geometry(m.ground.pos, { uv: [m.ground.uv, 2] }, m.ground.index); gg.computeVertexNormals();
    add(new THREE.Mesh(gg, gm.material));
    if (m.roads.pos.length) add(new THREE.Mesh(geometry(m.roads.pos, { normal: [m.roads.normal, 3], color: [m.roads.color, 3], aRUv: [m.roads.uv, 2], aRoad: [m.roads.road, 4], aRoad2: [m.roads.road2, 2], aCut: [m.roads.cut, 4] }), this.roadMat));
    const sf = m.surfaces.surf, wt = m.surfaces.water;
    const solids: Solid[] = [];
    let surfNear: THREE.Group | undefined, surfFar: THREE.Mesh | undefined;
    if (sf.pos.length) {
      const g = geometry(sf.pos, { normal: [sf.normal, 4], color: [sf.color, 3], aUvm: [sf.uv, 2], aLayer: [sf.layer, 1], aPitch: [sf.pitch, 4], aSport: [sf.sport, 1] }, sf.index);
      surfNear = new THREE.Group(); surfNear.add(...pieces(g, ranges(sf.cells, true), this.surfMat)); surfNear.visible = false; group.add(surfNear);
      for (const o of surfNear.children as THREE.Mesh[]) disposables.push(o.geometry);
      const fg = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(g.attributes)) fg.setAttribute(n, a);
      fg.setIndex(new THREE.BufferAttribute(sf.far, 1)); fg.boundingSphere = g.boundingSphere;
      surfFar = add(new THREE.Mesh(fg, this.surfMat));
      for (const r of ranges(sf.cells)) solids.push({ ...r, make: () => this.physics.addTris(sf.pos, sf.index, r.start, r.count) });
    }
    if (wt.pos.length) { const wg = geometry(wt.pos, { uv: [wt.uv, 2], color: [wt.color, 3] }); wg.computeVertexNormals(); add(new THREE.Mesh(wg, this.waterMat)); }
    const bmesh = m.buildings.pos.length ? add(new THREE.Mesh(geometry(m.buildings.pos, buildingAttrs(m.buildings), m.buildings.index), this.buildingMat), false) : undefined;
    const bp = m.buildings.pos, bi = m.buildings.index;
    for (const r of ranges(m.buildings.cells)) solids.push({ ...r, make: () => this.physics.addTris(bp, bi, r.start, r.count) });
    if (m.buildMs != null) this.workerMs.tile = m.buildMs;
    let smesh: THREE.Mesh | undefined;
    if (m.signs) {
      const stex = texture(m.signs.image, this.renderer), smat = edgeFog(new THREE.MeshLambertMaterial({ map: stex }));
      disposables.push(stex, smat, { dispose: () => m.signs!.image.close() });
      smesh = add(new THREE.Mesh(geometry(m.signs.pos, { uv: [m.signs.uv, 2] }), smat), false); smesh.visible = false;
    }
    const n = this.oldTrees ? m.trees.length / TREE_STRIDE : 0;
    if (n) {
      const trees = new THREE.InstancedMesh(treeGeo, treeMat, n);
      const o = new THREE.Object3D(), c = new THREE.Color();
      for (let i = 0; i < n; i++) {
        const [x, y, z, cr, h, r] = m.trees.subarray(i * TREE_STRIDE, (i + 1) * TREE_STRIDE);
        o.position.set(x, y, z); o.scale.set(cr / 1.6, h / 4.76, cr / 1.6); o.rotation.set(0, r, 0); o.updateMatrix(); // old placeholder: crown 1.6 m, 4.76 m tall
        trees.setMatrixAt(i, o.matrix);
        const v = (i * 0.618) % 1; // per-tree tint so the crowns are not all one green
        trees.setColorAt(i, c.setRGB(0.75 + v * 0.35, 0.85 + ((i * 0.37) % 1) * 0.25, 0.7 + v * 0.2));
      }
      trees.computeBoundingSphere();
      trees.castShadow = true; trees.receiveShadow = true;
      group.add(trees);
      disposables.push({ dispose: () => trees.dispose() });
    }
    for (const id of m.protectedIds) this.protectedIds.add(id);
    // Memory: once on the GPU, vertex arrays are not needed in JS. Keep only what the colliders read
    // (ground, building and surface positions and indices); drop the rest after upload.
    const keep = new Set<ArrayLike<number>>([m.ground.pos, m.ground.index, bp, bi, sf.pos, sf.index]);
    group.traverse((o) => {
      const g = (o as THREE.Mesh).geometry;
      if (!g || (o as THREE.InstancedMesh).isInstancedMesh) return;
      for (const a of Object.values(g.attributes) as THREE.BufferAttribute[]) if (!keep.has(a.array)) a.onUpload(freeArray);
      if (g.index && !keep.has(g.index.array)) g.index.onUpload(freeArray);
    });
    stripMesh(m);
    this.root.add(group);
    this.loaded.set(k, {
      group, mesh: m, bmesh, smesh, solids, surfNear, surfFar,
      dispose: () => { const me = this.loaded.get(k); if (me) this.dropDetail(me); m.map.image.close(); this.onMapChange(); this.root.remove(group); for (const d of disposables) d.dispose(); if (me?.collider) this.physics.remove(me.collider); for (const s of solids) if (s.collider) this.physics.remove(s.collider); },
    });
    this.setMask(m.ix, m.iy, 255);
    this.onMapChange();
  }

  /** Whole-town skyline from a second worker, hidden per tile wherever detailed tiles are shown. */
  private requestFar() {
    this.farRequested = true;
    const t0 = performance.now();
    const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    w.postMessage({ type: 'base', base: this.base });
    w.postMessage({ type: 'far', skyline: this.index.skyline, minIx: this.minIx, minIy: this.minIy,
      maxIx: Math.max(...this.index.tiles.map((t) => t.ix)), maxIy: Math.max(...this.index.tiles.map((t) => t.iy)) });
    w.onmessage = (ev) => {
      if (ev.data.type !== 'far') return console.error('far worker:', ev.data.message);
      w.terminate();
      const f: FarMesh = ev.data.far;
      this.overview = { image: ev.data.overview, x0: this.minIx * TILE, y1: (Math.max(...this.index.tiles.map((t) => t.iy)) + 1) * TILE };
      this.onMapChange();
      const mat = new THREE.MeshLambertMaterial({ flatShading: true, vertexColors: true });
      mat.onBeforeCompile = (sh) => {
        sh.uniforms.uMask = { value: this.mask };
        sh.vertexShader = 'uniform sampler2D uMask;\nattribute vec2 aTile;\n' + sh.vertexShader.replace('#include <project_vertex>',
          '#include <project_vertex>\nif (texelFetch(uMask, ivec2(aTile), 0).r > 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);');
      };
      edgeFog(mat);
      const g = geometry(f.pos, { color: [f.color, 3], aTile: [f.tile, 2] }, f.index);
      for (const at of [...Object.values(g.attributes), g.index!] as THREE.BufferAttribute[]) at.onUpload(freeArray);
      const far = new THREE.Group(); far.name = 'far';
      far.add(...pieces(g, ranges(f.cells), mat));
      this.scene.add(far);
      this.farMs = performance.now() - t0;
      performance.mark('far-skyline-shown');
    };
  }
}
