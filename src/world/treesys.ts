// Realistic trees: instanced species models (public/models/trees, manifest `trees`) in three distance bands —
// the detailed model near the player, the light model further out, and a camera-facing impostor (a picture of
// the light model rendered once in the browser at load) for everything else. Sizes come from the data (crown
// radius, height by species: mesher.trees()). Draw calls: one per species, band and model part that has trees.
import * as THREE from 'three';
import { GLTFLoader, type GLTFParser } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { edgeFog } from './edgefog.ts';
import { SPECIES, TREE_STRIDE } from './mesher.ts';
import { ViewCone } from './viewcone.ts';

/** Data species code -> manifest key. */
const MODEL_KEY: Record<string, string> = { ficus: 'ficus', washingtonia: 'washingtonia', canary: 'canary_palm', olive: 'olive', cypress: 'cypress', citrus: 'sour_orange', jacaranda: 'jacaranda', pine: 'pine', eucalyptus: 'eucalyptus' };

interface Part { geo: THREE.BufferGeometry; mat: THREE.Material; mesh: THREE.InstancedMesh | null }
interface Band { parts: Part[]; count: number }
interface Kind { rho: number; near: Band; mid: Band; imp: Band; impSize: number }
export interface TreeManifest { trees?: Record<string, { lods: Record<string, { file: string }>; variants?: { lods: Record<string, { file: string }> }[] } | string> }

/** GLTFLoader has no spec-gloss support any more; the ficus model uses it. Take its diffuse map and colour. */
class SpecGlossFallback {
  name = 'KHR_materials_pbrSpecularGlossiness';
  constructor(private parser: GLTFParser) {}
  extendMaterialParams(index: number, params: Record<string, unknown>) {
    const def = this.parser.json.materials[index], ext = def.extensions?.[this.name];
    if (!ext) return Promise.resolve();
    if (ext.diffuseFactor) params.color = new THREE.Color().setRGB(ext.diffuseFactor[0], ext.diffuseFactor[1], ext.diffuseFactor[2], THREE.LinearSRGBColorSpace);
    const out: Promise<unknown>[] = [];
    if (ext.diffuseTexture) out.push(this.parser.assignTexture(params, 'map', ext.diffuseTexture, THREE.SRGBColorSpace));
    return Promise.all(out);
  }
}

/** The models switch specular off with KHR_materials_specular, which makes the loader pick MeshPhysicalMaterial,
 * the dearest one, for thousands of leaf cards. Same look for less: Lambert (no specular at all) on Low, and on
 * High a MeshStandardMaterial whose specular terms are zeroed in the shader, so the pale sheen stays off. */
