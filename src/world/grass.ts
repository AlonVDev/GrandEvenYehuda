// S8: grass near the player. The worker rasterises where grass grows (lawns in plots, parks, grass areas,
// cemeteries; dry grass on nature/scrub) at 1 m and scatters clumps; the main thread draws the clumps within a
// short radius of the camera as one instanced mesh, swaying in the wind and shrinking away at the edge.
import * as THREE from 'three';
import { CAR_ROADS } from './mesher.ts';
import type { TileData, XY } from './types.ts';
import { edgeFog } from './edgefog.ts';
import { Raster } from './raster.ts';
import { pointInRing } from './geom.ts';
import { markRing } from './streets/marks.ts';
import { parkingOf } from './streets/roads.ts';

/** Floats per clump: x, elevation, z (Three.js frame), dry (0/1). */
export const GRASS_STRIDE = 4;
const LUSH = new Set(['grass', 'park', 'cemetery', 'playground_edge', 'village_green', 'garden']);
const DRY = new Set(['nature', 'scrub', 'meadow']);

/** Clumps for one tile: a 1 m mask rasterised in plain JS (fast in a worker), then scattered. density = per m2. */
export function grassPoints(t: TileData, hAt: (x: number, y: number) => number, density = 1): Float32Array {
  const S = 256, [x0, y0] = t.bounds, R = new Raster(x0, y0, S), mask = R.data;
  const fill = (rings: XY[][], v: number) => R.fill(rings, v);
  const stroke = (pts: XY[], hw: number) => R.stroke(pts, hw, 0);
  for (const a of t.areas) if (!a.ring_zone && (LUSH.has(a.kind) || DRY.has(a.kind))) fill([a.ring, ...(a.holes ?? [])], DRY.has(a.kind) ? 1 : 2);
  for (const p of t.plots ?? []) fill([p.ring, ...(p.holes ?? [])], 2);
  // Not on hard or wet ground: pitches, playgrounds, pools, water, parking, squares; buildings; roads and paths.
  for (const a of t.areas) if (['pitch', 'playground', 'pool', 'water', 'parking', 'square', 'pedestrian', 'plaza'].includes(a.kind)) fill([a.ring, ...(a.holes ?? [])], 0);
  for (const m of t.marks ?? []) if (m.k === 'bays') { const r = markRing(m); fill([r], 0); stroke([...r, r[0]], 0.6); }
  for (const b of t.buildings) fill([b.ring, ...(b.holes ?? [])], 0);
  // The mask judges a cell by its centre: also clear cells within 1 m of every wall, so no clump lands in a
  // footprint's notch or pokes through a wall (and with the per-clump check below, none grows inside).
  for (const b of t.buildings) for (const r of [b.ring, ...(b.holes ?? [])]) stroke([...r, r[0]], 1.0);
  for (const r of [...t.roads, ...t.sidewalks]) { const p = parkingOf(r); stroke(r.pts, ((r.w ?? 2) + (CAR_ROADS.has(r.kind) ? 1.5 : 0.6)) / 2 + Math.max(p.left.w, p.right.w)); }
  const out: number[] = [];
  // Footprints with bounding boxes, for the exact point-in-polygon check per clump.
  const near = t.buildings.map((b) => { const xs = b.ring.map((p) => p[0]), ys = b.ring.map((p) => p[1]); return { ring: b.ring, bb: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] }; });
  let seed = (t.ix * 73856093) ^ (t.iy * 19349663);
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) | 0) >>> 0) / 4294967296;
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const v = mask[j * S + i];
    if (!v) continue;
    for (let n = density; n > 0; n -= 1) {
      if (n < 1 && rnd() >= n) continue;
      const x = x0 + i + rnd(), y = y0 + j + rnd();
      if (near.some((b) => x >= b.bb[0] && x <= b.bb[2] && y >= b.bb[1] && y <= b.bb[3] && pointInRing(x, y, b.ring))) continue;
      out.push(x, hAt(x, y), -y, v === 1 ? 1 : 0);
    }
  }
  return new Float32Array(out);
}

/** A tile's clumps sorted into GC x GC squares of GRASS_CELL metres, so a frame looks only at the squares near the camera.
 * start[c]..start[c + 1]: the clumps (not floats) of square c = row * GC + column, from the tile corner (x0, z0). */
export interface GrassCells { pts: Float32Array; start: Uint32Array; x0: number; z0: number }
export const GRASS_CELL = 16, GC = 256 / GRASS_CELL;
export function binGrass(pts: Float32Array, x0: number, z0: number): GrassCells {
  const n = pts.length / GRASS_STRIDE, start = new Uint32Array(GC * GC + 1), out = new Float32Array(pts.length);
  const at = (v: number) => Math.min(GC - 1, Math.max(0, Math.floor(v / GRASS_CELL)));
  const cell = (i: number) => at(pts[i * GRASS_STRIDE + 2] - z0) * GC + at(pts[i * GRASS_STRIDE] - x0);
  for (let i = 0; i < n; i++) start[cell(i) + 1]++;
  for (let c = 0; c < GC * GC; c++) start[c + 1] += start[c];
  const next = start.slice();
  for (let i = 0; i < n; i++) out.set(pts.subarray(i * GRASS_STRIDE, (i + 1) * GRASS_STRIDE), next[cell(i)]++ * GRASS_STRIDE);
  return { pts: out, start, x0, z0 };
}

