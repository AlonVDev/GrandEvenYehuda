import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { terrainFn } from './mesher.ts';
import { PROP_STRIDE, PROP_TYPES, SECTION_M, landmarkProps, propList, sections, yawFor } from './props.ts';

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

const row = (p: Float32Array, type: string) => { const o: number[][] = []; for (let i = 0; i < p.length; i += PROP_STRIDE) if (PROP_TYPES[p[i]] === type) o.push([...p.slice(i, i + PROP_STRIDE)]); return o; };
const empty = { ix: 0, iy: 0, areas: [], buildings: [], roads: [] } as unknown as Parameters<typeof propList>[0];

test('pool ladder: on the water edge at deck height, facing the water', () => {
  const areas = [{ id: 'p', kind: 'pool', ring: [[0, 0], [20, 0], [20, 10], [0, 10]] }];
  const [l] = row(propList({ ...empty, areas } as typeof empty, (x) => 40 + x * 0.1), 'pool_ladder');
  assert.ok(Math.abs(l[2] - 42.15) < 1e-3); // highest corner + coping
  const y = -l[3], inward = -Math.cos(l[4]);
  assert.ok(Math.abs(y - 0.6) < 1e-3 ? inward > 0.99 : Math.abs(y - 9.4) < 1e-3 && inward < -0.99);
});

test('guardrail and wire fence: fixed sections end to end, no gaps, corners kept, rise in the last slot', () => {
  const props = JSON.parse(readFileSync(new URL('../../public/models/manifest.json', import.meta.url), 'utf8')).props;
  for (const [k, l] of Object.entries(SECTION_M)) assert.equal(props[k].lengthM, l);
  const s = sections([[0, 0], [10, 0], [10, 6]], 3);
  assert.equal(s.length, 4 + 2);
  assert.deepEqual(s[0][0], [0, 0]); assert.deepEqual(s[3][1], [10, 0]); assert.deepEqual(s[5][1], [10, 6]);
  for (const [a, b] of s) assert.ok(Math.abs(Math.hypot(b[0] - a[0], b[1] - a[1]) - 3) < 1e-9);
  for (let i = 1; i < 4; i++) assert.ok(s[i][0][0] <= s[i - 1][1][0] + 1e-9);
  const g = row(propList({ ...empty, guardrails: [{ pts: [[0, 0], [8, 0]] }] } as typeof empty, (x) => x * 0.1), 'guardrail');
  assert.equal(g.length, 2);
  assert.ok(Math.abs(g[0][5] - 0.4) < 1e-6 && Math.abs(g[0][4]) < 1e-6); // face to the right of the line (south = +Z)
  const e = row(propList({ ...empty, play_equipment: [{ type: 'slide', x: 1, y: 2, facing: 0 }] } as typeof empty, () => 5), 'playground_slide');
  assert.ok(Math.abs(e[0][4] - Math.PI / 2) < 1e-6);
});
