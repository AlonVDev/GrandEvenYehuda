// Third-person orbit camera with collision against the world; Z cycles the base view (Near or Far setting),
// mid, aerial and first person.
import * as THREE from 'three';
import type { Physics } from './physics.ts';
import type { Actions } from './input/input.ts';
import { EYE_H } from './player.ts';
import type { Collider } from '@dimforge/rapier3d';

export type CameraDistance = 'near' | 'far';
/** Base view per setting (owner, 2026-12-14): Near is the old 5 m view; Far sits further back and a little lower. */
export const BASE_VIEW: Record<CameraDistance, { dist: number; target: number; pitch: number }> = {
  near: { dist: 5, target: EYE_H, pitch: 0.3 },
  far: { dist: 8.5, target: EYE_H - 0.3, pitch: 0.2 },
};
const MID = 16, AERIAL = 70;
const NEAR_CLIP = 0.2, FP_NEAR_CLIP = 0.08;
type View = 'base' | 'mid' | 'aerial' | 'first';
const CYCLE: View[] = ['base', 'mid', 'aerial', 'first'];

export class FollowCamera {
  yaw = 0;
  pitch = 0.3;
  private dist = BASE_VIEW.far.dist;
  private shown = BASE_VIEW.far.dist;
  private view: View = 'base';
  private base = BASE_VIEW.far;

  constructor(readonly camera: THREE.PerspectiveCamera, private physics: Physics, private ignore: Collider) {}

  get firstPerson() { return this.view === 'first'; }

  /** Near / Far setting. Resets to the base view at that distance. */
  setDistance(d: CameraDistance) {
    this.base = BASE_VIEW[d];
    this.setView('base');
    this.pitch = this.base.pitch;
    this.shown = this.dist;
  }

  private setView(v: View) {
    this.view = v;
    this.dist = v === 'mid' ? MID : v === 'aerial' ? AERIAL : this.base.dist;
    if (v === 'aerial') this.pitch = Math.max(this.pitch, 0.9);
    if (v === 'first') this.pitch = 0;
    if (v === 'base') this.pitch = Math.min(this.pitch, 0.6);
    this.camera.near = v === 'first' ? FP_NEAR_CLIP : NEAR_CLIP;
    this.camera.updateProjectionMatrix();
  }

  update(dt: number, a: Actions, target: THREE.Vector3) {
    this.yaw -= a.lookX; // radians
    const first = this.view === 'first';
    this.pitch = Math.min(first ? 1.3 : 1.45, Math.max(first ? -1.2 : -0.35, this.pitch + a.lookY));
    if (a.zoomStep) this.setView(CYCLE[(CYCLE.indexOf(this.view) + 1) % CYCLE.length]);
    // Looking along -dir; pitch > 0 looks down, as in the orbit views.
    const dir = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
    if (this.view === 'first') {
      // The capsule (0.35 m radius) keeps the eye off walls, so the short near clip never cuts into them.
      this.camera.position.copy(target).add(new THREE.Vector3(0, EYE_H, 0));
      this.camera.lookAt(this.camera.position.clone().sub(dir));
      this.shown = this.base.dist;
      return;
    }
    this.dist = Math.min(150, Math.max(2.5, this.dist * (1 + a.zoom * 0.12)));
    const head = target.clone().add(new THREE.Vector3(0, this.view === 'base' ? this.base.target : EYE_H, 0));
    const { RAPIER, world } = this.physics;
    const hit = world.castRay(new RAPIER.Ray(head, dir), this.dist, true, undefined, undefined, this.ignore);
    const want = hit ? Math.max(0.6, hit.timeOfImpact - 0.3) : this.dist;
    // Pull in at once when blocked, ease back out.
    this.shown = want < this.shown ? want : this.shown + (want - this.shown) * Math.min(1, dt * 4);
    this.camera.position.copy(head).addScaledVector(dir, this.shown);
    this.camera.lookAt(head);
  }
}
