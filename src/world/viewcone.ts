// Which instances (trees, props) can be on screen: a frustum a little wider than the camera's, so lists sorted a few
// times a second stay right while the player looks around, and a rule for when they must be sorted again.
import * as THREE from 'three';

/** Extra view angle on each side, degrees; the lists are sorted again after a turn of TURN degrees. */
const MARGIN = 12, TURN = 8;

export class ViewCone {
  private cam = new THREE.PerspectiveCamera();
  private frustum = new THREE.Frustum();
  private m = new THREE.Matrix4();
  private sphere = new THREE.Sphere();
  private pos = new THREE.Vector3(1e9, 0, 0);
  private quat = new THREE.Quaternion();
  private version = -1; private fov = 0; private aspect = 0;

  /** True when the lists must be rebuilt: the camera moved `move` m or turned, its lens changed, or tiles changed. Remembers the new view. */
  changed(camera: THREE.PerspectiveCamera, version: number, move: number): boolean {
    const turned = this.quat.angleTo(camera.quaternion) > (TURN * Math.PI) / 180;
    if (version === this.version && !turned && camera.position.distanceToSquared(this.pos) < move * move && camera.fov === this.fov && camera.aspect === this.aspect) return false;
    this.version = version; this.fov = camera.fov; this.aspect = camera.aspect;
    this.pos.copy(camera.position); this.quat.copy(camera.quaternion);
    const c = this.cam, half = (camera.fov * Math.PI) / 360, wide = (MARGIN * Math.PI) / 180;
    const tv = Math.tan(Math.min(1.4, half + wide)), th = Math.tan(Math.min(1.4, Math.atan(Math.tan(half) * camera.aspect) + wide));
    c.fov = (Math.atan(tv) * 360) / Math.PI; c.aspect = th / tv; c.near = camera.near; c.far = camera.far;
    c.position.copy(camera.position); c.quaternion.copy(camera.quaternion);
    c.updateProjectionMatrix(); c.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(this.m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
    return true;
  }

  /** `r` should include the distance the camera may move before the next rebuild. */
  sees(x: number, y: number, z: number, r: number) {
    this.sphere.center.set(x, y, z); this.sphere.radius = r;
    return this.frustum.intersectsSphere(this.sphere);
  }
}