function cheap(m: THREE.MeshStandardMaterial, high: boolean): THREE.Material {
  const base = { name: m.name, map: m.map, color: m.color, alphaTest: m.alphaTest, side: m.side, vertexColors: m.vertexColors, normalMap: m.normalMap, flatShading: m.flatShading };
  if (!high) return new THREE.MeshLambertMaterial(base);
  const s = new THREE.MeshStandardMaterial({ ...base, roughness: m.roughness, metalness: 0 });
  s.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
material.specularColor = vec3(0.0); material.specularColorBlended = vec3(0.0); material.specularF90 = 0.0;`);
  };
  return s;
}

export class TreeSystem {
  readonly group = new THREE.Group();
  ready = false;
  /** Band limits in metres from the camera. */
  nearDist = 22;
  midDist = 90;
  private kinds: Kind[] = [];
  /** Species index -> its variants' indices in kinds (one variant per tree, picked by position). */
  private spKinds: number[][] = SPECIES.map(() => []);
  private view = new ViewCone();
  private fresh = true;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private s = new THREE.Vector3(); private p = new THREE.Vector3();
  private up = new THREE.Vector3(0, 1, 0);
  private src: Float32Array[] = [];

  constructor(private high: boolean, private shadows: boolean) {
    this.group.name = 'trees';
    if (!high) { this.nearDist = 15; this.midDist = 55; }
  }

  async load(manifest: TreeManifest, modelsUrl: string, renderer: THREE.WebGLRenderer) {
    const loader = new GLTFLoader().register((p) => new SpecGlossFallback(p));
    const nearLod = this.high ? 'near' : 'phone';
    const per: Kind[][] = SPECIES.map(() => []);
    await Promise.all(SPECIES.map(async (sp, i) => {
      const entry = manifest.trees?.[MODEL_KEY[sp]];
      if (!entry || typeof entry === 'string') {
        // No model for this species (2026-12-16: model-site models removed): a tree built in code, with the
        // species' rough shape and colour, drawn through the same bands and impostor.
        const c = codeTree(sp), m = codeTree(sp, true);
        if (!this.high) for (const p of [...c.parts, ...m.parts]) p.mat = edgeFog(cheap(p.mat as THREE.MeshStandardMaterial, false));
        const imp = this.bakeImpostor(c.parts, c.rho, renderer);
        per[i] = [{ rho: c.rho, near: { parts: c.parts, count: 0 }, mid: { parts: m.parts, count: 0 }, imp: { parts: [imp.part], count: 0 }, impSize: imp.size }];
        return;
      }
      // The species' own model plus its variants (manifest variants[]), each a full set of bands.
      for (const set of [entry, ...((entry as { variants?: { lods: Record<string, { file: string }> }[] }).variants ?? [])]) {
        try {
          const [near, mid] = await Promise.all([nearLod, 'far'].map((l) => loader.loadAsync(modelsUrl + set.lods[l].file)));
          const n = this.normalize(near.scene, false), f = this.normalize(mid.scene, true);
          const imp = this.bakeImpostor(f.parts, f.rho, renderer);
          per[i].push({ rho: f.rho, near: { parts: n.parts, count: 0 }, mid: { parts: f.parts, count: 0 }, imp: { parts: [imp.part], count: 0 }, impSize: imp.size });
        } catch (e) { console.warn('tree model', sp, e); }
      }
    }));
    for (const [i, list] of per.entries()) for (const k of list) this.spKinds[i].push(this.kinds.push(k) - 1);
    this.ready = true;
  }

  /** Model parts in one frame: trunk base at the origin, height 1. rho = crown radius in heights. */
  private normalize(root: THREE.Object3D, light: boolean) {
    root.updateMatrixWorld(true);
    const parts: Part[] = [], box = new THREE.Box3();
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const geo = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
      for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
      // Vertex colours are dropped above (instancing keeps it lean), so the material must not expect them:
      // the ficus model has them, and missing colours read as black.
      for (const mm of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) mm.vertexColors = false;
      geo.computeBoundingBox(); box.union(geo.boundingBox!);
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      parts.push({ geo, mat: this.prepare(mats[0]), mesh: null });
    });
    const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3()), h = size.y || 1;
    for (const p of parts) { p.geo.translate(-c.x, -box.min.y, -c.z); p.geo.scale(1 / h, 1 / h, 1 / h); p.geo.computeBoundingSphere(); }
    // The light model: leave out tiny parts (dead stalks, flowers) when there are many.
    const kept = light && parts.length > 5 ? parts.filter((p) => p.geo.attributes.position.count >= 40) : parts;
    return { parts: [this.merge(kept.length ? kept : parts)], rho: Math.max(size.x, size.z) / 2 / h };
  }

  /** All parts of a model in one geometry and one material: their colour maps packed into an atlas (the models'
   * UVs all lie in 0..1), each part's colour baked in. One draw call per species and band instead of up to 15. */
  private merge(parts: Part[]): Part {
    if (parts.length === 1) return parts[0];
    const cols = Math.ceil(Math.sqrt(parts.length)), rows = Math.ceil(parts.length / cols), size = this.high ? 1024 : 512;
    const cw = Math.floor(size / cols), ch = Math.floor(size / rows);
    const cv = document.createElement('canvas'); cv.width = cw * cols; cv.height = ch * rows;
    const g = cv.getContext('2d', { willReadFrequently: true })!;
    let alpha = false;
    const geos = parts.map((p, i) => {
      const m = p.mat as THREE.MeshStandardMaterial, cx = (i % cols) * cw, cy = Math.floor(i / cols) * ch;
      const c = m.color.clone().convertLinearToSRGB();
      const img = m.map?.image as CanvasImageSource | undefined;
      if (img) {
        g.drawImage(img, cx, cy, cw, ch);
        const d = g.getImageData(cx, cy, cw, ch);
        for (let k = 0; k < d.data.length; k += 4) { d.data[k] *= c.r; d.data[k + 1] *= c.g; d.data[k + 2] *= c.b; }
        g.putImageData(d, cx, cy);
      } else { g.fillStyle = `#${c.getHexString()}`; g.fillRect(cx, cy, cw, ch); }
      if (m.alphaTest > 0) alpha = true;
      const geo = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
      const n = geo.attributes.position.count;
      if (!geo.attributes.normal) geo.computeVertexNormals();
      const uv = geo.attributes.uv ?? new THREE.BufferAttribute(new Float32Array(n * 2).fill(0.5), 2);
      const out = new Float32Array(n * 2);
      for (let k = 0; k < n; k++) {
        const u = Math.min(1, Math.max(0, uv.getX(k))), v = Math.min(1, Math.max(0, uv.getY(k)));
        out[k * 2] = ((i % cols) + 0.015 + u * 0.97) / cols;
        out[k * 2 + 1] = (Math.floor(i / cols) + 0.015 + v * 0.97) / rows;
      }
      geo.setAttribute('uv', new THREE.BufferAttribute(out, 2));
      return geo;
    });
    const tex = new THREE.CanvasTexture(cv);
    tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const mat = cheap(new THREE.MeshStandardMaterial({ map: tex, alphaTest: alpha ? 0.4 : 0, side: THREE.DoubleSide, roughness: 0.85, metalness: 0 }), this.high);
    const geo = mergeGeometries(geos)!;
    geo.computeBoundingSphere();
    return { geo, mat: edgeFog(mat), mesh: null };
  }

  private prepare(mat: THREE.Material) {
    const m = mat as THREE.MeshStandardMaterial;
    if (m.alphaTest > 0 || m.transparent) { m.alphaTest = Math.max(m.alphaTest, 0.4); m.transparent = false; m.side = THREE.DoubleSide; }
    m.metalness = 0; m.roughness = Math.max(m.roughness ?? 1, 0.8);
    // Some models ship very dark colour maps (the ficus leaves average about 15% grey); lift them to a
    // plausible foliage brightness so they don't read as black silhouettes under our lighting.
    const img = m.map?.image as CanvasImageSource & { width: number; height: number } | undefined;
    if (img && !m.userData.lifted && img.width) {
      m.userData.lifted = true;
      try {
        const cv = new OffscreenCanvas(32, 32), g = cv.getContext('2d', { willReadFrequently: true })!;
        g.drawImage(img, 0, 0, 32, 32);
        const d = g.getImageData(0, 0, 32, 32).data;
        let sum = 0, n = 0;
        for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) { sum += (d[i] + d[i + 1] + d[i + 2]) / 3; n++; }
        const mean = n ? sum / n : 128;
        if (mean < 80) m.color.multiplyScalar(Math.min(3, (80 / Math.max(10, mean)) ** 2.2));
      } catch { /* image not readable: leave it */ }
    }
    return edgeFog(cheap(m, this.high));
  }

  /** Render the light model once from the side into a texture, for a camera-facing card far away. */
  private bakeImpostor(parts: Part[], rho: number, renderer: THREE.WebGLRenderer) {
    const size = Math.max(2 * rho, 1), px = this.high ? 256 : 128;
    const rt = new THREE.WebGLRenderTarget(px, px, { colorSpace: THREE.LinearSRGBColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight('#ffffff', '#8a8070', 2.2));
    const sun = new THREE.DirectionalLight('#fff4e0', 1.6); sun.position.set(0.4, 1, 1); scene.add(sun);
    for (const p of parts) scene.add(new THREE.Mesh(p.geo, p.mat));
    const cam = new THREE.OrthographicCamera(-size / 2, size / 2, size, 0, -10, 10);
    cam.position.set(0, 0, 5); cam.lookAt(0, 0, 0);
    const prevTarget = renderer.getRenderTarget(), prevClear = renderer.getClearColor(new THREE.Color()), prevAlpha = renderer.getClearAlpha(), prevShadow = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear();
    renderer.render(scene, cam);
    renderer.setRenderTarget(prevTarget); renderer.setClearColor(prevClear, prevAlpha); renderer.shadowMap.autoUpdate = prevShadow;
    const geo = new THREE.PlaneGeometry(size, size).translate(0, size / 2, 0);
    const mat = new THREE.MeshLambertMaterial({ map: rt.texture, alphaTest: 0.45, side: THREE.DoubleSide });
    // Cylindrical billboard: the card turns about its vertical axis to face the camera.
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = 'vec3 bbCenter; vec3 bbRight; vec3 bbToCam; float bbSx; float bbSy;\n' + sh.vertexShader
        .replace('#include <defaultnormal_vertex>', `
bbCenter = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
bbSx = length(instanceMatrix[0].xyz); bbSy = length(instanceMatrix[1].xyz);
bbToCam = cameraPosition - bbCenter; bbToCam.y = 0.0; bbToCam = normalize(bbToCam + vec3(1e-5));
bbRight = normalize(cross(vec3(0.0, 1.0, 0.0), bbToCam));
vec3 transformedNormal = normalize(mat3(viewMatrix) * normalize(bbToCam + vec3(0.0, 0.6, 0.0)));`)
        .replace('#include <project_vertex>', `
vec3 bbWorld = bbCenter + bbRight * position.x * bbSx + vec3(0.0, position.y * bbSy, 0.0);
vec4 mvPosition = viewMatrix * vec4(bbWorld, 1.0);
gl_Position = projectionMatrix * mvPosition;`);
    };
    return { part: { geo, mat: edgeFog(mat), mesh: null } as Part, size };
  }

  /** Re-sort trees into bands around the camera when it has moved or turned, or tiles changed (`version`). Trees out
   * of view are left out, except the near band: their shadows can reach into view. */
  update(cam: THREE.PerspectiveCamera, tiles: Iterable<Float32Array>, version: number) {
    if (!this.ready || (!this.view.changed(cam, version, 2) && !this.fresh)) return;
    this.fresh = false;
    const camera = cam.position;
    const near2 = this.nearDist ** 2, mid2 = this.midDist ** 2;
    const lists = this.kinds.map(() => ({ near: [] as number[], mid: [] as number[], imp: [] as number[] }));
    const src: Float32Array[] = [];
    for (const arr of tiles) {
      const a = src.push(arr) - 1;
      for (let i = 0; i < arr.length; i += TREE_STRIDE) {
        const vs = this.spKinds[arr[i + 6] | 0];
        if (!vs?.length) continue;
        // Variant by position: stable for a tree, mixed along a street.
        const k = vs.length === 1 ? vs[0] : vs[Math.abs(Math.floor(arr[i] * 7.31 + arr[i + 2] * 3.17)) % vs.length];
        const dx = arr[i] - camera.x, dz = arr[i + 2] - camera.z, d2 = dx * dx + dz * dz;
        if ((d2 >= near2 || !this.shadows) && !this.view.sees(arr[i], arr[i + 1] + arr[i + 4] / 2, arr[i + 2], Math.max(arr[i + 3] * 1.5, arr[i + 4] / 2) + 3)) continue;
        (d2 < near2 ? lists[k].near : d2 < mid2 ? lists[k].mid : lists[k].imp).push(a, i);
      }
    }
    this.src = src;
    this.kinds.forEach((kind, k) => {
      if (!kind) return;
      this.fill(kind.near, kind, lists[k].near, false);
      this.fill(kind.mid, kind, lists[k].mid, false);
      this.fill(kind.imp, kind, lists[k].imp, true);
    });
  }

  private fill(band: Band, kind: Kind, list: number[], impostor: boolean) {
    const n = list.length / 2;
    band.count = n;
    for (const part of band.parts) {
      if (!part.mesh || part.mesh.instanceMatrix.count < n) {
        if (part.mesh) { this.group.remove(part.mesh); part.mesh.dispose(); }
        part.mesh = new THREE.InstancedMesh(part.geo, part.mat, Math.max(16, Math.ceil(n * 1.5)));
        part.mesh.frustumCulled = false; // instances spread over the whole loaded area
        part.mesh.castShadow = this.shadows && band === kind.near; // shadows only from the nearest band (perf fix 5) part.mesh.receiveShadow = !impostor;
        this.group.add(part.mesh);
      }
      part.mesh.count = n;
      part.mesh.visible = n > 0;
    }
    if (!n) return;
    for (let j = 0; j < n; j++) {
      const arr = this.src[list[j * 2]], i = list[j * 2 + 1];
      const r = arr[i + 3], h = arr[i + 4], hs = r / Math.max(0.05, kind.rho);
      this.p.set(arr[i], arr[i + 1] - 0.1, arr[i + 2]);
      this.q.setFromAxisAngle(this.up, arr[i + 5]);
      this.s.set(hs, h, hs); // the impostor card is drawn in the same units, so the same scale fits it
      this.m.compose(this.p, this.q, this.s);
      for (const part of band.parts) part.mesh!.setMatrixAt(j, this.m);
    }
    // Upload only the filled part of the buffer.
    for (const part of band.parts) { const a = part.mesh!.instanceMatrix; a.clearUpdateRanges(); a.addUpdateRange(0, n * 16); a.needsUpdate = true; }
  }
}

