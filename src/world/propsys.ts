// S6 street furniture drawing: CC models from public/models/props (manifest `props`) plus two built in code
// (double-arm street light, bus stop pole), instanced per type and distance band; lamp heads glow at night and
// the nearest lamps light the ground, roads and surfaces (LAMPS uniforms used by those shaders).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { edgeFog } from './edgefog.ts';
import { LIGHT_TYPES, PROP_STRIDE, PROP_TYPES, SECTION_M } from './props.ts';
import { type Pole, type WirePoint, spans, wireLines } from './wires.ts';
import { NIGHT } from './buildings/material.ts';
import { ViewCone } from './viewcone.ts';

const NLAMPS = 24;
/** Models placed by their own origin instead of the centre of their feet. */
const OWN_ORIGIN = new Set<string>(['pool_ladder', 'playground_slide', 'playground_swing', 'guardrail', 'fence_wire', 'power_pole', 'power_pole_mv']);
const MV = PROP_TYPES.indexOf('power_pole_mv');
const Z = new THREE.Vector3(0, 0, 1);
/** Nearest street lamps to the camera (x, data y, radius, on 0/1) for the ground, road and surface shaders. */
export const LAMPS = { uLamps: { value: Array.from({ length: NLAMPS }, () => new THREE.Vector4(1e9, 1e9, 1, 0)) }, uNight: NIGHT };
/** GLSL: warm light from the nearest lamps at data-frame point p (multiply by the surface colour). */
export const LAMP_GLSL = `uniform vec4 uLamps[${NLAMPS}];\nuniform float uNight;
vec3 lampLight(vec2 p) { if (uNight <= 0.0) return vec3(0.0); float s = 0.0; for (int i = 0; i < ${NLAMPS}; i++) { vec4 l = uLamps[i]; float d = distance(p, l.xy); s += l.w * (1.0 - smoothstep(0.0, l.z, d)) * (1.0 - smoothstep(0.0, l.z, d)); }
  return vec3(1.0, 0.78, 0.5) * min(s, 1.5) * 1.6 * uNight; }
`;

interface Model { geo: THREE.BufferGeometry; mat: THREE.Material; height: number; heads: THREE.Vector3[]; front: number; /** metric model (manifest scaleToMeters 1): drawn at its own size */ metric?: boolean; /** length along x (railings are stretched to their segment) */ length?: number }
interface PropEntry { lods: Record<string, { file: string }>; scaleToMeters?: number; front?: string; heads?: number[][]; wires?: WirePoint[] }
interface Kind { near: Model | null; far: Model | null; meshes: Map<Model, THREE.InstancedMesh> }

export class PropSystem {
  readonly group = new THREE.Group();
  ready = false;
  nearDist = 70; farDist = 320;
  private kinds: (Kind | null)[] = PROP_TYPES.map(() => null);
  private glow: THREE.InstancedMesh;
  private view = new ViewCone(); private fresh = true;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private tilt = new THREE.Quaternion(); private s = new THREE.Vector3(); private p = new THREE.Vector3();
  private up = new THREE.Vector3(0, 1, 0);
  private high: boolean;
  /** Cables: one line mesh per tile, owned by the tile of each span's first pole; rebuilt when a neighbour tile adds spans. */
  private wires = new Map<Pole[], { mesh: THREE.LineSegments; n: number; box: THREE.Box3 }>();
  private wirePoints: Record<Pole['kind'], WirePoint[]> = { plain: [], mv: [] };
  private wireMat = edgeFog(new THREE.LineBasicMaterial({ color: '#1c1d1f' }));

