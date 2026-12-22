// Road material: asphalt from the shared texture array (world-space UV), tinted per road class, with markings,
// tyre wear, patches, manholes and drain grates painted in the shader from the ribbon attributes (roads.ts).
// No extra triangles; lines start and stop where lines.ts says (aCut), and are evened out where they get thinner than a pixel.
import * as THREE from 'three';
import { TEX, TEX_GLSL } from '../buildings/material.ts';
import { KERB_LAYER, PAINT_LAYER } from './kerbs.ts';
import { DASH, PERIOD } from './lines.ts';
import { edgeFog } from '../edgefog.ts';
import { LAMPS, LAMP_GLSL } from '../propsys.ts';

const ASPHALT_LAYER = 6;

/** White road paint, the same on lines, zebras and bays: a little worn, more where the stones of the asphalt stand out
 * and in patches. xy: world metres; tr: the asphalt texture over its average; under: the asphalt's colour. */
const PAINT_GLSL = `float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y); }
vec3 roadPaint(vec2 xy, vec3 tr, vec3 under) {
  float g = dot(tr, vec3(0.3333)), patches = vnoise(xy * 0.9);
  float px = length(fwidth(xy)), wear = 0.1 + 0.2 * patches * patches + 0.32 * smoothstep(1.05, 1.6, g + 0.25 * patches) * clamp(1.4 - px * 12.0, 0.0, 1.0);
  return mix(vec3(0.8, 0.8, 0.765) * mix(1.0, g, 0.25), under, wear);
}
`;

