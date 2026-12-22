// One material for every generated building: CC0 textures from public/models/manifest.json in a texture array
// (one layer per material), tinted by the vertex colour, UVs in metres; windows painted in the shader from the
// per-vertex window pattern (bsoup.ts Win), so mid-distance facades are never blank and cost no triangles.
// High quality: MeshStandardMaterial + 512 px set; Low: MeshLambertMaterial + 256 px set.
import * as THREE from 'three';
import { PV_L, PV_LAYER, PV_W } from './roofextras.ts';
import { edgeFog } from '../edgefog.ts';
import { DEFAULT_LAYERS, type Layers } from './generate.ts';

interface ManifestMat { layer: number; file: string; tileMeters?: number; tintable?: boolean; /** full path under models/, size-specific */ path?: (size: number) => string }
export interface Manifest { textureSets: Record<string, string>; materials: Record<string, ManifestMat>; groundMaterials?: Record<string, ManifestMat>;
  trees?: unknown; credits?: { line: string; url?: string; licence?: string }[];
  ground?: { dir: string; textures: Record<string, { color?: string; normal?: string; alpha?: boolean }> } }

/** Tile size (m) and tinting of the ground textures (public/models/ground). */
const GROUND_TILE: Record<string, [number, boolean]> = {
  grass: [2.5, false], dry_grass: [2.5, false], soil: [3, false], ploughed: [4, false], sand: [3, false], gravel: [2, false],
  playground_rubber: [2, true], pool_tiles: [1, false], paving_behaton: [1.6, false], paving_slab: [2, false], cobble: [1.5, false],
  hedge: [1.1, true], curb_concrete: [1, false], asphalt_new: [4, false], asphalt_old: [4, true],
};
/** Ground textures as extra layers after the building/road ones, in name order (same on main thread and worker). */
export function groundLayers(m: Manifest | null): (ManifestMat & { name: string })[] {
  if (!m?.ground) return [];
  const base = Math.max(...Object.values({ ...m.materials, ...(m.groundMaterials ?? {}) }).map((x) => x.layer), DEFAULT_LAYERS.bitumen) + 1;
  const dir = m.ground.dir;
  return Object.keys(m.ground.textures).filter((k) => m.ground!.textures[k].color && !m.ground!.textures[k].alpha && GROUND_TILE[k]).sort()
    .map((name, i) => ({ name, layer: base + i, file: m.ground!.textures[name].color!, tileMeters: GROUND_TILE[name][0], tintable: GROUND_TILE[name][1],
      path: (size: number) => `${dir}${size}/${m.ground!.textures[name].color}` }));
}

const MAX_LAYERS = 32;
/** Texture contrast: 1 = as photographed; the owner chose clearly visible textures (D1). */
const STRENGTH = 1.15;

/** Layer per material name for the worker, from the manifest (missing roof entries fall back to the defaults). */
export function layersOf(m: Manifest | null): Layers {
  const out: Layers = { ...DEFAULT_LAYERS };
  if (m) for (const [k, v] of Object.entries({ ...m.materials, ...(m.groundMaterials ?? {}) })) out[k] = v.layer;
  for (const g of groundLayers(m)) out[g.name] = g.layer;
  return out;
}

/** The shared texture array (buildings, roads, ground): uniforms any material can add to its shader. */
export const TEX = {
  uTex: { value: placeholder() as THREE.Texture },
  uTexInfo: { value: Array.from({ length: MAX_LAYERS }, () => new THREE.Vector4(1, 1, 0, 0)) },
  uTexAvg: { value: Array.from({ length: MAX_LAYERS }, () => new THREE.Vector3(1, 1, 1)) },
};
/** GLSL declarations for TEX, and a helper: texel and its tint-ratio for a layer at uv in metres. */
export const TEX_GLSL = `precision highp sampler2DArray;\nuniform sampler2DArray uTex;\nuniform vec4 uTexInfo[${MAX_LAYERS}];\nuniform vec3 uTexAvg[${MAX_LAYERS}];
vec3 texRatio(float layer, vec2 uvm) { int li = int(layer + 0.5); vec3 t = texture(uTex, vec3(uvm / uTexInfo[li].x, layer)).rgb; return t / max(uTexAvg[li], vec3(0.02)); }
`;

/** Night factor 0..1 (sky.ts), shared by every material that lights up at night. */
export const NIGHT = { value: 0 };