  constructor(high: boolean) {
    this.high = high;
    if (!high) { this.nearDist = 40; this.farDist = 200; }
    const gm = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.8, 0.55).multiplyScalar(3), toneMapped: true });
    this.glow = new THREE.InstancedMesh(new THREE.SphereGeometry(0.22, 8, 6).scale(1.4, 0.5, 1.4), gm, 2000);
    this.glow.count = 0; this.glow.frustumCulled = false;
    this.group.add(this.glow);
  }

  async load(manifest: { props?: Record<string, unknown>; landmarkParts?: Record<string, PropEntry>; partNames?: string[] }, modelsUrl: string) {
    const loader = new GLTFLoader(), pp = manifest.props as Record<string, PropEntry> | undefined;
    this.wirePoints = { plain: pp?.power_pole?.wires ?? [], mv: pp?.power_pole_mv?.wires ?? [] };
    // Landmark parts: near (phone on Low) model only, so they are drawn within the near band; placed as is.
    await Promise.all((manifest.partNames ?? []).map(async (name, k) => {
      const e = manifest.landmarkParts?.[name];
      if (!e?.lods) return;
      try {
        const g = await loader.loadAsync(modelsUrl + (e.lods[this.high ? 'near' : 'phone'] ?? e.lods.near).file);
        this.kinds[PROP_TYPES.length + k] = { near: model(g.scene, this.high, { ...e, front: 'z+', scaleToMeters: 1, heads: [] }), far: null, meshes: new Map() };
      } catch (err) { console.warn('landmark part', name, err); }
    }));
    await Promise.all(PROP_TYPES.map(async (type, i) => {
      if (type === 'street_light_double') { this.kinds[i] = { near: doubleLight(), far: doubleLight(), meshes: new Map() }; return; }
      if (type === 'bus_pole') { this.kinds[i] = { near: busPole(), far: busPole(), meshes: new Map() }; return; }
      const e = manifest.props?.[type] as PropEntry | undefined;
      if (!e?.lods) {
        // No model yet (2026-12-16: model-site models removed): simple code-built stand-ins for the poles; others not drawn.
        const code = type === 'street_light_single' ? singleLight() : type === 'traffic_light' ? signalPole(4.5, 3) : type === 'ped_light' ? signalPole(2.8, 2) : null;
        if (code) this.kinds[i] = { near: code, far: code, meshes: new Map() };
        return;
      }
      try {
        const [n, f] = await Promise.all([this.high ? 'near' : 'phone', 'far'].map((l) => loader.loadAsync(modelsUrl + e.lods[l].file)));
        this.kinds[i] = { near: model(n.scene, this.high, e, OWN_ORIGIN.has(type)), far: model(f.scene, this.high, e, OWN_ORIGIN.has(type)), meshes: new Map() };
      } catch (err) { console.warn('prop', type, err); }
    }));
    this.ready = true;
  }

  /** Re-sort when the camera moved or turned, or tiles changed (`version`); props out of view are left out (near ones stay on High: they cast shadows). */
  update(cam: THREE.PerspectiveCamera, tiles: Iterable<Float32Array>, poles: Iterable<Pole[]>, version: number) {
    if (!this.ready) return;
    this.glow.visible = NIGHT.value > 0.02;
    if (!this.view.changed(cam, version, 2) && !this.fresh) return;
    this.fresh = false;
    const camera = cam.position;
    this.updateWires(camera, [...poles]);
    const n2 = this.nearDist ** 2, f2 = this.farDist ** 2;
    const lists = this.kinds.map(() => ({ near: [] as number[], far: [] as number[] }));
    const src: Float32Array[] = [], lamps: { d: number; x: number; y: number; r: number }[] = [];
    for (const arr of tiles) {
      const a = src.push(arr) - 1;
      for (let i = 0; i < arr.length; i += PROP_STRIDE) {
        const k = arr[i] | 0, dx = arr[i + 1] - camera.x, dz = arr[i + 3] - camera.z, d2 = dx * dx + dz * dz;
        if (!this.kinds[k] || d2 > f2) continue;
        if ((d2 >= n2 || !this.high) && !this.view.sees(arr[i + 1], arr[i + 2] + 3, arr[i + 3], Math.max(12, arr[i + 5]))) { /* out of view */ } else (d2 < n2 ? lists[k].near : lists[k].far).push(a, i);
        if (LIGHT_TYPES.has(k)) lamps.push({ d: d2, x: arr[i + 1], y: -arr[i + 3], r: (k === MV ? 7 : arr[i + 5]) * 1.6 }); // its lamp hangs at 7 m
      }
    }
    let glows = 0;
    this.kinds.forEach((kind, k) => {
      if (!kind) return;
      for (const [band, model] of [['near', kind.near], ['far', kind.far]] as const) {
        if (!model) continue;
        const list = lists[k][band], n = list.length / 2;
        let mesh = kind.meshes.get(model);
        if (!mesh || mesh.instanceMatrix.count < n) {
          if (mesh) { this.group.remove(mesh); mesh.dispose(); }
          mesh = new THREE.InstancedMesh(model.geo, model.mat, Math.max(8, Math.ceil(n * 1.5)));
          mesh.frustumCulled = false; mesh.castShadow = this.high && band === 'near'; mesh.receiveShadow = true;
          kind.meshes.set(model, mesh); this.group.add(mesh);
        }
        mesh.count = n; mesh.visible = n > 0;
        for (let j = 0; j < n; j++) {
          const arr = src[list[j * 2]], i = list[j * 2 + 1];
          // Lights take the data height; other metric models keep their size; railings stretch to the segment.
          const sc = (LIGHT_TYPES.has(k) && k !== MV) || !model.metric ? arr[i + 5] / model.height : 1;
          this.p.set(arr[i + 1], arr[i + 2], arr[i + 3]); this.q.setFromAxisAngle(this.up, arr[i + 4] - model.front);
          const sec = SECTION_M[PROP_TYPES[k] as keyof typeof SECTION_M]; // tiled sections follow the slope
          if (sec) this.q.multiply(this.tilt.setFromAxisAngle(Z, Math.atan(arr[i + 5] / sec)));
          if (PROP_TYPES[k] === 'railing' && model.length) this.s.set(arr[i + 5] / model.length, 1, 1); else this.s.setScalar(sc);
          this.m.compose(this.p, this.q, this.s); mesh.setMatrixAt(j, this.m);
          if (band === 'near' && LIGHT_TYPES.has(k)) for (const h of model.heads) {
            if (glows >= this.glow.instanceMatrix.count) break;
            const hp = h.clone().multiplyScalar(sc).applyQuaternion(this.q).add(this.p);
            this.m.makeTranslation(hp.x, hp.y, hp.z); this.glow.setMatrixAt(glows++, this.m);
          }
        }
        mesh.instanceMatrix.clearUpdateRanges(); mesh.instanceMatrix.addUpdateRange(0, n * 16);
        mesh.instanceMatrix.needsUpdate = true;
      }
    });
    this.glow.count = glows; this.glow.instanceMatrix.clearUpdateRanges(); this.glow.instanceMatrix.addUpdateRange(0, glows * 16); this.glow.instanceMatrix.needsUpdate = true;
    lamps.sort((a, b) => a.d - b.d);
    LAMPS.uLamps.value.forEach((v, i) => { const l = lamps[i]; if (l) v.set(l.x, l.y, l.r, 1); else v.set(1e9, 1e9, 1, 0); });
  }

  private updateWires(camera: THREE.Vector3, lists: Pole[][]) {
    const owner = new Map<Pole, Pole[]>();
    if (!lists.length && !this.wires.size) return;
    for (const l of lists) for (const p of l) owner.set(p, l);
    const per = new Map<Pole[], [Pole, Pole][]>();
    for (const s of spans(owner.keys())) { const o = owner.get(s[0])!; per.set(o, [...(per.get(o) ?? []), s]); }
    for (const [k, w] of this.wires) if (!per.has(k)) { this.group.remove(w.mesh); w.mesh.geometry.dispose(); this.wires.delete(k); }
    for (const [l, list] of per) {
      let w = this.wires.get(l);
      if (!w || w.n !== list.length) {
        if (w) { this.group.remove(w.mesh); w.mesh.geometry.dispose(); }
        const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(wireLines(list, this.wirePoints, this.high ? 8 : 5), 3));
        geo.computeBoundingBox(); geo.computeBoundingSphere();
        w = { mesh: new THREE.LineSegments(geo, this.wireMat), n: list.length, box: geo.boundingBox! };
        this.wires.set(l, w); this.group.add(w.mesh);
      }
      w.mesh.visible = w.box.distanceToPoint(camera) < this.nearDist;
    }
  }
}

