// Third-person orbit camera with collision against the world, and a zoom-out key (Z) for an aerial view.
import * as THREE from 'three';
import type { Physics } from './physics.ts';
import type { Actions } from './input/input.ts';
import { EYE_H } from './player.ts';
import type { Collider } from '@dimforge/rapier3d';

const ZOOMS = [5, 16, 70];

export class FollowCamera {
  yaw = 0;
  pitch = 0.3;
  private dist = ZOOMS[0];
  private shown = ZOOMS[0];
  private zoomIndex = 0;

  constructor(readonly camera: THREE.PerspectiveCamera, private physics: Physics, private ignore: Collider) {}

  update(dt: number, a: Actions, target: THREE.Vector3) {
    this.yaw -= a.lookX; // radians
    this.pitch = Math.min(1.45, Math.max(-0.35, this.pitch + a.lookY));
    if (a.zoomStep) {
      this.zoomIndex = (this.zoomIndex + 1) % ZOOMS.length;
      this.dist = ZOOMS[this.zoomIndex];
      if (this.zoomIndex === 2) this.pitch = Math.max(this.pitch, 0.9);
    }
    this.dist = Math.min(150, Math.max(2.5, this.dist * (1 + a.zoom * 0.12)));
    const head = target.clone().add(new THREE.Vector3(0, EYE_H, 0));
    const dir = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
    const { RAPIER, world } = this.physics;
    const hit = world.castRay(new RAPIER.Ray(head, dir), this.dist, true, undefined, undefined, this.ignore);
    const want = hit ? Math.max(0.6, hit.timeOfImpact - 0.3) : this.dist;
    // Pull in at once when blocked, ease back out.
    this.shown = want < this.shown ? want : this.shown + (want - this.shown) * Math.min(1, dt * 4);
    this.camera.position.copy(head).addScaledVector(dir, this.shown);
    this.camera.lookAt(head);
  }
}
