import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { ViewCone } from './viewcone.ts';

test('view cone: everything the camera sees stays in until the next rebuild; things behind drop out', () => {
  const cam = new THREE.PerspectiveCamera(60, 390 / 844, 0.2, 8000), v = new ViewCone(), f = new THREE.Frustum(), m = new THREE.Matrix4();
  cam.position.set(10, 5, 20); cam.updateMatrixWorld();
  assert.ok(v.changed(cam, 1, 3)); assert.ok(!v.changed(cam, 1, 3)); assert.ok(v.changed(cam, 2, 3), 'tiles changed');
  assert.ok(!v.sees(10, 5, 60, 5), 'behind'); assert.ok(v.sees(10, 5, -60, 5), 'ahead');
  for (let k = 0; k < 40; k++) {
    cam.rotation.set(0, (k % 2 ? -1 : 1) * 0.13, 0); cam.position.set(10 + (k % 3), 5, 20 - (k % 2)); cam.updateMatrixWorld();
    if (v.changed(cam, 2, 3)) assert.fail('small moves keep the lists');
    f.setFromProjectionMatrix(m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const x = 10 + ((k * 13) % 60) - 30, z = 20 - k * 5;
    if (f.containsPoint(new THREE.Vector3(x, 5, z))) assert.ok(v.sees(x, 5, z, 3), `${x},${z}`);
  }
  cam.rotation.y = 0.3; cam.updateMatrixWorld(); assert.ok(v.changed(cam, 2, 3), 'turned');
});