export function createRoadMaterial(high: boolean) {
  const opts = { vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
  const mat = high ? new THREE.MeshStandardMaterial({ ...opts, roughness: 0.92, metalness: 0 }) : new THREE.MeshLambertMaterial(opts);
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, TEX, LAMPS);
    sh.vertexShader = `attribute vec2 aRUv;\nattribute vec4 aRoad;\nattribute vec2 aRoad2;\nattribute vec4 aCut;\nvarying vec4 vCut;\nvarying vec2 vRUv;\nvarying vec4 vRoad;\nvarying vec2 vRoad2;\nvarying vec2 vWxy;\n` +
      sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
vRUv = aRUv; vRoad = aRoad; vRoad2 = aRoad2; vCut = aCut;
vWxy = (modelMatrix * vec4(position, 1.0)).xz * vec2(1.0, -1.0);`);
    sh.fragmentShader = TEX_GLSL + LAMP_GLSL + `varying vec2 vRUv;\nvarying vec4 vRoad;\nvarying vec2 vRoad2;\nvarying vec2 vWxy;\nvarying vec4 vCut;
` + PAINT_GLSL + `
// Anti-aliased band of width w centred on c across coordinate x.
float band(float x, float c, float w) { float px = fwidth(x) * 0.75 + 1e-4; return 1.0 - smoothstep(w * 0.5 - px, w * 0.5 + px, abs(x - c)); }
// Lines: the share of the pixel they cover, so they thin out evenly in the distance instead of breaking up; at least
// half a pixel wide, or they would be gone at 40 m on a phone.
float line(float x, float c, float w) { float px = length(vec2(dFdx(x), dFdy(x))) + 1e-4, h = max(w, px * 0.5) * 0.5; x -= c;
  return clamp((x + h) / px + 0.5, 0.0, 1.0) - clamp((x - h) / px + 0.5, 0.0, 1.0); }
// Dashes: d counts them, whole numbers in the middle of the gaps.
float dashSum(float d) { return floor(d) * ${(DASH / PERIOD).toFixed(4)} + clamp(fract(d) - ${((1 - DASH / PERIOD) / 2).toFixed(4)}, 0.0, ${(DASH / PERIOD).toFixed(4)}); }
float dash(float d) { float px = length(vec2(dFdx(d), dFdy(d))) + 1e-4; return clamp((dashSum(d + px * 0.5) - dashSum(d - px * 0.5)) / px, 0.0, 1.0); }
// Metres left to the end of the line (below 0: past it).
float shown(float c) { return clamp(c / (length(vec2(dFdx(c), dFdy(c))) + 1e-4) + 0.5, 0.0, 1.0); }
` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
{
  // Asphalt texture in world metres; the tint carries the class (newer main roads darker).
  vec3 tr = texRatio(${ASPHALT_LAYER}.0, vWxy);
  diffuseColor.rgb *= mix(vec3(1.0), tr, 1.0);
  float u = vRUv.x, v = vRUv.y, hw = vRoad2.x;
  int cls = int(vRoad.x + 0.5); 
  // Rounded: a value carried across a triangle comes out as 1.9999 in some pixels, and lanes >= 2.0 then drew a speckled line.
  float lanes = max(1.0, floor(vRoad.y + 0.5)); bool one = vRoad.z > 0.5; float jd = vRoad.w;
  float far = clamp(1.4 - fwidth(u) * 1.2, 0.0, 1.0);
  // Patches and tyre tracks.
  float patchy = smoothstep(0.62, 0.7, vnoise(vWxy * 0.07 + 13.0));
  diffuseColor.rgb *= mix(1.0, 0.86, patchy * 0.8);
  float lw = 2.0 * hw / lanes, track = 0.0;
  for (int k = 0; k < 4; k++) { if (float(k) >= lanes) break; float lc = -hw + lw * (float(k) + 0.5);
    track += band(v, lc - 0.85, 0.45) + band(v, lc + 0.85, 0.45); }
  diffuseColor.rgb *= 1.0 - 0.07 * track * (0.6 + 0.4 * vnoise(vWxy * 0.5));
  // Markings by class, each line where lines.ts lets it show: vCut = left, centre, right, dash count.
  float paint = 0.0, L = shown(vCut.x), C = shown(vCut.y), R = shown(vCut.z), dashed = dash(vCut.w);
  bool twoway = !one;
  if (cls >= 3) paint += line(v, hw - 0.35, 0.15) * L + line(v, -hw + 0.35, 0.15) * R;
  if (twoway && (cls == 1 || cls == 2)) paint += line(v, 0.0, 0.12) * dashed * C;
  if (twoway && cls >= 3 && cls <= 4) paint += (line(v, 0.13, 0.12) + line(v, -0.13, 0.12)) * C;
  if (cls >= 2 && lanes >= 2.0) { for (int k = 1; k < 4; k++) { if (float(k) >= lanes) break;
    float lv = -hw + lw * float(k); bool mid = abs(lv) < 0.5; if (twoway && mid) continue;
    paint += line(v, lv, 0.12) * dashed * (mid ? C : lv > 0.0 ? L : R); } }
  // Parking strips beyond the carriageway: a solid line at the carriageway edge, then bays by type
  // (parallel: 6 m bays; angled: 45-degree stalls every 2.6 m; perpendicular: stalls every 2.5 m).
  int pc = int(vRoad2.y + 0.5), pl = pc / 4, pr = pc - pl * 4;
  int pt = v > hw ? pl : (v < -hw ? pr : 0);
  if (pl > 0) paint += line(v, hw, 0.12) * L;
  if (pr > 0) paint += line(v, -hw, 0.12) * R;
  if (pt > 0) {
    float d = abs(v) - hw; // 0 at the carriageway edge, growing outwards
    float along = pt == 2 ? u + d : u, period = pt == 1 ? 6.0 : 2.6;
    float px = length(vec2(dFdx(along), dFdy(along))) + 1e-4, lx = abs(mod(along + period * 0.5, period) - period * 0.5);
    paint += clamp((0.06 - lx) / px + 0.5, 0.0, 1.0) * min(1.0, 0.12 / px + 0.5) * (pt == 1 ? step(d, 0.6) : 1.0) * (v > 0.0 ? L : R);
    diffuseColor.rgb *= 1.04; // parking asphalt a touch lighter (less traffic wear)
  }
  if (paint > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, roadPaint(vWxy, tr, diffuseColor.rgb), min(paint, 1.0));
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
}`).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * lampLight(vWxy);');
  };
  edgeFog(mat);
  return mat;
}