/** Simple trees built in code, height 1 with the trunk foot at the origin; rho = crown radius in heights.
 * Shapes and colours hint at the species (palm, cypress, olive, citrus, jacaranda, ficus). */
function codeTree(sp: string, light = false): { parts: Part[]; rho: number } {
  const detail = light ? 0 : 1, geos: THREE.BufferGeometry[] = [];
  const paint = (g: THREE.BufferGeometry, c: string, jitter = 0) => {
    const k = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const v = 1 + (((i * 7919) % 13) / 13 - 0.5) * jitter; a[i * 3] = k.r * v; a[i * 3 + 1] = k.g * v; a[i * 3 + 2] = k.b * v; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    for (const key of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(key)) g.deleteAttribute(key);
    geos.push(g.index ? g.toNonIndexed() : g);
  };
  const blob = (r: number, x: number, y: number, z: number, sy = 0.85) => new THREE.IcosahedronGeometry(r, detail).scale(1, sy, 1).translate(x, y, z);
  let rho = 0.35;
  if (sp === 'washingtonia' || sp === 'canary') {
    const tall = sp === 'washingtonia', trunkR = tall ? 0.018 : 0.045;
    paint(new THREE.CylinderGeometry(trunkR * 0.8, trunkR, 0.86, 8).translate(0, 0.43, 0), tall ? '#7d6a55' : '#6b5a43', 0.2);
    const fronds = tall ? 14 : 22, len = tall ? 0.2 : 0.42;
    for (let k = 0; k < fronds; k++) {
      const a = (k / fronds) * Math.PI * 2, droop = 0.25 + (k % 3) * 0.12;
      const f = new THREE.PlaneGeometry(len, len * 0.22, 3, 1).translate(len / 2, 0, 0);
      const pos = f.attributes.position;
      for (let v = 0; v < pos.count; v++) { const x = pos.getX(v); pos.setY(v, pos.getY(v) - droop * (x / len) ** 2 * len * 1.6); }
      f.rotateY(-a).translate(0, 0.86, 0);
      paint(f, tall ? '#5f7d3c' : '#4f7a35', 0.3);
    }
    rho = len * 0.9;
  } else if (sp === 'cypress') {
    paint(new THREE.CylinderGeometry(0.02, 0.03, 0.15, 6).translate(0, 0.075, 0), '#5a4630');
    paint(new THREE.ConeGeometry(0.11, 0.9, 10, 3).translate(0, 0.55, 0), '#2f4f2a', 0.25);
    paint(blob(0.1, 0, 0.3, 0, 1.6), '#34552d', 0.25);
    rho = 0.11;
  } else {
    const olive = sp === 'olive', citrus = sp === 'citrus', jac = sp === 'jacaranda';
    const trunkH = olive ? 0.38 : citrus ? 0.3 : 0.45, trunkR = olive ? 0.07 : 0.045;
    paint(new THREE.CylinderGeometry(trunkR * 0.7, trunkR, trunkH, 7).translate(0, trunkH / 2, 0), olive ? '#6e6256' : '#5d4a36', 0.25);
    const col = olive ? '#7f8c63' : citrus ? '#2f5a26' : jac ? '#7f6fae' : '#3f6a31';
    const r = olive ? 0.3 : citrus ? 0.26 : 0.32, cy = trunkH + r * 0.55;
    paint(blob(r, 0, cy, 0), col, 0.3);
    paint(blob(r * 0.7, r * 0.55, cy - r * 0.1, r * 0.2), col, 0.3);
    paint(blob(r * 0.65, -r * 0.5, cy - r * 0.05, -r * 0.3), col, 0.3);
    if (jac) paint(blob(r * 0.6, 0.1, cy + r * 0.3, -0.1), '#4f7a3a', 0.3);
    rho = r * 1.25;
  }
  const geo = mergeGeometries(geos)!;
  geo.computeBoundingBox();
  const h = geo.boundingBox!.max.y || 1;
  geo.scale(1 / h, 1 / h, 1 / h); geo.computeVertexNormals(); geo.computeBoundingSphere();
  const mat = edgeFog(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, side: THREE.DoubleSide, flatShading: true }));
  return { parts: [{ geo, mat, mesh: null }], rho: rho / h };
}
