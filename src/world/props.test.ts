import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { terrainFn } from './mesher.ts';
import { PROP_STRIDE, PROP_TYPES, landmarkProps, propList, yawFor } from './props.ts';

test('props: lights from the data, a bus stop set, finite numbers', () => {
  const t = JSON.parse(readFileSync(new URL('../../data/chunks/c_3_0.json', import.meta.url), 'utf8'));
  const p = propList(t, terrainFn(t)), n = p.length / PROP_STRIDE;
  assert.ok(p.every(Number.isFinite));
  const count = (type: string) => { let c = 0; for (let i = 0; i < p.length; i += PROP_STRIDE) if (PROP_TYPES[p[i]] === type) c++; return c; };
  assert.equal(count('street_light_single') + count('street_light_double') + count('street_light_gooseneck'), t.lights.filter((l: { ring?: boolean }) => !l.ring).length);
  assert.ok(count('bus_pole') >= 1 && n > 10);
});

test('yaw turns the model front (+Z) to the wanted direction', () => {
  // facing east (data +x) -> Three.js +x: rotation.y = +90 degrees
  assert.ok(Math.abs(yawFor(1, 0) - Math.PI / 2) < 1e-9);
  // facing north (data +y) -> Three.js -z: 180 degrees
  assert.ok(Math.abs(Math.abs(yawFor(0, 1)) - Math.PI) < 1e-9);
});

test('landmark parts: on the ground at terrain height, on a roof at that part\'s slab height', () => {
  const t = JSON.parse(readFileSync(new URL('../../data/chunks/c_3_0.json', import.meta.url), 'utf8'));
  const b = t.buildings[0], [x, y] = b.ring[0];
  const items = { [b.id]: [{ part: 'flag', x, y, yawDeg: 90, on: 'ground' as const }, { part: 'flag', x, y, yawDeg: 0, on: 'roof' as const, roofPart: 'main' }] };
  const out = landmarkProps(t, () => 40, items, ['antenna', 'flag'], () => 52);
  assert.equal(out.length, 2 * PROP_STRIDE);
  assert.equal(out[0], PROP_TYPES.length + 1);
  assert.equal(out[2], 40); assert.equal(out[PROP_STRIDE + 2], 52);
  assert.ok(Math.abs(out[4] - Math.PI / 2) < 1e-9);
});