/** A glTF prop as one part: parts merged, colour maps in an atlas, base at the origin (centred on its lowest
 * vertices, e.g. a pole's foot), front = +Z unless it is a lamp (front = the arm's direction). */
function model(root: THREE.Object3D, high: boolean, entry?: PropEntry, ownOrigin = false): Model {
  root.updateMatrixWorld(true);
  const parts: { geo: THREE.BufferGeometry; mat: THREE.MeshStandardMaterial }[] = [];
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const geo = (mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()).applyMatrix4(mesh.matrixWorld);
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
    if (!geo.attributes.normal) geo.computeVertexNormals();
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2).fill(0.5), 2));
    const mat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
    parts.push({ geo, mat });
  });
  // Atlas of the parts' colour maps (wrapping UVs are clamped; props are small enough for that).
  const cols = Math.ceil(Math.sqrt(parts.length)), rows = Math.ceil(parts.length / cols), size = high ? 512 : 256;
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const g = cv.getContext('2d', { willReadFrequently: true })!, cw = size / cols, ch = size / rows;
  const geos = parts.map((p, i) => {
    const cx = (i % cols) * cw, cy = Math.floor(i / cols) * ch, c = p.mat.color.clone().convertLinearToSRGB();
    const img = p.mat.map?.image as CanvasImageSource | undefined;
    if (img) {
      g.drawImage(img, cx, cy, cw, ch);
      const d = g.getImageData(cx, cy, cw, ch);
      for (let k = 0; k < d.data.length; k += 4) { d.data[k] *= c.r; d.data[k + 1] *= c.g; d.data[k + 2] *= c.b; }
      g.putImageData(d, cx, cy);
    } else { g.fillStyle = `#${c.getHexString()}`; g.fillRect(cx, cy, cw, ch); }
    const uv = p.geo.attributes.uv, out = new Float32Array(uv.count * 2);
    for (let k = 0; k < uv.count; k++) {
      const u = THREE.MathUtils.clamp(uv.getX(k) - Math.floor(uv.getX(k) === 1 ? 0 : uv.getX(k)), 0, 1), v = THREE.MathUtils.clamp(uv.getY(k) - Math.floor(uv.getY(k) === 1 ? 0 : uv.getY(k)), 0, 1);
      out[k * 2] = ((i % cols) + 0.02 + u * 0.96) / cols; out[k * 2 + 1] = (Math.floor(i / cols) + 0.02 + v * 0.96) / rows;
    }
    p.geo.setAttribute('uv', new THREE.BufferAttribute(out, 2));
    return p.geo;
  });
  const geo = mergeGeometries(geos)!;
  geo.computeBoundingBox();
  const bb = geo.boundingBox!, h = bb.max.y - bb.min.y || 1, pos = geo.attributes.position;
  let bx = 0, bz = 0, bn = 0;
  for (let k = 0; k < pos.count; k++) if (pos.getY(k) < bb.min.y + h * 0.03) { bx += pos.getX(k); bz += pos.getZ(k); bn++; }
  const ox = ownOrigin ? 0 : bx / Math.max(1, bn), oy = bb.min.y, oz = ownOrigin ? 0 : bz / Math.max(1, bn);
  geo.translate(-ox, -oy, -oz);
  // Lamp arm: from the pole axis to the highest far-out vertices.
  let ax = 0, az = 0, an = 0;
  for (let k = 0; k < pos.count; k++) if (pos.getY(k) > h * 0.85) { ax += pos.getX(k); az += pos.getZ(k); an++; }
  const armLen = Math.hypot(ax / Math.max(1, an), az / Math.max(1, an));
  // The manifest says where the model faces and where its lamps are; else guess from the arm.
  const FRONT: Record<string, number> = { 'x+': Math.PI / 2, 'x-': -Math.PI / 2, 'z+': 0, 'z-': Math.PI };
  const front = entry?.front && FRONT[entry.front] != null ? FRONT[entry.front] : armLen > h * 0.05 ? Math.atan2(ax, az) : 0;
  const heads = entry?.heads ? entry.heads.map(([x, y, z]) => new THREE.Vector3(x - ox, y - oy, z - oz))
    : armLen > h * 0.05 ? [new THREE.Vector3(ax / an, h * 0.96, az / an)] : [];
  geo.computeBoundingSphere();
  const tex = new THREE.CanvasTexture(cv); tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace;
  const mat = edgeFog(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, metalness: 0.3, side: THREE.DoubleSide }));
  return { geo, mat, height: h, heads, front, metric: entry?.scaleToMeters === 1, length: bb.max.x - bb.min.x };
}

