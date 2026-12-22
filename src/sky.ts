// Sky, sun, ambient light and fog colour by time of day (owner decision O2: a day-night cycle with a setting).
// The sky is a cheap gradient dome with a sun glow (no extra pass); the fog takes the horizon colour so distance
// fog and the edge fog wall always match the sky. `night` (0..1) drives lit windows and, later, street lights.
import * as THREE from 'three';

export type TimeSetting = 'cycle' | 'morning' | 'afternoon' | 'evening' | 'night';
export const TIME_SETTINGS: TimeSetting[] = ['cycle', 'morning', 'afternoon', 'evening', 'night'];
const FIXED: Record<Exclude<TimeSetting, 'cycle'>, number> = { morning: 8.5, afternoon: 15.5, evening: 17.9, night: 22.5 };
/** Real minutes per game day in the cycle. */
export const DAY_MINUTES = 24;
const LAT = (32.27 * Math.PI) / 180, DECL = (8 * Math.PI) / 180; // Even Yehuda; declination of a mild spring day

/** Sun direction (Three.js frame: x east, y up, z south) for a local solar hour. */
export function sunDirection(hour: number, out = new THREE.Vector3()) {
  const H = ((hour - 12) / 12) * Math.PI;
  const el = Math.asin(Math.sin(LAT) * Math.sin(DECL) + Math.cos(LAT) * Math.cos(DECL) * Math.cos(H));
  const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(LAT) - Math.tan(DECL) * Math.cos(LAT)); // from south, west positive
  return out.set(-Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
}

// Colour keys by sun elevation (sin of elevation): night, twilight, low sun, day.
const KEYS: [number, string, string, string, number, string, string, number][] = [
  // sinEl, zenith, horizon, sun colour, sun intensity, hemi sky, hemi ground, hemi intensity
  [-0.25, '#070b18', '#16203a', '#8fa6d6', 0.25, '#4a5a82', '#22242a', 1.0],
  [-0.05, '#1b2545', '#5a5070', '#ff9a6a', 0.3, '#6a6e92', '#3a3430', 1.0],
  [0.08, '#4d73a6', '#f0b183', '#ffb27a', 1.6, '#c2b6b6', '#6a5c48', 1.0],
  [0.3, '#4f8fd0', '#c8dceb', '#ffeedd', 2.4, '#d6e9ff', '#a89a72', 1.45],
  [1.0, '#3f84cf', '#c4dcee', '#fff6ea', 2.7, '#d6e9ff', '#a89a72', 1.6],
];
const c1 = new THREE.Color(), c2 = new THREE.Color();
function lerpKey(s: number) {
  let i = 0;
  while (i < KEYS.length - 2 && s > KEYS[i + 1][0]) i++;
  const a = KEYS[i], b = KEYS[i + 1], t = THREE.MathUtils.clamp((s - a[0]) / (b[0] - a[0]), 0, 1);
  const col = (k: 1 | 2 | 3 | 5 | 6) => new THREE.Color(a[k] as string).lerp(c2.set(b[k] as string), t);
  return { zenith: col(1), horizon: col(2), sun: col(3), sunI: a[4] + (b[4] - a[4]) * t, hemiSky: col(5), hemiGround: col(6), hemiI: a[7] + (b[7] - a[7]) * t };
}

export class Sky {
  hour = 15.5;
  setting: TimeSetting = 'cycle';
  /** 0 by day, 1 at night (twilight in between). */
  night = 0;
  readonly dome: THREE.Mesh;
  readonly hemi = new THREE.HemisphereLight();
  readonly sun = new THREE.DirectionalLight();
  readonly sunDir = new THREE.Vector3();
  private uniforms = { uZenith: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Color() } };

  private scene: THREE.Scene;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 uZenith, uHorizon, uSunDir, uSunCol; varying vec3 vDir;
void main() {
  float h = max(vDir.y, 0.0);
  vec3 c = mix(uHorizon, uZenith, pow(h, 0.55));
  float s = max(dot(normalize(vDir), uSunDir), 0.0);
  c += uSunCol * (pow(s, 600.0) * 4.0 + pow(s, 12.0) * 0.25) * smoothstep(-0.05, 0.02, uSunDir.y);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(5000, 32, 16), mat);
    this.dome.renderOrder = 10; // last: only the pixels no building or tree covers are shaded
    this.dome.frustumCulled = false;
    scene.add(this.dome, this.hemi, this.sun, this.sun.target);
  }

  /** Advance the clock (cycle) or hold the fixed hour; update lights, sky and fog. */
  update(dt: number) {
    if (this.setting === 'cycle') this.hour = (this.hour + (dt * 24) / (DAY_MINUTES * 60)) % 24;
    else this.hour = FIXED[this.setting];
    sunDirection(this.hour, this.sunDir);
    const k = lerpKey(this.sunDir.y);
    this.night = THREE.MathUtils.clamp((0.05 - this.sunDir.y) / 0.2, 0, 1);
    const u = this.uniforms;
    u.uZenith.value.copy(k.zenith); u.uHorizon.value.copy(k.horizon); u.uSunDir.value.copy(this.sunDir); u.uSunCol.value.copy(k.sun);
    this.hemi.color.copy(k.hemiSky); this.hemi.groundColor.copy(k.hemiGround); this.hemi.intensity = k.hemiI;
    // Below the horizon the "sun" light becomes a faint moon from the opposite side.
    const moon = this.sunDir.y < -0.02;
    this.sun.color.copy(moon ? c1.set('#8fa6d6') : k.sun);
    this.sun.intensity = moon ? 0.45 : k.sunI * THREE.MathUtils.clamp(this.sunDir.y * 6 + 0.2, 0, 1);
    const fog = this.scene.fog as THREE.Fog;
    fog.color.copy(k.horizon);
    (this.scene.background as THREE.Color).copy(k.horizon);
  }

  /** Light direction for the shadow camera (sun by day, moon by night). */
  lightDir(out: THREE.Vector3) {
    out.copy(this.sunDir);
    if (out.y < -0.02) out.set(-out.x, -out.y, -out.z);
    if (out.y < 0.15) out.y = 0.15; // keep shadows from stretching to infinity at sunrise/sunset
    return out.normalize();
  }
}
