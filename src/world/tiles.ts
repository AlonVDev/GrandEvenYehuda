// Chunk streaming: asks the worker for tiles near the player, adds/removes meshes and colliders.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Physics } from '../physics.ts';
import type { Collider } from '@dimforge/rapier3d';
import { edgeFog } from './edgefog.ts';
import { TILE } from './geom.ts';
import type { BuildingArrays } from './buildings/bsoup.ts';
import { TREE_STRIDE } from './mesher.ts';
import { createGroundMaterial } from './groundmat.ts';
import type { FarMesh, TileEntry, TileIndex, TileMesh } from './types.ts';

const key = (ix: number, iy: number) => `${ix},${iy}`;
export const tileOf = (x: number, y: number) => [Math.floor(x / TILE), Math.floor(y / TILE)] as const;

interface Loaded { group: THREE.Group; mesh: TileMesh; collider?: Collider; detail?: THREE.Mesh; detailCollider?: Collider; detailLedges?: boolean; bmesh?: THREE.Mesh; smesh?: THREE.Mesh; grass?: Float32Array; dispose: () => void }

const flat = (o: THREE.MeshLambertMaterialParameters = {}) => edgeFog(new THREE.MeshLambertMaterial({ flatShading: true, ...o }));
/** Generated-building geometry: BSoup attributes (generator) or the old boxes padded to them (?gen=0). */
function buildingGeometry(b: BuildingArrays) {
  return geometry(b.pos, { normal: [b.normal, 3], color: [b.color, 3], aUvm: [b.uv, 2], aLayer: [b.layer, 1], aWin: [b.win, 4], aWin2: [b.win2, 2] });
}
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