/** S7 surfaces: texture-array layer tinted (tintable layers) or as is, plus sports lines from the pitch frame. */
export function createSurfaceMaterial(high: boolean, concrete: number) {
  // The same depth offset as the road: with less, the road came out on top of its own zebra paint further away.
  const opts = { vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide };
  const mat = high ? new THREE.MeshStandardMaterial({ ...opts, roughness: 0.9, metalness: 0 }) : new THREE.MeshLambertMaterial(opts);
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, TEX, LAMPS);
    sh.vertexShader = 'attribute vec2 aUvm;\nattribute float aLayer;\nattribute vec4 aPitch;\nattribute float aSport;\nvarying vec2 vUvm;\nvarying float vLayer;\nvarying vec4 vPitch;\nvarying float vSport;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvUvm = aUvm; vLayer = aLayer; vPitch = aPitch; vSport = aSport;');
    sh.fragmentShader = TEX_GLSL + LAMP_GLSL + `varying vec2 vUvm;\nvarying float vLayer;\nvarying vec4 vPitch;\nvarying float vSport;
` + PAINT_GLSL + `
float ln(float x, float w) { float px = fwidth(x) * 0.75 + 1e-4; return 1.0 - smoothstep(w * 0.5 - px, w * 0.5 + px, abs(x)); }
` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
{
  int li = int(vLayer + 0.5), kerb = li - ${KERB_LAYER};
  bool worn = li == ${PAINT_LAYER};
  if (worn) li = ${ASPHALT_LAYER}; else if (kerb >= 0) li = ${concrete};
  vec3 t = texture(uTex, vec3(vUvm / uTexInfo[li].x, float(li))).rgb;
  if (worn) { vec3 tr = t / max(uTexAvg[li], vec3(0.02)); diffuseColor.rgb = roadPaint(vUvm, tr, vec3(0.075, 0.075, 0.08) * tr); }
  else if (kerb >= 0) { // kerb stones 1 m long: vUvm = metres along, metres over the stone (0 = the edge, below it the face)
    float s = vUvm.x, v = vUvm.y, px = fwidth(s) + 1e-4, py = fwidth(v) + 1e-4, k = floor(s), near = clamp(1.3 - px * 6.0, 0.0, 1.0);
    vec3 grain = t / max(uTexAvg[li], vec3(0.02)); float g = dot(grain, vec3(0.3333));
    vec3 col = diffuseColor.rgb * mix(1.0, g, 0.45) * mix(1.0, 0.93 + 0.14 * fract(sin(k * 12.9898 + vLayer) * 43758.5), near);
    if (kerb > 0) {
      vec3 light = kerb == 4 ? vec3(0.76, 0.56, 0.06) : vec3(0.74, 0.74, 0.70);
      vec3 dark = kerb == 2 ? vec3(0.045, 0.12, 0.36) : kerb == 3 ? vec3(0.035, 0.035, 0.04) : vec3(0.47, 0.045, 0.04);
      // Every other stone, evened out where a stone gets smaller than a pixel.
      float h = s * 0.5, f = fwidth(h) + 1e-4, a = clamp((abs(fract(h - 0.25) - 0.5) - 0.25) / f + 0.5, 0.0, 1.0);
      a = mix(a, 0.5, smoothstep(0.4, 1.0, f));
      vec3 paint = mix(light, dark, a) * mix(1.0, g, 0.3);
      // Worn off at the edge and in patches, down to the concrete.
      float wear = smoothstep(1.06, 1.35, g + 0.16 * (1.0 - smoothstep(0.0, 0.035, abs(v)))) * near;
      col = mix(paint, col, wear * 0.8);
    }
    col *= mix(1.0, 0.5, (1.0 - smoothstep(0.004, 0.004 + px, min(fract(s), 1.0 - fract(s)))) * near); // joints
    col *= mix(1.0, 1.1, (1.0 - smoothstep(0.012, 0.012 + py, abs(v))) * near); // worn bright edge
    col *= mix(0.62, 1.0, smoothstep(-0.2, -0.06, v)); // dirt in the gutter
    diffuseColor.rgb = col;
  } else
  diffuseColor.rgb = uTexInfo[li].y > 0.5 ? diffuseColor.rgb * t / max(uTexAvg[li], vec3(0.02)) : t * diffuseColor.rgb;
  int sp = int(vSport + 0.5);
  if (sp >= 5) {
    // Crossing: road asphalt underneath (darkened to match the ribbon), white bars across, stop lines if signalised.
    diffuseColor.rgb *= vec3(0.34, 0.34, 0.36);
    float u = vPitch.x, v = vPitch.y, hl = vPitch.z, hw = vPitch.w;
    float zl = sp == 6 ? 1.6 : hl;
    float bars = step(abs(u), zl) * step(0.5, fract(v / 1.0 + 0.25)) * step(abs(v), hw - 0.4);
    float stop = sp == 6 ? ln(abs(u) - (hl - 0.5), 0.4) * step(abs(v), hw - 0.3) * step(0.0, u * v) : 0.0;
    float wear = 0.8 + 0.2 * fract(sin(dot(floor(vUvm * 3.0), vec2(12.9898, 78.233))) * 43758.5453);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.9, 0.87), clamp(bars + stop, 0.0, 1.0) * wear);
  } else if (sp > 0) {
    float u = vPitch.x, v = vPitch.y, a = vPitch.z - 1.5, b = vPitch.w - 1.5, w = 0.1, m = 0.0;
    if (sp == 3) { a = min(a, 11.9); b = min(b, 5.5); }
    if (sp == 2) { a = min(a, 14.0); b = min(b, 7.5); }
    // outline and halfway line
    m += ln(abs(u) - a, w) * step(abs(v), b + w) + ln(abs(v) - b, w) * step(abs(u), a + w) + ln(u, w) * step(abs(v), b);
    float r = length(vec2(u, v));
    if (sp == 1) { m += ln(r - min(9.15, b * 0.3), w);
      float pa = min(16.5, a * 0.3), pb = min(20.15, b * 0.6);
      m += (ln(abs(u) - (a - pa), w) * step(abs(v), pb) + ln(abs(v) - pb, w) * step(a - pa, abs(u)) * step(abs(u), a)); }
    if (sp == 2) { m += ln(r - 1.8, w); float d = length(vec2(abs(u) - (a - 1.6), v)); m += ln(d - 6.75, w) * step(abs(u), a) * step(a - 1.6 - 6.75, abs(u));
      m += ln(abs(v) - 2.45, w) * step(a - 5.8, abs(u)) * step(abs(u), a) + ln(abs(u) - (a - 5.8), w) * step(abs(v), 2.45); }
    if (sp == 3) { m += ln(abs(v) - 4.115, w) * step(abs(u), a) + ln(abs(u) - 6.4, w) * step(abs(v), 4.115) + ln(v, w) * step(abs(u), 6.4); }
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.92, 0.9), clamp(m, 0.0, 1.0) * 0.9);
  }
}`).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * lampLight(vUvm);');
  };
  edgeFog(mat);
  return mat;
}

/** Water: dark green-blue, glossy, with a moving normal map (call tick each frame). */
export function createWaterMaterial(modelsUrl: string, high: boolean) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.06, metalness: 0.1, side: THREE.DoubleSide });
  new THREE.TextureLoader().load(`${modelsUrl}ground/${high ? 512 : 256}/water_n.jpg`, (t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / 6, 1 / 6);
    mat.normalMap = t; mat.normalScale.set(0.5, 0.5); mat.needsUpdate = true;
  });
  edgeFog(mat);
  return { material: mat, tick(dt: number) { if (mat.normalMap) { mat.normalMap.offset.x += dt * 0.004; mat.normalMap.offset.y += dt * 0.0025; } } };
}
