import * as THREE from 'three';
import { FollowCamera } from './camera.ts';
import { Input } from './input/input.ts';
import { createPhysics } from './physics.ts';
import { Player } from './player.ts';
import { lang, t } from './i18n.ts';
import { Measure } from './measure.ts';
import { ROUTE } from './measureroute.ts';
import { MiniMap } from './minimap.ts';
import { UI, type Settings } from './ui.ts';
import { edgeFog, setEdgeField } from './world/edgefog.ts';
import { GIVE, PlayArea } from './world/playarea.ts';
import { World, tileOf } from './world/tiles.ts';
import { NIGHT, type Manifest, createBuildingMaterial, layersOf } from './world/buildings/material.ts';
import { createRoadMaterial, createSurfaceMaterial, createWaterMaterial } from './world/streets/material.ts';
import { Sky } from './sky.ts';
import { type TreeManifest, TreeSystem } from './world/treesys.ts';
import { GardenCardSystem } from './world/gardencards.ts';
import { GrassSystem } from './world/grass.ts';
import { PropSystem } from './world/propsys.ts';
import { setGroundLayers } from './world/groundmat.ts';
import type { TileIndex } from './world/types.ts';

const params = new URLSearchParams(location.search);
const debug = params.has('debug');

const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.25;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#cfe3ee');
scene.fog = new THREE.Fog('#cfe3ee', 250, 2800);
const camera = new THREE.PerspectiveCamera(60, 1, 0.2, 8000);

// Sky, sun, ambient and fog colour by time of day (sky.ts); the time setting picks cycle or a fixed hour.
const sky = new Sky(scene);
const skyDome = sky.dome, sun = sky.sun;
const sunOffset = new THREE.Vector3();
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90, near: 1, far: 500 });
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.05;

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

const base = new URL(`${import.meta.env.BASE_URL}chunks/`, location.href).href; // absolute: workers resolve relative URLs against their own script
const modelsUrl = new URL(`${import.meta.env.BASE_URL}models/`, location.href).href;
const [physics, index, manifest] = await Promise.all([
  createPhysics(), fetch(`${base}index.json`).then((r) => r.json() as Promise<TileIndex>),
  fetch(`${modelsUrl}manifest.json`).then((r) => r.json() as Promise<Manifest>).catch(() => null),
]);
// Building generator: on for everyone (owner approved the pilot, 2026-12-15); ?gen=0 shows the old boxes.
// Texture set and material follow the graphics setting at load (Low: 256 px, Lambert).
const gen = params.get('gen') !== '0';
const startSettings = JSON.parse(localStorage.getItem('settings') ?? '{}') as Partial<Settings>;
const highQuality = startSettings.quality === 'high' || ((startSettings.quality ?? 'auto') === 'auto' && !matchMedia('(pointer: coarse)').matches);
const bmat = createBuildingMaterial(highQuality);
if (manifest) bmat.load(manifest, modelsUrl).catch((e) => console.warn('building textures', e));
// Landmark parts (flags, pergolas, antennas…) per building id from the modeler's manifest section.
const lmManifest = manifest as unknown as { landmarks?: Record<string, { items?: unknown[] } | string>; landmarkParts?: Record<string, unknown> } | null;
const partNames = Object.keys(lmManifest?.landmarkParts ?? {}).sort();
const landmarks = Object.fromEntries(Object.entries(lmManifest?.landmarks ?? {}).filter(([k, v]) => !k.startsWith('_') && typeof v === 'object').map(([k, v]) => [k, (v as { items?: unknown[] }).items ?? []]));
const world = new World(index, base, scene, physics, renderer, { gen, layers: layersOf(manifest), landmarks, partNames, fine: highQuality });
world.buildingMat = bmat.material;
world.fineMat = edgeFog(highQuality ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0 }) : new THREE.MeshLambertMaterial({ vertexColors: true }));
world.roadMat = createRoadMaterial(highQuality);
world.highQuality = highQuality;
setGroundLayers(layersOf(manifest));
world.surfMat = createSurfaceMaterial(highQuality, layersOf(manifest).curb_concrete ?? 0);
const water = createWaterMaterial(modelsUrl, highQuality);
world.waterMat = water.material;
// Trees: species models with impostors (treesys.ts); the old placeholders only without models or with ?gen=0.
const treeSys = new TreeSystem(highQuality, highQuality);
scene.add(treeSys.group);
const propSys = new PropSystem(highQuality);
scene.add(propSys.group);
// Grass near the player (S8): phones get fewer clumps and a shorter radius (owner, 2026-12-15).
const grass = new GrassSystem(highQuality ? 35 : 15, highQuality ? 1 : 0.45);
scene.add(grass.mesh);
const garden = new GardenCardSystem(highQuality, modelsUrl);
scene.add(garden.mesh);
world.oldTrees = !gen;
/** Tree and prop models (3 MB) wait until Play is on, so they don't share the line with the first map tiles. */
let modelsAsked = false;
function loadModels() {
  if (modelsAsked) return;
  modelsAsked = true;
  if (!world.oldTrees) treeSys.load((manifest ?? {}) as unknown as TreeManifest, modelsUrl, renderer).catch((e) => console.warn('trees', e));
  if (manifest) propSys.load({ ...(manifest as object), partNames } as never, modelsUrl).catch((e) => console.warn('props', e));
}
const area = new PlayArea(index.playarea.polygon);
setEdgeField(area.distanceField(12, 480)); // covers the 200 m strip and the ring tiles' outer corners
// Start at the council and shops (decisions.md, "After M1"). Data frame, meters from the map origin.
const [sx, sy] = (params.get('at') ?? '850,195').split(',').map(Number);
const player = new Player(physics, sx, 80, -sy);
player.area = area;
scene.add(player.model);
const input = new Input(canvas, document.querySelector('#touch')!);
const follow = new FollowCamera(camera, physics, player.collider);
follow.yaw = Math.PI / 2; // start looking west along the street by the council
const ui = new UI(input, [...index.attribution, ...(manifest?.credits ?? []).map((c) => c.line + (c.url ? ` (${c.url})` : ''))], `${base}index.json`);

