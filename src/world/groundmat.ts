// S3 ground material: the terrain mesh coloured from the tile's class map (groundcls.ts), each class a texture
// from the shared array times its average colour, blended across class borders (manual bilinear over the four
// nearest cells), with large-scale noise so fields and lawns don't tile visibly.
import * as THREE from 'three';
import { TEX, TEX_GLSL } from './buildings/material.ts';
import { edgeFog } from './edgefog.ts';
import { LAMPS, LAMP_GLSL } from './propsys.ts';
import { GROUND_CLASSES } from './groundcls.ts';
import type { Layers } from './buildings/generate.ts';

const N = GROUND_CLASSES.length;
const CLASS = {
  uClassLayer: { value: new Float32Array(N) },
  uClassTint: { value: GROUND_CLASSES.map((c) => new THREE.Color(c.tint)) },
};

export function setGroundLayers(layers: Layers) { GROUND_CLASSES.forEach((c, i) => { CLASS.uClassLayer.value[i] = layers[c.layer] ?? 0; }); }

/** One material per tile (its class map and origin); all tiles share one shader program. */
export function createGroundMaterial(cls: Uint8Array, x0: number, y0: number, high: boolean) {
  const tex = new THREE.DataTexture(cls, 256, 256, THREE.RedFormat, THREE.UnsignedByteType);
  tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.needsUpdate = true;
  const mat = high ? new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 }) : new THREE.MeshLambertMaterial();
  const own = { uCls: { value: tex }, uOrigin: { value: new THREE.Vector2(x0, y0) } };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, TEX, CLASS, own, LAMPS);
    sh.vertexShader = 'varying vec2 vGxy;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGxy = vec2(position.x, -position.z);');
    sh.fragmentShader = TEX_GLSL + LAMP_GLSL + `uniform sampler2D uCls;\nuniform vec2 uOrigin;\nuniform float uClassLayer[${N}];\nuniform vec3 uClassTint[${N}];\nvarying vec2 vGxy;
float gh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gh(i), gh(i + vec2(1, 0)), f.x), mix(gh(i + vec2(0, 1)), gh(i + vec2(1, 1)), f.x), f.y); }
vec3 classColor(ivec2 c, vec2 w) {
  int id = int(texelFetch(uCls, clamp(c, ivec2(0), ivec2(255)), 0).r * 255.0 + 0.5);
  float layer = uClassLayer[id];
  return uClassTint[id] * texRatio(layer, w);
}
` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
{
  vec2 g = vGxy - uOrigin - 0.5, f = fract(g); ivec2 c = ivec2(floor(g));
  // Wobble the blend so class borders are not straight 1 m steps.
  f = clamp(f + (vec2(gnoise(vGxy * 0.9), gnoise(vGxy * 0.9 + 7.0)) - 0.5) * 0.6, 0.0, 1.0);
  vec3 a = classColor(c, vGxy), b = classColor(c + ivec2(1, 0), vGxy), d = classColor(c + ivec2(0, 1), vGxy), e = classColor(c + ivec2(1, 1), vGxy);
  vec3 col = mix(mix(a, b, f.x), mix(d, e, f.x), f.y);
  float macro = 0.9 + 0.2 * gnoise(vGxy * 0.02) + 0.06 * gnoise(vGxy * 0.15);
  diffuseColor.rgb *= col * macro;
}`).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * lampLight(vGxy);');
  };
  mat.customProgramCacheKey = () => 'ground-v1';
  edgeFog(mat);
  return { material: mat, dispose: () => { tex.dispose(); mat.dispose(); } };
}