/** Galvanised 12 m pole with two arms and lamp heads (median lights), built in code. */
function doubleLight(): Model {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(new THREE.CylinderGeometry(0.09, 0.14, 12, 10).translate(0, 6, 0));
  for (const s of [-1, 1]) {
    parts.push(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 6).rotateZ(Math.PI / 2 - s * 0.12).translate(s * 1.1, 11.9, 0));
    parts.push(new THREE.BoxGeometry(0.7, 0.14, 0.32).translate(s * 2.25, 12.0, 0));
  }
  const geo = mergeGeometries(parts.map((p) => p.toNonIndexed()))!;
  return { geo, mat: edgeFog(new THREE.MeshStandardMaterial({ color: '#9aa0a3', roughness: 0.45, metalness: 0.6 })), height: 12, heads: [new THREE.Vector3(-2.25, 11.88, 0), new THREE.Vector3(2.25, 11.88, 0)], front: Math.PI / 2 };
}

/** Bus stop pole with the sign plate (Israeli style: white plate with a blue band), built in code. */
function busPole(): Model {
  const pole = new THREE.CylinderGeometry(0.04, 0.04, 2.8, 8).translate(0, 1.4, 0).toNonIndexed();
  const plate = new THREE.BoxGeometry(0.5, 0.65, 0.03).translate(0, 2.4, 0).toNonIndexed();
  const band = new THREE.BoxGeometry(0.52, 0.14, 0.035).translate(0, 2.62, 0).toNonIndexed();
  const col = (g: THREE.BufferGeometry, c: string) => { const k = new THREE.Color(c); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).map((_, i) => [k.r, k.g, k.b][i % 3]), 3)); return g; };
  const geo = mergeGeometries([col(pole, '#8a8f93'), col(plate, '#f2f2ee'), col(band, '#1f4e9c')])!;
  return { geo, mat: edgeFog(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.2 })), height: 2.8, heads: [], front: 0 };
}