let cameraSetting: Settings['camera'] | null = null;
function applySettings(s: Settings) {
  const low = s.quality === 'low' || (s.quality === 'auto' && matchMedia('(pointer: coarse)').matches);
  renderer.setPixelRatio(low ? 1 : Math.min(devicePixelRatio, 2));
  world.radius = low ? 2 : 3;
  world.detailRadius = 1; // near-player details on every device, phones too (owner, 2026-12-15)
  world.fineDist = low ? 45 : 80; // window ledges and bars; painted by the wall shader further out
  sun.castShadow = !low;
  (scene.fog as THREE.Fog).far = low ? 1800 : 2800;
  input.sensitivity = s.sensitivity;
  input.invertY = s.invertY;
  sky.setting = s.time;
  if (s.camera !== cameraSetting) { cameraSetting = s.camera; follow.setDistance(s.camera); }
  resize();
}
ui.onSettings = applySettings;
world.setLang(lang);
ui.onLang = (l) => { world.setLang(l); minimap.setLang(l); };
applySettings(ui.settings);

let spawned = false;
/** Put the player on the nearest road (or the ground) inside the play area; points outside snap in first. */
async function teleport(x: number, y: number) {
  [x, y] = area.snapInside(x, y);
  spawned = false;
  player.teleport(x, 80, -y);
  const p = await world.nearestRoad(x, y);
  player.teleport(p?.x ?? x, (p?.z ?? 60) + 0.3, -(p?.y ?? y));
  spawned = true;
}
teleport(sx, sy);

const minimapEl = document.querySelector<HTMLElement>('#minimap')!;
const minimap = new MiniMap(minimapEl, world);
ui.mapOpen = () => minimap.big || !!measure?.open;
minimap.setLang(lang);
if (matchMedia('(pointer: coarse)').matches) minimap.hiCap = 40; // ~10 MB of map pictures on phones
minimap.onClose = () => input.lock();
if (debug) {
  // Debug: click the big map to teleport (staying airborne while flying); F or the Fly button toggles fly mode.
  minimap.onPick = (x, y) => (player.fly ? player.teleport(x, player.position.y, -y) : teleport(x, y));
  document.querySelector<HTMLElement>('#minimap .map-hint')!.hidden = false;
  document.querySelector<HTMLElement>('#btn-fly')!.hidden = false;
}

const edgeHint = document.querySelector<HTMLElement>('#edge-hint')!;
const debugEl = document.querySelector<HTMLElement>('#debug')!;
let frames = 0, fpsTime = 0, fps = 0;
if (debug) {
  debugEl.hidden = false;
  Object.assign(window, { game: { teleport, world, area, sky, scene, camera, treeSys, propSys, grass, physics, player, renderer, follow, ui, input, minimap, get pos() { const p = player.position; return { x: p.x, y: -p.z, z: p.y }; } } });
}

