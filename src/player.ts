// On-foot character: Rapier kinematic controller plus a low-poly figure built from primitives.
import * as THREE from 'three';
import type { Physics } from './physics.ts';
import type { Actions } from './input/input.ts';
import type { PlayArea } from './world/playarea.ts';

/** Player height: an average 1.76 m (owner, 2026-12-14). Eye height for the camera target. */
export const PLAYER_H = 1.76, EYE_H = 1.64;
const RADIUS = 0.35, HALF = PLAYER_H / 2 - RADIUS; // capsule: PLAYER_H tall
const FIGURE_H = 1.92; // the primitive figure below as modelled (feet at 0, head top at 1.92)
const WALK = 4, RUN = 8.5, JUMP = 6.5, GRAVITY = 22;

function figure() {
  const g = new THREE.Group();
  const m = (c: string) => new THREE.MeshLambertMaterial({ color: c, flatShading: true });
  const skin = m('#d9a77c'), shirt = m('#d8452f'), jeans = m('#34507a'), shoe = m('#2b2b2b');
  const part = (geo: THREE.BufferGeometry, mat: THREE.Material, y: number, parent: THREE.Object3D = g) => {
    const mesh = new THREE.Mesh(geo, mat); mesh.position.y = y; mesh.castShadow = true; parent.add(mesh); return mesh;
  };
  part(new THREE.BoxGeometry(0.5, 0.6, 0.28), shirt, 1.2);
  part(new THREE.IcosahedronGeometry(0.2, 1), skin, 1.72); // no face on purpose
  const limb = (x: number, y: number, len: number, w: number, mat: THREE.Material, foot?: THREE.Material) => {
    const pivot = new THREE.Group(); pivot.position.set(x, y, 0); g.add(pivot);
    part(new THREE.BoxGeometry(w, len, w), mat, -len / 2, pivot);
    if (foot) part(new THREE.BoxGeometry(w + 0.02, 0.08, w + 0.12), foot, -len, pivot).position.z = 0.05;
    return pivot;
  };
  const legs = [limb(-0.13, 0.9, 0.86, 0.17, jeans, shoe), limb(0.13, 0.9, 0.86, 0.17, jeans, shoe)];
  const arms = [limb(-0.33, 1.46, 0.62, 0.13, shirt), limb(0.33, 1.46, 0.62, 0.13, shirt)];
  for (const a of arms) part(new THREE.BoxGeometry(0.12, 0.14, 0.12), skin, -0.36, a.children[0]); // hands
  g.scale.setScalar(PLAYER_H / FIGURE_H); // feet stay at 0
  return { g, legs, arms };
}

export class Player {
  readonly model: THREE.Group;
  private parts: ReturnType<typeof figure>;
  private body;
  readonly collider;
  private controller;
  private vy = 0;
  private phase = 0;
  grounded = false;
  /** Soft play-area edge on foot (none in fly mode). */
  area: PlayArea | null = null;
  /** Meters past the play-area edge (negative inside), for the "turn back" hint. */
  edgeDist = -Infinity;

  constructor(private physics: Physics, x: number, y: number, z: number) {
    const { RAPIER, world } = physics;
    this.parts = figure();
    this.model = this.parts.g;
    this.body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y + HALF + RADIUS, z));
    this.collider = world.createCollider(RAPIER.ColliderDesc.capsule(HALF, RADIUS), this.body);
    this.controller = world.createCharacterController(0.03);
    this.controller.setMaxSlopeClimbAngle((50 * Math.PI) / 180);
    this.controller.enableAutostep(0.45, 0.2, true);
    this.controller.enableSnapToGround(0.4);
  }

  /** Feet position in Three.js frame. */
  get position() { const t = this.body.translation(); return new THREE.Vector3(t.x, t.y - HALF - RADIUS, t.z); }

  teleport(x: number, y: number, z: number) { this.body.setTranslation({ x, y: y + HALF + RADIUS, z }, true); this.vy = 0; this.edgeDist = -Infinity; }

  /** yaw: camera heading. frozen: no collider under us yet, so don't fall. */
  /** Debug fly mode: no collisions or gravity, move where the camera looks. */
  fly = false;

  update(dt: number, a: Actions, yaw: number, frozen: boolean, pitch = 0) {
    if (this.fly) return this.flyStep(dt, a, yaw, pitch);
    if (frozen) return;
    const len = Math.hypot(a.moveX, a.moveY);
    const speed = a.run ? RUN : WALK;
    let dx = 0, dz = 0;
    if (len > 0) {
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw); // camera forward on the ground
      dx = (fx * a.moveY - fz * a.moveX) * speed; // input is already clamped to length 1; analog sticks walk slower
      dz = (fz * a.moveY + fx * a.moveX) * speed;
      const target = Math.atan2(dx, dz);
      let d = target - this.model.rotation.y;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.model.rotation.y += d * Math.min(1, dt * 12);
    }
    if (this.grounded && a.jump) this.vy = JUMP;
    this.vy -= GRAVITY * dt;
    let mx = dx * dt, mz = dz * dt;
    const t = this.body.translation();
    if (this.area) {
      [mx, mz] = this.area.soft(t.x, -t.z, mx, -mz, dt);
      mz = -mz;
      this.edgeDist = this.area.signed(t.x, -t.z).d;
    }
    this.controller.computeColliderMovement(this.collider, { x: mx, y: this.vy * dt, z: mz });
    const m = this.controller.computedMovement();
    this.body.setNextKinematicTranslation({ x: t.x + m.x, y: t.y + m.y, z: t.z + m.z });
    this.grounded = this.controller.computedGrounded();
    if (this.grounded && this.vy < 0) this.vy = -1;
    // Procedural walk cycle.
    const moving = len > 0.1 && this.grounded;
    this.phase += moving ? dt * (a.run ? 13 : 8) : 0;
    const swing = moving ? Math.sin(this.phase) * (a.run ? 0.9 : 0.55) : 0;
    const ease = (o: THREE.Object3D, v: number) => (o.rotation.x += (v - o.rotation.x) * Math.min(1, dt * 15));
    ease(this.parts.legs[0], swing); ease(this.parts.legs[1], -swing);
    ease(this.parts.arms[0], -swing * 0.8); ease(this.parts.arms[1], swing * 0.8);
  }

  private flyStep(dt: number, a: Actions, yaw: number, pitch: number) {
    const speed = a.run ? 600 : 60; // m/s; Shift (or a full stick push) for 10x
    // Camera looks along -(sin yaw cos p, sin p, cos yaw cos p); right is (cos yaw, 0, -sin yaw).
    const f = [-Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
    const up = (a.ascend ? 1 : 0) - (a.descend ? 1 : 0);
    const t = this.body.translation();
    this.body.setNextKinematicTranslation({
      x: t.x + (f[0] * a.moveY + Math.cos(yaw) * a.moveX) * speed * dt,
      y: t.y + (f[1] * a.moveY + up) * speed * dt,
      z: t.z + (f[2] * a.moveY - Math.sin(yaw) * a.moveX) * speed * dt,
    });
    this.model.rotation.y = yaw + Math.PI;
    this.vy = 0;
  }

  /** Copy the physics position to the model (call after world.step). */
  sync() { this.model.position.copy(this.position); }
}