const metal = () => edgeFog(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.5 }));
function coloured(parts: [THREE.BufferGeometry, string][]) {
  return mergeGeometries(parts.map(([g, c]) => {
    const n = g.toNonIndexed(), k = new THREE.Color(c);
    for (const key of Object.keys(n.attributes)) if (key !== 'position' && key !== 'normal') n.deleteAttribute(key);
    n.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 3).map((_, i) => [k.r, k.g, k.b][i % 3]), 3));
    return n;
  }))!;
}

/** Single-arm galvanised street light (8 m in the model; scaled to the data height), arm along +X. */
function singleLight(): Model {
  const geo = coloured([
    [new THREE.CylinderGeometry(0.07, 0.11, 8, 10).translate(0, 4, 0), '#9aa0a3'],
    [new THREE.CylinderGeometry(0.045, 0.045, 1.6, 6).rotateZ(Math.PI / 2 - 0.12).translate(0.8, 7.92, 0), '#9aa0a3'],
    [new THREE.BoxGeometry(0.6, 0.12, 0.28).translate(1.65, 8.0, 0), '#7d8387'],
  ]);
  return { geo, mat: metal(), height: 8.06, heads: [new THREE.Vector3(1.65, 7.9, 0)], front: Math.PI / 2 };
}

/** Signal pole with a dark head (3 lamps for traffic, 2 for pedestrians), facing +Z. */
function signalPole(h: number, lamps: number): Model {
  const parts: [THREE.BufferGeometry, string][] = [
    [new THREE.CylinderGeometry(0.06, 0.07, h, 8).translate(0, h / 2, 0), '#8a8f93'],
    [new THREE.BoxGeometry(0.32, lamps * 0.3 + 0.1, 0.22).translate(0, h - (lamps * 0.3) / 2 - 0.1, 0.12), '#1d1f21'],
  ];
  const cols = lamps === 2 ? ['#c0392b', '#3faa5b'] : ['#c0392b', '#d9a33b', '#3faa5b'];
  cols.forEach((c, k) => parts.push([new THREE.CylinderGeometry(0.09, 0.09, 0.04, 10).rotateX(Math.PI / 2).translate(0, h - 0.25 - k * 0.3, 0.24), c]));
  return { geo: coloured(parts), mat: metal(), height: h, heads: [], front: 0 };
}
