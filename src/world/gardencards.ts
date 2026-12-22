// Garden fences, gates and loose hedge twigs near the player: flat cards (buildings/gardens.ts) drawn as one instanced
// mesh. The shader paints what each card is (slats, bars, reed, cloth on mesh, gate, twig) with real gaps to see through.
import * as THREE from 'three';
import { CARD, CARD_STRIDE } from './buildings/gardens.ts';
import { edgeFog } from './edgefog.ts';
import { ViewCone } from './viewcone.ts';

/** One tile's cards: fence panels and gates, and twigs (drawn close to the camera only). */
export interface GardenCards { cards: Float32Array; twigs: Float32Array }

const FRAG = `
{
  int kind = int(vCard.x + 0.5); float L = vCard.y, H = vCard.z, seed = vCard.w;
  vec2 q = vec2(vCardUv.x * L, vCardUv.y * H), px = fwidth(q) + 1e-4; // metres along and up the panel
  float cov = 1.0; vec3 col = diffuseColor.rgb;
  if (kind >= ${CARD.leaf}) {
    vec4 t = texture2D(uTwigs, vec2((vCardUv.x + (kind == ${CARD.flower} ? 1.0 : 0.0)) * 0.5, vCardUv.y));
    cov = clamp((t.a - 0.35) * 2.5 + 0.35, 0.0, 1.0); col *= mix(vec3(dot(t.rgb, vec3(0.33))), t.rgb, 0.3) * 1.5 * (0.65 + 0.4 * vCardUv.y);
  } else {
    float end = min(q.x, L - q.x), post = cardBox(mod(q.x + 1.0, 2.0) - 1.0, 0.03, px.x), rim = max(1.0 - smoothstep(0.05, 0.05 + px.x, end), 0.0);
    if (kind == ${CARD.slats}) { // upright boards with narrow gaps, two rails behind them
      float p = 0.1, k = floor(q.x / p), x = (fract(q.x / p) - 0.5) * p, body = cardTrain(q.x - 0.5 * p, p, 0.086, px.x);
      float rail = max(cardBox(q.y - 0.18, 0.03, px.y), cardBox(q.y - H + 0.2, 0.03, px.y));
      float near = clamp(1.4 - px.x * 14.0, 0.0, 1.0);
      col *= (0.93 + 0.1 * cardHash(k + seed * 91.0) * near) * mix(1.0, 1.0 - 0.28 * smoothstep(0.55, 1.0, abs(x) / 0.043), near);
      cov = max(body, rail); col *= mix(0.55, 1.0, max(body, 1.0 - rail));
    } else if (kind == ${CARD.hslats} || kind == ${CARD.gate}) {
      bool gate = kind == ${CARD.gate}; bool flatGate = gate && seed > 0.5;
      float p = gate ? 0.115 : 0.13, y = (fract(q.y / p) - 0.5) * p, body = cardTrain(q.y - 0.5 * p, p, p - 0.018, px.y), near = clamp(1.4 - px.y * 12.0, 0.0, 1.0);
      if (flatGate) { p = 0.16; body = 1.0; y = 0.0; col *= 1.0 - 0.3 * cardTrain(q.x, p, 0.012, px.x); }
      else col *= mix(1.0, 1.0 + 0.16 * y / p - 0.2 * smoothstep(0.7, 1.0, abs(y) * 2.0 / (p - 0.018)), near);
      cov = body;
      float fr = gate ? max(max(1.0 - smoothstep(0.06, 0.06 + px.x, end), 1.0 - smoothstep(0.06, 0.06 + px.y, min(q.y, H - q.y))), L > 2.0 ? cardBox(q.x - L * 0.5, 0.05, px.x) : 0.0) : max(post, rim);
      col *= mix(1.0, 0.86, fr); cov = max(cov, fr);
      if (gate) { float gap = L > 2.0 ? cardBox(q.x - L * 0.5, 0.006, px.x) : 0.0; col *= 1.0 - 0.8 * gap;
        vec2 hd = vec2(q.x - (L > 2.0 ? L * 0.5 - 0.12 : L - 0.12), q.y - H * 0.55); float handle = cardBox(hd.x, 0.018, px.x) * cardBox(hd.y, 0.07, px.y); col = mix(col, vec3(0.05), handle); }
    } else if (kind == ${CARD.bars}) {
      float bars = cardTrain(q.x, 0.11, 0.018, px.x), rail = max(cardBox(q.y - 0.12, 0.02, px.y), cardBox(q.y - H + 0.12, 0.02, px.y));
      cov = max(max(bars, rail), max(post, rim)); col *= 0.9 + 0.2 * rail;
    } else if (kind == ${CARD.reed}) { // reed screen: thin uneven stalks, wire ties
      float k = floor(q.x / 0.014), n = cardHash(k + seed * 53.0), near = clamp(1.3 - px.x * 60.0, 0.0, 1.0), wide = cardHash(floor(q.x / 0.17) + seed * 7.0);
      col *= mix(0.95, 0.62 + 0.6 * n, near) * (0.86 + 0.24 * wide) * (0.92 + 0.12 * sin(q.y * 9.0 + n * 6.0) * near);
      float tie = cardTrain(q.y - 0.2, 0.42, 0.012, px.y); col *= 1.0 - 0.35 * tie;
      cov = q.y > H - 0.07 * cardHash(floor(q.x / 0.03)) ? 0.0 : 1.0;
    } else if (kind == ${CARD.cloth}) { // green shade cloth tied to a wire fence with round posts
      float fold = sin(q.x * 3.1 + seed * 20.0 + sin(q.y * 2.3) * 0.7) * 0.5 + sin(q.x * 7.7 + q.y * 1.9) * 0.25;
      col *= 0.95 + 0.14 * fold + 0.05 * sin(q.y * 21.0) * clamp(1.0 - px.y * 20.0, 0.0, 1.0);
      cov = q.y > H - 0.05 - 0.05 * abs(sin(q.x * 1.57)) ? 0.0 : 1.0;
      float wire = cardBox(q.y - H + 0.02, 0.008, px.y), po = max(post, rim); cov = max(cov, max(wire, po)); col = mix(col, vec3(0.34, 0.36, 0.37), max(wire, po));
    }
    col *= 0.8 + 0.2 * smoothstep(0.0, 0.5, q.y);
  }
  if (cov < 0.04) discard;
  diffuseColor = vec4(col, cov);
}`;