function geometry(pos: Float32Array, attrs: Record<string, [Float32Array, number]> = {}, index?: Uint32Array) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  for (const [k, [a, n]] of Object.entries(attrs)) g.setAttribute(k, new THREE.BufferAttribute(a, n));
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
const NONE = new Float32Array(0);
/** Drop a tile's mesh arrays that only fed the GPU, keeping collider inputs, trees, props and the map picture. */
function stripMesh(m: TileMesh) {
  const r = m.roads, s = m.surfaces;
  m.roads = { pos: NONE, normal: NONE, color: NONE, uv: NONE, road: NONE, road2: NONE } as typeof r;
  m.surfaces = { surf: { ...s.surf, normal: NONE, color: NONE, uv: NONE, layer: NONE, pitch: NONE, sport: NONE }, water: { pos: NONE, uv: NONE, color: NONE } };
  m.buildings = { ...m.buildings, normal: NONE, color: NONE, uv: NONE, layer: NONE, win: NONE, win2: NONE };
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
  radius = 3;
  /** Old placeholder trees (no tree models: ?gen=0 or the manifest failed); else treesys.ts draws them. */
  oldTrees = false;
  /** Tree arrays of the tiles in view (for treesys.ts). */
  /** Grass clumps of the tiles next to the player (grass.ts). */
  *grassArrays() { for (const t of this.loaded.values()) if (t.grass && t.group.visible) yield t.grass; }
  /** Street furniture of the tiles in view (propsys.ts). */
  *propArrays() { for (const t of this.loaded.values()) if (t.group.visible && t.mesh.props?.length) yield t.mesh.props; }
  /** Electricity poles per tile in view (cables: propsys.ts). */
  *poleLists() { for (const t of this.loaded.values()) if (t.group.visible && t.mesh.poles.length) yield t.mesh.poles; }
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
  private detailQueue: { ix: number; iy: number; detail: BuildingArrays; ms: number; grass?: Float32Array; walls?: Float32Array; ledges?: boolean }[] = [];
  /** Phones (Low): window sills and shutter boxes only on the player's own tile (perf fix 4). */
  ledgesOwnTileOnly = false;

  constructor(readonly index: TileIndex, readonly base: string, private scene: THREE.Scene, private physics: Physics, private renderer: THREE.WebGLRenderer,
    options: { gen?: boolean; layers?: Record<string, number>; landmarks?: unknown; partNames?: string[] } = {}) {
    for (const e of index.tiles) this.entries.set(key(e.ix, e.iy), e);
    this.minIx = Math.min(...index.tiles.map((t) => t.ix));
    this.minIy = Math.min(...index.tiles.map((t) => t.iy));
    const w = Math.max(...index.tiles.map((t) => t.ix)) - this.minIx + 1, h = Math.max(...index.tiles.map((t) => t.iy)) - this.minIy + 1;
    this.mask = new THREE.DataTexture(new Uint8Array(w * h), w, h, THREE.RedFormat);
    this.mask.needsUpdate = true;
    scene.add(this.root);
    this.worker.postMessage({ type: 'base', base, gen: options.gen, layers: options.layers, landmarks: options.landmarks, partNames: options.partNames });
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

  /** Call every frame with the player's data-frame position. */
  update(x: number, y: number) {
    const dq = this.detailQueue.shift();
    if (dq) this.addDetail(dq.ix, dq.iy, dq.detail, dq.ms, dq.grass, dq.walls, dq.ledges);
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
      const ledges = !this.ledgesOwnTileOnly || d === 0;
      // A tile's detail level changed (phones: the player moved to or from it): rebuild its detail.
      if (t.detail && t.detailLedges !== ledges && d <= this.detailRadius && !this.detailInflight.has(k) && this.detailInflight.size < 2) {
        const e = this.entries.get(k);
        if (e) { this.detailInflight.add(k); this.worker.postMessage({ type: 'detail', entry: e, ledges }); }
      } else if (d <= this.detailRadius && !t.detail && !this.detailInflight.has(k) && this.detailInflight.size < 2) {
        const e = this.entries.get(k);
        if (e) { this.detailInflight.add(k); this.worker.postMessage({ type: 'detail', entry: e, ledges }); }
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

  private addDetail(ix: number, iy: number, arr: BuildingArrays, ms: number, grass?: Float32Array, walls?: Float32Array, ledges = true) {
    const k = key(ix, iy), t = this.loaded.get(k);
    this.detailInflight.delete(k);
    this.workerMs.detail = ms;
    if (!t) return;
    if (t.detail) this.dropDetail(t); // replaced by a new level
    if (grass) t.grass = grass;
    t.detailLedges = ledges;
    // A tile with no buildings still gets an (empty) detail marker, so it is not asked for again every frame.
    if (!arr.pos.length) { t.detail = new THREE.Mesh(); t.group.add(t.detail); return; }
    const mesh = new THREE.Mesh(buildingGeometry(arr), this.buildingMat);
    for (const at of Object.values(mesh.geometry.attributes) as THREE.BufferAttribute[]) at.onUpload(freeArray);
    mesh.receiveShadow = true; mesh.castShadow = false; // small parts: shadows would cost more than they show
    t.detail = mesh; t.group.add(mesh);
    // Only garden walls collide; sills, shutters, AC units and the like are too small to matter on foot.
    if (walls?.length) t.detailCollider = this.physics.addTris(walls);
  }

  private dropDetail(t: Loaded) {
    if (!t.detail) return;
    t.group.remove(t.detail); t.detail.geometry.dispose(); t.detail = undefined; t.grass = undefined;
    if (t.detailCollider) { this.physics.remove(t.detailCollider); t.detailCollider = undefined; }
  }

  hasTile(x: number, y: number) { return this.entries.has(key(...tileOf(x, y))); }

  hasCollider(x: number, y: number) { return !!this.loaded.get(key(...tileOf(x, y)))?.collider; }

  private setMask(ix: number, iy: number, v: number) {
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
    if (m.roads.pos.length) add(new THREE.Mesh(geometry(m.roads.pos, { normal: [m.roads.normal, 3], color: [m.roads.color, 3], aRUv: [m.roads.uv, 2], aRoad: [m.roads.road, 4], aRoad2: [m.roads.road2, 2] }), this.roadMat));
    const sf = m.surfaces.surf, wt = m.surfaces.water;
    if (sf.pos.length) add(new THREE.Mesh(geometry(sf.pos, { normal: [sf.normal, 3], color: [sf.color, 3], aUvm: [sf.uv, 2], aLayer: [sf.layer, 1], aPitch: [sf.pitch, 4], aSport: [sf.sport, 1] }), this.surfMat));
    if (wt.pos.length) { const wg = geometry(wt.pos, { uv: [wt.uv, 2], color: [wt.color, 3] }); wg.computeVertexNormals(); add(new THREE.Mesh(wg, this.waterMat)); }
    const bmesh = m.buildings.pos.length ? add(new THREE.Mesh(buildingGeometry(m.buildings), this.buildingMat), false) : undefined;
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
    // Memory: once on the GPU, vertex arrays are not needed in JS. Keep only what the tile collider reads
    // (ground grid and index, building and surface positions); drop the rest after upload.
    const keep = new Set<ArrayLike<number>>([m.ground.pos, m.buildings.pos, m.surfaces.surf.pos]);
    group.traverse((o) => {
      const g = (o as THREE.Mesh).geometry;
      if (!g || (o as THREE.InstancedMesh).isInstancedMesh) return;
      for (const a of Object.values(g.attributes) as THREE.BufferAttribute[]) if (!keep.has(a.array)) a.onUpload(freeArray);
      if (g.index && g.index.array !== m.ground.index) g.index.onUpload(freeArray);
    });
    stripMesh(m);
    this.root.add(group);
    this.loaded.set(k, {
      group, mesh: m, bmesh, smesh,
      dispose: () => { const me = this.loaded.get(k); if (me) this.dropDetail(me); m.map.image.close(); this.onMapChange(); this.root.remove(group); for (const d of disposables) d.dispose(); if (this.loaded.get(k)?.collider) this.physics.remove(this.loaded.get(k)!.collider!); },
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
      const mesh = new THREE.Mesh(geometry(f.pos, { color: [f.color, 3], aTile: [f.tile, 2] }), mat);
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.farMs = performance.now() - t0;
      performance.mark('far-skyline-shown');
    };
  }
}