export function createBuildingMaterial(high: boolean) {
  const uniforms = { ...TEX, uNight: NIGHT };
  const mat = high
    ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0 })
    : new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = `attribute vec2 aUvm;\nattribute float aLayer;\nattribute vec4 aWin;\nattribute vec2 aWin2;
varying vec2 vUvm;\nvarying float vLayer;\nvarying vec4 vWin;\nvarying vec2 vWin2;\nvarying float vWall;\n` +
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvUvm = aUvm; vLayer = aLayer; vWin = aWin; vWin2 = aWin2; vWall = 1.0 - abs(normal.y);');
    sh.fragmentShader = TEX_GLSL + `uniform float uNight;\nvec3 gLit = vec3(0.0);\nfloat gGloss = 0.0;\nvarying float vWall;\nvarying vec2 vUvm;\nvarying float vLayer;\nvarying vec4 vWin;\nvarying vec2 vWin2;\n` +
      sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
{
  int li = int(vLayer + 0.5);
  vec4 info = uTexInfo[li];
  vec3 t = texture(uTex, vec3(vUvm / info.x, vLayer)).rgb;
  diffuseColor.rgb = info.y > 0.5 ? diffuseColor.rgb * mix(vec3(1.0), t / max(uTexAvg[li], vec3(0.02)), ${STRENGTH.toFixed(2)}) : t;
  if (li == ${PV_LAYER}) {
    // Solar panels: dark blue modules in thin light frames, six by ten faint cells; plain where the lines get too fine.
    vec2 m = vec2(${PV_W}, ${PV_L}), px = fwidth(vUvm) + 1e-4, q = abs(mod(vUvm + m * 0.5, m) - m * 0.5);
    vec2 cp = m / vec2(6.0, 10.0), c = abs(mod(vUvm + cp * 0.5, cp) - cp * 0.5);
    vec2 f = (1.0 - smoothstep(vec2(0.025) - px * 0.5, vec2(0.025) + px * 0.5, q)) * clamp(1.5 - px * 3.0, 0.0, 1.0);
    vec2 g = (1.0 - smoothstep(vec2(0.004), vec2(0.004) + px, c)) * clamp(1.0 - px * 25.0, 0.0, 1.0);
    vec3 cell = vec3(0.012, 0.02, 0.045) * (0.85 + 0.3 * fract(sin(dot(floor(vUvm / m), vec2(12.99, 78.23))) * 437.58));
    diffuseColor.rgb = mix(mix(cell, vec3(0.05, 0.07, 0.11), max(g.x, g.y)), vec3(0.42, 0.44, 0.46), max(f.x, f.y));
    gGloss = 1.0;
  }
  // Windows: floor height, bay, floors, floor-0 height; width share and shop-front flag (generate.ts sillOf/topOf).
  if (vWin.y > 0.0) {
    float fh = vWin.x, bay = vWin.y, hh = vUvm.y - vWin.w;
    if (hh > 0.0 && hh < vWin.z * fh) {
      float fi = floor(hh / fh), fy = hh - fi * fh;
      int fl = int(vWin2.y + 0.5);
      bool shop = (fl & 1) == 1 && fi < 0.5;
      float sill = shop ? 0.3 : 0.9, top = shop ? fh - 0.4 : min(fh - 0.45, 2.3);
      float hw = bay * (shop ? 0.85 : vWin2.x) * 0.5, bx = mod(vUvm.x, bay) - bay * 0.5;
      float fr = 0.06, rv = 0.1;
      // Fade the pattern out where it would alias (far away), towards its average darkening.
      float aa = clamp(1.6 - (fwidth(vUvm.x) + fwidth(vUvm.y)) * 4.0, 0.0, 1.0);
      if (abs(bx) < hw && fy > sill && fy < top) {
        float gy = clamp((fy - sill) / (top - sill), 0.0, 1.0);
        vec3 glass = mix(vec3(0.05, 0.07, 0.09), vec3(0.24, 0.31, 0.38), gy * 0.8 + 0.1 * sin(bx * 3.0 + fi));
        vec3 frameC = vec3(0.80, 0.79, 0.76);
        bool frame = abs(bx) > hw - fr || fy < sill + fr || fy > top - fr || (!shop && hw > 0.55 && abs(bx) < fr * 0.5);
        bool reveal = !frame && (fy > top - fr - rv || abs(bx) > hw - fr - rv * 0.6);
        vec3 w = frame ? frameC : reveal ? glass * 0.55 : glass;
        if ((fl & 8) == 8 && fi < 0.5 && abs(bx) < hw) { // window bars: 2.4 cm every 12 cm, an even shade where they are too fine to see
          float bpx = fwidth(vUvm.x) + 1e-4, bd = abs(mod(bx + hw + 0.06, 0.12) - 0.06);
          w = mix(w, vec3(0.022, 0.024, 0.026), mix(1.0 - smoothstep(0.012 - bpx * 0.5, 0.012 + bpx * 0.5, bd), 0.2, clamp(bpx * 16.0 - 0.6, 0.0, 1.0)));
        }
        diffuseColor.rgb = mix(diffuseColor.rgb * 0.8, w, aa);
        // At night about 45% of windows are lit, warm, a few cool (TV); fixed per window.
        float wid = fract(sin(dot(vec3(floor(vUvm.x / bay), fi, floor(vWin.y * 97.0 + vUvm.y * 0.0)), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
        if (!frame && wid < 0.45 * uNight) gLit = (wid < 0.06 ? vec3(0.25, 0.32, 0.5) : vec3(0.75, 0.48, 0.22)) * (0.8 + gy * 0.3) * uNight;
      } else if (!shop && ((fl & 2) == 2 && abs(bx) < hw + 0.06 && fy > sill - 0.06 && fy <= sill || (fl & 4) == 4 && abs(bx) < hw + 0.03 && fy >= top && fy < top + 0.2)) {
        // Window sill and shutter box as painted strips: the same colours and shade as the ledge pieces near the player.
        vec3 ledge = fy >= top ? vec3(0.687, 0.658, 0.604) : vec3(0.815, 0.791, 0.738);
        diffuseColor.rgb = mix(diffuseColor.rgb * 0.86, ledge * 0.745, aa);
      } else if (aa < 1.0) {
        diffuseColor.rgb *= mix(0.86, 1.0, aa);
      }
    }
  }
  // Cheap ambient occlusion: walls darken towards the ground.
  diffuseColor.rgb *= mix(1.0, mix(0.72, 1.0, smoothstep(-0.3, 1.6, vUvm.y)), step(0.5, vWall));
}`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.25, gGloss);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += gLit;');
  };
  edgeFog(mat);
  return {
    material: mat,
    /** Load the texture set into the array; the material works (untextured) until then. */
    load: (manifest: Manifest, modelsUrl: string) => loadTextures(manifest, modelsUrl, high),
  };
}

/** Load the texture set into the shared array; materials work (untextured) until then. */
export async function loadTextures(manifest: Manifest, modelsUrl: string, high: boolean) {
  const uniforms = TEX;
  {
    {
      const size = high ? 512 : 256, set = manifest.textureSets[String(size)] ?? 'tex/';
      const mats = { ...manifest.materials, ...(manifest.groundMaterials ?? {}) };
      const byLayer = new Map<number, ManifestMat>();
      for (const m of Object.values(mats)) if (!byLayer.has(m.layer)) byLayer.set(m.layer, m);
      // Roof materials have files but no entry of their own in the draft manifest.
      for (const [name, layer, tileMeters, tintable] of [['clay_tile', DEFAULT_LAYERS.clay_tile, 2, true], ['bitumen', DEFAULT_LAYERS.bitumen, 3, true]] as const) {
        if (!byLayer.has(layer)) byLayer.set(layer, { layer, file: `${name}.jpg`, tileMeters, tintable });
      }
      for (const gl of groundLayers(manifest)) byLayer.set(gl.layer, gl);
      const n = Math.max(...byLayer.keys()) + 1, data = new Uint8Array(size * size * 4 * n).fill(255);
      const cv = new OffscreenCanvas(size, size), g = cv.getContext('2d', { willReadFrequently: true })!;
      await Promise.all([...byLayer.values()].map(async (m) => {
        try {
          const blob = await fetch(`${modelsUrl}${m.path ? m.path(size) : set + m.file}`).then((r) => { if (!r.ok) throw new Error(`${r.status}`); return r.blob(); });
          const img = await createImageBitmap(blob, { resizeWidth: size, resizeHeight: size });
          return { m, img };
        } catch (e) { console.warn('texture', m.file, e); return null; }
      })).then((list) => {
        for (const x of list) {
          if (!x) continue;
          const { m, img } = x;
          g.clearRect(0, 0, size, size); g.drawImage(img, 0, 0); img.close();
          const px = g.getImageData(0, 0, size, size).data;
          data.set(px, m.layer * size * size * 4);
          let r = 0, gg = 0, b = 0;
          const lin = (v: number) => (v / 255) ** 2.2;
          for (let i = 0; i < px.length; i += 64) { r += lin(px[i]); gg += lin(px[i + 1]); b += lin(px[i + 2]); }
          const k = px.length / 64;
          uniforms.uTexAvg.value[m.layer].set(r / k, gg / k, b / k);
          uniforms.uTexInfo.value[m.layer].set(m.tileMeters ?? 3, m.tintable === false ? 0 : 1, 0, 0);
        }
      });
      const tex = new THREE.DataArrayTexture(data, size, size, n);
      tex.format = THREE.RGBAFormat;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.magFilter = THREE.LinearFilter;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.generateMipmaps = true;
      tex.anisotropy = 4;
      tex.needsUpdate = true;
      uniforms.uTex.value = tex;
    }
  }
}

function placeholder() {
  const t = new THREE.DataArrayTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, 1);
  t.needsUpdate = true;
  return t;
}