export class GardenCardSystem {
  readonly mesh: THREE.InstancedMesh;
  private view = new ViewCone();
  private twigDist: number;
  private uTwigs = { value: null as THREE.Texture | null };
  private kinds: THREE.InstancedBufferAttribute;
  constructor(high: boolean, modelsUrl: string) {
    this.twigDist = high ? 38 : 16;
    const cap = high ? 9000 : 3000;
    // Alpha to coverage: thin slats and leaves are smoothed by the canvas's own antialiasing, no sorting.
    const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, alphaToCoverage: true,
      // Coverage lives in alpha, but the canvas must stay opaque: else the page's background shines through every edge.
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTwigs = this.uTwigs;
      sh.vertexShader = 'attribute vec2 aCard;\nvarying vec4 vCard;\nvarying vec2 vCardUv;\n' + sh.vertexShader
        .replace('#include <begin_vertex>', `#include <begin_vertex>
vCardUv = vec2(position.x * 0.5 + 0.5, position.y);
vCard = vec4(aCard.x, 2.0 * length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), aCard.y);`)
        .replace('#include <defaultnormal_vertex>', `vec3 cardN = normalize(cross(instanceMatrix[0].xyz, instanceMatrix[1].xyz));
if (aCard.x > 5.5) cardN = normalize(cardN * (dot(cardN, instanceMatrix[1].xyz * vec3(1.0, 0.0, 1.0)) < 0.0 ? -0.5 : 0.5) + vec3(0.0, 0.9, 0.0));
vec3 transformedNormal = normalMatrix * cardN;`);
      sh.fragmentShader = `uniform sampler2D uTwigs;\nvarying vec4 vCard;\nvarying vec2 vCardUv;
float cardHash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
/** 1 within half width w of 0, smoothed over a pixel. */
float cardBox(float x, float w, float px) { return clamp((w - abs(x)) / px + 0.5, 0.0, 1.0); }
/** Share of a pixel covered by stripes of width w every p (exact, so it fades to an even tone far away). */
float cardStep(float x, float p, float w) { float k = floor(x / p); return k * w + min(x - k * p, w); }
float cardTrain(float x, float p, float w, float px) { float a = x + 0.5 * w; return clamp((cardStep(a + 0.5 * px, p, w) - cardStep(a - 0.5 * px, p, w)) / px, 0.0, 1.0); }
` + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>' + FRAG)
        // Twigs keep their one normal on both sides: leaves let light through.
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nif (vCard.x > 5.5) normal = normalize(vNormal);');
    };
    edgeFog(mat);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.kinds = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2); g.setAttribute('aCard', this.kinds);
    this.mesh = new THREE.InstancedMesh(g, mat, cap);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    this.mesh.count = 0; this.mesh.visible = false; this.mesh.frustumCulled = false; this.mesh.receiveShadow = true;
    new THREE.TextureLoader().load(`${modelsUrl}garden/twigs.webp`, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; this.uTwigs.value = t; });
  }

  update(camera: THREE.PerspectiveCamera, tiles: Iterable<GardenCards>, version: number) {
    if (!this.view.changed(camera, version, 2)) return;
    const cap = this.mesh.instanceMatrix.count, m = this.mesh.instanceMatrix.array, c = this.mesh.instanceColor!.array, k = this.kinds.array, cam = camera.position, r2 = this.twigDist ** 2;
    let n = 0;
    const add = (a: Float32Array, i: number) => {
      const ux = a[i + 3], uy = a[i + 4], uz = a[i + 5], vx = a[i + 6], vy = a[i + 7], vz = a[i + 8], o = n * 16;
      m[o] = ux; m[o + 1] = uy; m[o + 2] = uz; m[o + 3] = 0; m[o + 4] = vx; m[o + 5] = vy; m[o + 6] = vz; m[o + 7] = 0;
      m[o + 8] = 0; m[o + 9] = 0; m[o + 10] = 1; m[o + 11] = 0; m[o + 12] = a[i]; m[o + 13] = a[i + 1]; m[o + 14] = a[i + 2]; m[o + 15] = 1;
      c[n * 3] = a[i + 9]; c[n * 3 + 1] = a[i + 10]; c[n * 3 + 2] = a[i + 11]; k[n * 2] = a[i + 12]; k[n * 2 + 1] = a[i + 13]; n++;
    };
    const list = [...tiles];
    for (const t of list) for (let i = 0; i < t.cards.length && n < cap; i += CARD_STRIDE) if (this.view.sees(t.cards[i], t.cards[i + 1] + 1, t.cards[i + 2], Math.hypot(t.cards[i + 3], t.cards[i + 5]) + 4)) add(t.cards, i);
    for (const t of list) for (let i = 0; i < t.twigs.length && n < cap; i += CARD_STRIDE) {
      const d2 = (t.twigs[i] - cam.x) ** 2 + (t.twigs[i + 2] - cam.z) ** 2;
      // Fewer towards the edge of their range, so they thin out instead of ending in a line.
      if (d2 < r2 * (0.25 + 0.75 * t.twigs[i + 13]) && this.view.sees(t.twigs[i], t.twigs[i + 1], t.twigs[i + 2], 2.5)) add(t.twigs, i);
    }
    this.mesh.count = n; this.mesh.visible = n > 0;
    for (const [a, s] of [[this.mesh.instanceMatrix, 16], [this.mesh.instanceColor!, 3], [this.kinds, 2]] as const) { a.clearUpdateRanges(); a.addUpdateRange(0, n * s); a.needsUpdate = true; }
  }
}
