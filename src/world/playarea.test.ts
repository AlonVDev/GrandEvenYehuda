import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { GIVE, PlayArea } from './playarea.ts';
import type { TileIndex, XY } from './types.ts';

const index: TileIndex = JSON.parse(readFileSync(new URL('../../data/chunks/index.json', import.meta.url), 'utf8'));
const real = new PlayArea(index.playarea.polygon);
// 100 m square with a notch cut into its east side (concave corner at 100,40 / 60,40 / 60,60 / 100,60).
const notched = new PlayArea([[0, 0], [100, 0], [100, 40], [60, 40], [60, 60], [100, 60], [100, 100], [0, 100]] as XY[]);

test('point in polygon: inside, outside, the notch', () => {
  assert.ok(notched.contains(50, 50));
  assert.ok(notched.contains(10, 90));
  assert.ok(!notched.contains(80, 50), 'inside the notch is outside');
  assert.ok(!notched.contains(-5, 50));
  assert.ok(!notched.contains(150, 150));
});

test('signed distance and outward normal', () => {
  const a = notched.signed(-10, 50);
  assert.equal(a.d, 10); assert.ok(Math.abs(a.nx + 1) < 1e-9 && Math.abs(a.ny) < 1e-9);
  const b = notched.signed(10, 50);
  assert.equal(b.d, -10); assert.ok(Math.abs(b.nx + 1) < 1e-9, 'normal still points out of the area');
  const c = notched.signed(0, 50); // on the outline
  assert.equal(Math.abs(c.d), 0); assert.ok(Math.abs(c.nx + 1) < 1e-9);
});

test('soft edge: inside moves untouched', () => {
  assert.deepEqual(notched.soft(50, 20, 1, 0.5, 0.016), [1, 0.5]);
});

test('soft edge: walking straight out slows and never passes GIVE', () => {
  let x = 5, y = 20, maxD = -Infinity;
  for (let i = 0; i < 2000; i++) { // 32 s of running west at 8.5 m/s
    const [dx, dy] = notched.soft(x, y, -8.5 * 0.016, 0, 0.016);
    x += dx; y += dy; maxD = Math.max(maxD, notched.signed(x, y).d);
  }
  assert.ok(maxD <= GIVE + 1e-6, `got ${maxD}`);
  assert.ok(maxD > 3, 'some give past the edge');
});

test('soft edge: sliding along keeps the sideways part', () => {
  const [dx, dy] = notched.soft(-GIVE, 50, -1, 0.5, 0.016);
  assert.ok(Math.abs(dx) < 1e-6 && Math.abs(dy - 0.5) < 1e-6, `got ${dx}, ${dy}`);
});

test('soft edge: letting go eases back in', () => {
  let x = -12, y = 50;
  for (let i = 0; i < 1000; i++) { const [dx, dy] = notched.soft(x, y, 0, 0, 0.016); x += dx; y += dy; }
  assert.ok(notched.signed(x, y).d <= 0.05, `still ${notched.signed(x, y).d} m out`);
});

test('snapInside: inside unchanged, outside and the notch land inside', () => {
  assert.deepEqual(notched.snapInside(30, 30), [30, 30]);
  for (const [x, y] of [[-50, 50], [80, 50], [300, -40], [100, 50]]) {
    const [sx, sy] = notched.snapInside(x, y);
    assert.ok(notched.contains(sx, sy), `${x},${y} -> ${sx},${sy}`);
  }
});

test('distance field: 0 inside, grows outward, capped at 255', () => {
  const f = notched.distanceField(10, 300);
  const at = (x: number, y: number) => f.data[Math.floor((y - f.y0) / f.mpp) * f.w + Math.floor((x - f.x0) / f.mpp)];
  assert.equal(at(50, 50), 0);
  assert.ok(at(-15, 50) < at(-55, 50) && at(-55, 50) < at(-155, 50));
  assert.equal(at(-295, 50), 255);
});

test('real play area: start point inside, bounds match the polygon', () => {
  assert.ok(real.contains(850, 195));
  const xs = index.playarea.polygon.map((p) => p[0]), ys = index.playarea.polygon.map((p) => p[1]);
  assert.deepEqual(index.playarea.bounds.map((v) => Math.round(v)), [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map(Math.round));
});

test('real play area: every point inside (and within the soft edge) has a tile', () => {
  const tiles = new Map(index.tiles.map((t) => [`${t.ix},${t.iy}`, t]));
  const [x0, y0, x1, y1] = index.playarea.bounds;
  let n = 0;
  for (let x = x0 - GIVE; x <= x1 + GIVE; x += 25) for (let y = y0 - GIVE; y <= y1 + GIVE; y += 25) {
    if (real.signed(x, y).d > GIVE) continue;
    const t = tiles.get(`${Math.floor(x / 256)},${Math.floor(y / 256)}`);
    assert.ok(t, `no tile at ${x},${y}`);
    if (real.contains(x, y)) assert.ok(!t.ring, `ring tile inside the play area at ${x},${y}`);
    n++;
  }
  assert.ok(n > 10000);
});

test('real play area: points in dropped areas snap inside onto a tile', () => {
  for (const [x, y] of [[-1500, -1000], [-1296, -278], [3000, 3000], [850, -3000]]) {
    const [sx, sy] = real.snapInside(x, y);
    assert.ok(real.contains(sx, sy), `${x},${y}`);
  }
});
