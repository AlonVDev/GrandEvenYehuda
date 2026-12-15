// Road material: asphalt from the shared texture array (world-space UV), tinted per road class, with markings,
// tyre wear, patches, manholes and drain grates painted in the shader from the ribbon attributes (roads.ts).
// No extra triangles; markings fade where they would alias and near junctions.
import * as THREE from 'three';
import { TEX, TEX_GLSL } from '../buildings/material.ts';
import { edgeFog } from '../edgefog.ts';

const ASPHALT_LAYER = 6;

export function createRoadMaterial(high: boolean) {
  const opts = { vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
  const mat = high ? new THREE.MeshStandardMaterial({ ...opts, roughness: 0.92, metalness: 0 }) : new THREE.MeshLambertMaterial(opts);
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, TEX);
    sh.vertexShader = `attribute vec2 aRUv;\nattribute vec4 aRoad;\nattribute vec2 aRoad2;\nvarying vec2 vRUv;\nvarying vec4 vRoad;\nvarying vec2 vRoad2;\nvarying vec2 vWxy;\n` +
      sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
vRUv = aRUv; vRoad = aRoad; vRoad2 = aRoad2;
vWxy = (modelMatrix * vec4(position, 1.0)).xz * vec2(1.0, -1.0);`);
    sh.fragmentShader = TEX_GLSL + `varying vec2 vRUv;\nvarying vec4 vRoad;\nvarying vec2 vRoad2;\nvarying vec2 vWxy;
float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y); }
// Anti-aliased band of width w centred on c across coordinate x.
float band(float x, float c, float w) { float px = fwidth(x) * 0.75 + 1e-4; return 1.0 - smoothstep(w * 0.5 - px, w * 0.5 + px, abs(x - c)); }
float dash(float u, float period, float on) { float px = fwidth(u) + 1e-4; float m = mod(u, period); return smoothstep(0.0, px, m) * (1.0 - smoothstep(on - px, on, m)); }
` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
{
  // Asphalt texture in world metres; the tint carries the class (newer main roads darker).
  vec3 tr = texRatio(${ASPHALT_LAYER}.0, vWxy);
  diffuseColor.rgb *= mix(vec3(1.0), tr, 1.0);
  float u = vRUv.x, v = vRUv.y, hw = vRoad2.x;
  int cls = int(vRoad.x + 0.5); float lanes = max(1.0, vRoad.y); bool one = vRoad.z > 0.5; float jd = vRoad.w;
  float far = clamp(1.4 - fwidth(u) * 1.2, 0.0, 1.0);
  // Patches and tyre tracks.
  float patchy = smoothstep(0.62, 0.7, vnoise(vWxy * 0.07 + 13.0));
  diffuseColor.rgb *= mix(1.0, 0.86, patchy * 0.8);
  float lw = 2.0 * hw / lanes, track = 0.0;
  for (int k = 0; k < 4; k++) { if (float(k) >= lanes) break; float lc = -hw + lw * (float(k) + 0.5);
    track += band(v, lc - 0.85, 0.45) + band(v, lc + 0.85, 0.45); }
  diffuseColor.rgb *= 1.0 - 0.07 * track * (0.6 + 0.4 * vnoise(vWxy * 0.5));
  // Markings by class; fade within the junction area.
  float paint = 0.0, fade = smoothstep(hw + 2.5, hw + 7.0, jd);
  bool edges = cls >= 2, twoway = !one;
  if (edges) paint += band(v, hw - 0.35, 0.15) + band(v, -hw + 0.35, 0.15);
  if (twoway && (cls == 1 || cls == 2)) paint += band(v, 0.0, 0.12) * dash(u, 9.0, 3.0);
  if (twoway && cls >= 3 && cls <= 4) paint += band(v, 0.13, 0.12) + band(v, -0.13, 0.12);
  if (cls >= 2 && lanes >= 2.0) { for (int k = 1; k < 4; k++) { if (float(k) >= lanes) break;
    float lv = -hw + lw * float(k); if (twoway && abs(lv) < 0.5) continue; paint += band(v, lv, 0.12) * dash(u, 12.0, 4.0); } }
  paint = clamp(paint, 0.0, 1.0) * fade * far * (0.75 + 0.25 * vnoise(vWxy * 3.0));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.82, 0.82, 0.78), paint);
  // Manhole covers on the centre line every 43 m, drain grates at the edge every 27 m.
  if (hw > 2.5 && jd > hw + 4.0) {
    vec2 mh = vec2(mod(u + 11.0, 43.0) - 21.5, v - (one ? 0.0 : lw * 0.5));
    float r = length(mh), cover = (1.0 - smoothstep(0.30, 0.33, r)) * far;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.16, 0.17) * (0.8 + 0.2 * step(0.5, fract((mh.x + mh.y) * 6.0))), cover);
    diffuseColor.rgb *= 1.0 - 0.35 * band(r, 0.33, 0.03) * far;
    vec2 dg = vec2(mod(u + 5.0, 27.0) - 13.5, abs(v) - (hw - 0.3));
    float grate = step(abs(dg.x), 0.3) * step(abs(dg.y), 0.18) * far;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.12) * (0.7 + 0.6 * step(0.5, fract(dg.x * 8.0))), grate);
  }
}`);
  };
  edgeFog(mat);
  return mat;
}
