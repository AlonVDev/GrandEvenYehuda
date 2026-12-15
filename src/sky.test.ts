import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sunDirection } from './sky.ts';

test('sun: high in the south at noon, east in the morning, west in the afternoon, below the horizon at night', () => {
  const noon = sunDirection(12);
  assert.ok(noon.y > 0.85 && noon.z > 0, `noon ${noon.toArray()}`); // Three.js +z is south
  const morning = sunDirection(8);
  assert.ok(morning.x > 0.3 && morning.y > 0.2, `morning ${morning.toArray()}`);
  const afternoon = sunDirection(16);
  assert.ok(afternoon.x < -0.3 && afternoon.y > 0.2);
  assert.ok(sunDirection(23).y < -0.3 && sunDirection(1).y < -0.3);
  for (let h = 0; h < 24; h += 0.5) assert.ok(Math.abs(sunDirection(h).length() - 1) < 1e-9);
});