// Measure button (?debug): a fixed 30 s run with the frame rate and the graphics chip at the end (measure.ts).
const measure = debug ? new Measure({
  renderer, position: () => ({ x: player.position.x, y: -player.position.z }), setYaw: (y) => { follow.yaw = y; }, quality: () => t(`quality_${ui.settings.quality}`),
  toStart: () => { player.fly = false; if (minimap.big) minimap.toggle(false); if (ui.state !== 'playing') ui.resume(); return teleport(...ROUTE[0]); },
  playing: () => ui.state === 'playing',
  settled: () => spawned && world.settled && treeSys.ready && propSys.ready,
  hold: (on) => { sky.setting = on ? 'afternoon' : ui.settings.time; follow.setDistance(on ? 'far' : ui.settings.camera); },
}) : null;

let last = performance.now();
renderer.setAnimationLoop((now) => {
  const ms = now - last, dt = Math.min(0.05, ms / 1000);
  last = now;
  const a = input.read(dt);
  measure?.drive(ms, a);
  if (measure?.open && a.menu) { measure.close(); a.menu = false; }
  if (minimap.big && a.menu) { minimap.toggle(false); a.menu = false; } // Esc closes the big map first
  ui.update(dt, a);
  const playing = ui.state === 'playing';
  if (playing && a.map) minimap.toggle();
  if (playing && debug && a.fly) { player.fly = !player.fly; if (!player.fly) teleport(player.position.x, -player.position.z); }
  const p = player.position;
  world.update(p.x, -p.z, camera.position);
  const frozen = !spawned || !world.hasCollider(p.x, -p.z);
  if (!frozen) { ui.ready(); loadModels(); }
  if (playing || !player.fly) player.update(dt, a, follow.yaw, frozen || !playing, follow.pitch);
  physics.world.timestep = dt;
  physics.world.step();
  player.sync();
  if (spawned && !frozen && !player.fly && player.position.y < 0) teleport(p.x, -p.z); // fell through the world: back onto a road
  // Safety net: on foot somewhere with no tile (a hole in the grid) or well past the soft edge: back inside.
  else if (spawned && !player.fly && (!world.hasTile(p.x, -p.z) || player.edgeDist > GIVE + 10)) teleport(p.x, -p.z);
  edgeHint.hidden = !(playing && !player.fly && player.edgeDist > 1);
  if (!playing) { a.lookX = 0.03 * dt; a.lookY = a.zoom = 0; a.zoomStep = false; } // slow orbit behind the menus
  follow.update(dt, a, player.model.position);
  treeSys.update(camera, world.treeArrays(), world.version);
  grass.update(dt, camera.position, world.grassArrays());
  garden.update(camera, world.gardenCards(), world.version);
  propSys.update(camera, world.propArrays(), world.poleLists(), world.version);
  player.model.visible = !follow.firstPerson; // first person: no body in the way
  skyDome.position.copy(camera.position);
  sun.target.position.copy(player.model.position);
  sky.update(dt);
  water.tick(dt);
  NIGHT.value = sky.night;
  sun.position.copy(player.model.position).addScaledVector(sky.lightDir(sunOffset), 220);
  renderer.render(scene, camera);
  measure?.sample(ms);
  const q = player.position;
  minimapEl.hidden = !playing;
  if (playing) minimap.update(dt, q.x, -q.z, player.model.rotation.y, minimap.big ? 15 : input.device === 'touch' ? 10 : 30);

  frames++;
  if (debug && now - fpsTime > 500) {
    fps = (frames * 1000) / (now - fpsTime); frames = 0; fpsTime = now;
    const info = renderer.info, q = player.position, [ix, iy] = tileOf(q.x, -q.z);
    const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
    debugEl.textContent = [
      `fps ${fps.toFixed(0)}  calls ${info.render.calls}  tris ${(info.render.triangles / 1000).toFixed(0)}k`,
      `tiles ${world.loaded.size} (+${world.inflight.size})  colliders ${[...world.loaded.values()].filter((t) => t.collider).length}`,
      `geo ${info.memory.geometries}  tex ${info.memory.textures}${mem ? `  heap ${(mem.usedJSHeapSize / 1e6).toFixed(0)}MB` : ''}`,
      `pos ${q.x.toFixed(0)}, ${(-q.z).toFixed(0)}  elev ${q.y.toFixed(1)}  tile ${ix},${iy}`,
      `buildings ${gen ? 'gen' : 'old'}  worker ms tile ${world.workerMs.tile.toFixed(0)} detail ${world.workerMs.detail.toFixed(0)} grass ${world.workerMs.grass.toFixed(0)}`,
      `protected ids ${world.protectedIds.size}  skyline ${world.farMs ? `${world.farMs.toFixed(0)} ms` : '…'}`,
    ].join('\n');
  }
});
