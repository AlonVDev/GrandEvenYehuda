// Fog wall at the play-area edge (owner decision C, 2026-12-14): world materials blend into the fog colour by how
// far a point lies outside the play area, read from a small distance texture. Nothing changes inside the edge, so
// the town is not hazed; past the 200 m decor strip everything is fully fogged and meets the sky dome's horizon
// colour, which hides the stepped border of the tile grid without an extra ground plane.
import * as THREE from 'three';

/** Fog starts at the edge and is full this many meters out (inside the 200 m strip, before the tile border). */
const RANGE: [number, number] = [0, 185];

const uniforms = {
  uEdge: { value: null as THREE.Texture | null },
  uEdgeBox: { value: new THREE.Vector4(0, 0, 1, 1) }, // x0, y0, 1 / width, 1 / height (meters)
  uEdgeRange: { value: new THREE.Vector2(...RANGE) },
};

/** Distance field from PlayArea.distanceField (meters outside the edge, 0 inside, capped at 255). */
export function setEdgeField(f: { data: Uint8Array; w: number; h: number; x0: number; y0: number; mpp: number }) {
  const t = new THREE.DataTexture(f.data, f.w, f.h, THREE.RedFormat, THREE.UnsignedByteType);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  uniforms.uEdge.value = t;
  uniforms.uEdgeBox.value.set(f.x0, f.y0, 1 / (f.w * f.mpp), 1 / (f.h * f.mpp));
}

/** Add the edge fog to a fogged material (keeps any onBeforeCompile it already has). */
export function edgeFog<M extends THREE.Material>(mat: M): M {
  if (mat.userData.edgeFog) return mat; // shared materials (glTF parts) must be patched once
  mat.userData.edgeFog = true;
  const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey();
  mat.onBeforeCompile = (sh, r) => {
    prev.call(mat, sh, r);
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = 'varying vec3 vEdgeW;\n' + sh.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>
#ifdef USE_INSTANCING
  vEdgeW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
#else
  vEdgeW = (modelMatrix * vec4(transformed, 1.0)).xyz;
#endif`);
    sh.fragmentShader = 'uniform sampler2D uEdge;\nuniform vec4 uEdgeBox;\nuniform vec2 uEdgeRange;\nvarying vec3 vEdgeW;\n' +
      sh.fragmentShader.replace('#include <fog_fragment>', `#include <fog_fragment>
#ifdef USE_FOG
  // Data frame y is -z in Three.js; texture row 0 is the south edge.
  float edgeD = texture2D(uEdge, (vec2(vEdgeW.x, -vEdgeW.z) - uEdgeBox.xy) * uEdgeBox.zw).r * 255.0;
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, smoothstep(uEdgeRange.x, uEdgeRange.y, edgeD));
#endif`);
  };
  mat.customProgramCacheKey = () => `edgefog|${prevKey}`;
  return mat;
}
