// S8: grass near the player. The worker rasterises where grass grows (lawns in plots, parks, grass areas,
// cemeteries; dry grass on nature/scrub) at 1 m and scatters clumps; the main thread draws the clumps within a
// short radius of the camera as one instanced mesh, swaying in the wind and shrinking away at the edge.
import * as THREE from 'three';
import { CAR_ROADS } from './mesher.ts';
import type { TileData, XY } from './types.ts';
import { edgeFog } from './edgefog.ts';

/** Floats per clump: x, elevation, z (Three.js frame), dry (0/1). */
export const GRASS_STRIDE = 4;
const LUSH = new Set(['grass', 'park', 'cemetery', 'playground_edge', 'village_green', 'garden']);
const DRY = new Set(['nature', 'scrub', 'meadow']);

/** Clumps for one tile: a 1 m mask rasterised in plain JS (fast in a worker), then scattered. density = per m2. */
export function grassPoints(t: TileData, hAt: (x: number, y: number) => number, density = 1): Float32Array {
  const S = 256, [x0, y0] = t.bounds, mask = new Uint8Array(S * S); // row j = y0 + j (south up)
  // Even-odd scanline fill of a polygon (with holes) with value v.
  const fill = (rings: XY[][], v: number) => {
    let minY = Infinity, maxY = -Infinity;
    for (const r of rings) for (const p of r) { minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); }
    const j0 = Math.max(0, Math.floor(minY - y0)), j1 = Math.min(S - 1, Math.ceil(maxY - y0));
    const xs: number[] = [];
    for (let j = j0; j <= j1; j++) {
      const y = y0 + j + 0.5; xs.length = 0;
      for (const r of rings) for (let i = 0, k = r.length - 1; i < r.length; k = i++) {
        const a = r[k], b = r[i];
        if ((a[1] > y) !== (b[1] > y)) xs.push(a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
      }
      xs.sort((p, q) => p - q);
      for (let m = 0; m + 1 < xs.length; m += 2) {
        const i0 = Math.max(0, Math.ceil(xs[m] - x0 - 0.5)), i1 = Math.min(S - 1, Math.floor(xs[m + 1] - x0 - 0.5));
        for (let i = i0; i <= i1; i++) mask[j * S + i] = v;
      }
    }
  };
  // Thick polyline: clear cells within half width of each segment.
  const stroke = (pts: XY[], hw: number) => {
    for (let n = 0; n < pts.length - 1; n++) {
      const a = pts[n], b = pts[n + 1], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1;
      const i0 = Math.max(0, Math.floor(Math.min(a[0], b[0]) - hw - x0)), i1 = Math.min(S - 1, Math.ceil(Math.max(a[0], b[0]) + hw - x0));
      const j0 = Math.max(0, Math.floor(Math.min(a[1], b[1]) - hw - y0)), j1 = Math.min(S - 1, Math.ceil(Math.max(a[1], b[1]) + hw - y0));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const px = x0 + i + 0.5, py = y0 + j + 0.5, u = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / l2));
        const ex = px - a[0] - u * dx, ey = py - a[1] - u * dy;
        if (ex * ex + ey * ey <= hw * hw) mask[j * S + i] = 0;
      }
    }
  };
  for (const a of t.areas) if (!a.ring_zone && (LUSH.has(a.kind) || DRY.has(a.kind))) fill([a.ring, ...(a.holes ?? [])], DRY.has(a.kind) ? 1 : 2);
  for (const p of t.plots ?? []) fill([p.ring, ...(p.holes ?? [])], 2);
  // Not on hard or wet ground: pitches, playgrounds, pools, water, parking, squares; buildings; roads and paths.
  for (const a of t.areas) if (['pitch', 'playground', 'pool', 'water', 'parking', 'square', 'pedestrian', 'plaza'].includes(a.kind)) fill([a.ring, ...(a.holes ?? [])], 0);
  for (const b of t.buildings) fill([b.ring, ...(b.holes ?? [])], 0);
  for (const r of [...t.roads, ...t.sidewalks]) stroke(r.pts, ((r.w ?? 2) + (CAR_ROADS.has(r.kind) ? 1.5 : 0.6)) / 2);
  const out: number[] = [];
  let seed = (t.ix * 73856093) ^ (t.iy * 19349663);
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) | 0) >>> 0) / 4294967296;
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const v = mask[j * S + i];
    if (!v) continue;
    for (let n = density; n > 0; n -= 1) {
      if (n < 1 && rnd() >= n) continue;
      const x = x0 + i + rnd(), y = y0 + j + rnd();
      out.push(x, hAt(x, y), -y, v === 1 ? 1 : 0);
    }
  }
  return new Float32Array(out);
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
  private since = 1;
  private last = new THREE.Vector3(1e9, 0, 0);
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private s = new THREE.Vector3(); private p = new THREE.Vector3(); private c = new THREE.Color();
  private up = new THREE.Vector3(0, 1, 0);
  /** Radius (m) and the share of the worker's clumps drawn (phones: fewer, nearer). */
  private radius: number;
  private keep: number;
  constructor(radius: number, keep: number, capacity = 40000) {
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

  update(dt: number, camera: THREE.Vector3, tiles: Iterable<Float32Array>) {
    this.time.value += dt;
    this.since += dt;
    if (this.since < 0.3 && camera.distanceToSquared(this.last) < 4) return;
    this.since = 0; this.last.copy(camera);
    const r2 = this.radius ** 2, cap = this.mesh.instanceMatrix.count;
    let n = 0;
    for (const arr of tiles) {
      for (let i = 0; i < arr.length && n < cap; i += GRASS_STRIDE) {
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
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}