/** One clump: 7 thin leaning blades, dark at the root, lighter at the tip. Height 1 (scaled per instance). */
function clumpGeometry() {
  const pos: number[] = [], col: number[] = [];
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2 + k * 0.7, r = 0.04 + (k % 3) * 0.05, lean = 0.1 + (k % 2) * 0.12, w = 0.045;
    const cx = Math.cos(a) * r, cz = Math.sin(a) * r, tx = cx + Math.cos(a) * lean, tz = cz + Math.sin(a) * lean, h = 0.75 + (k % 4) * 0.08;
    const px = -Math.sin(a) * w, pz = Math.cos(a) * w;
    pos.push(cx - px, 0, cz - pz, cx + px, 0, cz + pz, tx, h, tz);
    col.push(0.2, 0.32, 0.1, 0.2, 0.32, 0.1, 0.55, 0.68, 0.3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  return g;
}

export class GrassSystem {
  readonly mesh: THREE.InstancedMesh;
  private time = { value: 0 };
  private seen = '';
  private last = new THREE.Vector3(1e9, 0, 0);
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private s = new THREE.Vector3(); private p = new THREE.Vector3(); private c = new THREE.Color();
  private up = new THREE.Vector3(0, 1, 0);
  /** Radius (m) and the share of the worker's clumps drawn (phones: fewer, nearer). */
  private radius: number;
  private keep: number;
  constructor(radius: number, keep: number, capacity = Math.ceil(Math.PI * radius * radius * 2)) {
    this.radius = radius; this.keep = keep;
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    const uR = { value: radius };
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = this.time; sh.uniforms.uR = uR;
      sh.vertexShader = 'uniform float uTime;\nuniform float uR;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
vec3 base = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
float fade = 1.0 - smoothstep(uR * 0.7, uR, distance(base.xz, cameraPosition.xz));
transformed *= fade;
float sway = sin(uTime * 1.7 + base.x * 0.35 + base.z * 0.21) * 0.08 + sin(uTime * 3.1 + base.x) * 0.03;
transformed.x += sway * transformed.y; transformed.z += sway * 0.6 * transformed.y;`);
    };
    edgeFog(mat);
    this.mesh = new THREE.InstancedMesh(clumpGeometry(), mat, capacity);
    this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.receiveShadow = true;
  }

  update(dt: number, camera: THREE.Vector3, tiles: Iterable<GrassCells>) {
    this.time.value += dt;
    // Only when the camera moved or tiles came or went; clumps are shrunk to nothing at the radius, so a metre is early enough.
    const list = [...tiles], seen = list.map((t) => `${t.x0},${t.z0}`).join(' ');
    if (seen === this.seen && camera.distanceToSquared(this.last) < 1) return;
    this.seen = seen; this.last.copy(camera);
    const r2 = this.radius ** 2, cap = this.mesh.instanceMatrix.count;
    let n = 0;
    for (const { pts: arr, start, x0, z0 } of list) for (let row = 0; row < GC; row++) for (let c = 0; c < GC; c++) {
      const cx = x0 + c * GRASS_CELL, cz = z0 + row * GRASS_CELL;
      if (Math.max(cx - camera.x, 0, camera.x - cx - GRASS_CELL) ** 2 + Math.max(cz - camera.z, 0, camera.z - cz - GRASS_CELL) ** 2 > r2) continue;
      for (let i = start[row * GC + c] * GRASS_STRIDE, e = start[row * GC + c + 1] * GRASS_STRIDE; i < e && n < cap; i += GRASS_STRIDE) {
        if (this.keep < 1 && ((i / GRASS_STRIDE) * 0.618) % 1 > this.keep) continue;
        const dx = arr[i] - camera.x, dz = arr[i + 2] - camera.z;
        if (dx * dx + dz * dz > r2) continue;
        const h = 0.2 + ((arr[i] * 7.3 + arr[i + 2] * 3.1) % 1 + 1) % 1 * 0.18;
        this.p.set(arr[i], arr[i + 1], arr[i + 2]); this.q.setFromAxisAngle(this.up, (arr[i] * 13.7) % 6.28); this.s.set(h * 2.2, h, h * 2.2);
        this.m.compose(this.p, this.q, this.s); this.mesh.setMatrixAt(n, this.m);
        this.mesh.setColorAt(n, arr[i + 3] > 0.5 ? this.c.setRGB(1.5, 1.25, 0.6) : this.c.setRGB(1, 1, 1));
        n++;
      }
    }
    this.mesh.count = n;
    for (const [a, s] of [[this.mesh.instanceMatrix, 16], [this.mesh.instanceColor, 3]] as const) if (a) { a.clearUpdateRanges(); a.addUpdateRange(0, n * s); a.needsUpdate = true; }
  }
}
