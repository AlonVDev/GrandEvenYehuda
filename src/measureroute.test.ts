import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ROUTE, steer, summarise } from './measureroute.ts';

test('measure: averages over time, slowest 1% and worst frame', () => {
  const f = Array.from({ length: 200 }, (_, i) => ({ ms: i < 2 ? 100 : 20, calls: 50, tris: i ? 1000 : 3000 })), r = summarise(f);
  assert.ok(Math.abs(r.fps - 200000 / (198 * 20 + 200)) < 1e-9); assert.equal(r.low, 10); assert.equal(r.worst, 100); assert.equal(r.over, 2);
  assert.equal(r.maxTris, 3000); assert.equal(r.calls, 50);
  assert.equal(summarise([]).fps, 0);
});

test('measure: steering follows the whole route and takes about 30 s at running speed', () => {
  let [x, y] = ROUTE[0], next = 1, t = 0;
  while (t < 60) { const s = steer(x, y, next); next = s.next; if (!s.dir[0] && !s.dir[1]) break; x += s.dir[0] * 8.5 * 0.05; y += s.dir[1] * 8.5 * 0.05; t += 0.05; }
  assert.equal(next, ROUTE.length - 1);
  assert.ok(t > 28 && t < 40, `${t} s`);
});
