import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { PROP_STRIDE, PROP_TYPES, polesOf, propList } from './props.ts';
import { type Pole, spans, wireLines } from './wires.ts';

const props = JSON.parse(readFileSync(new URL('../../public/models/manifest.json', import.meta.url), 'utf8')).props;
const points = { plain: props.power_pole.wires, mv: props.power_pole_mv.wires };
const pole = (line: string, seq: number, x: number, kind: Pole['kind'] = 'plain', rot = 0): Pole => ({ x, y: 40, z: 0, rot, kind, line, seq });

test('poles join by consecutive seq on the same line only', () => {
  const s = spans([pole('a', 2, 60), pole('a', 0, 0), pole('a', 1, 30), pole('b', 3, 90), pole('a', 5, 90), pole('c', 0, 0), pole('c', 1, 500)]);
  assert.deepEqual(s.map(([p, q]) => [p.seq, q.seq]).sort(), [[0, 1], [1, 2]]);
});

test('cables start and end on the attachment points and sag in between', () => {
  const w = wireLines([[pole('a', 0, 0), pole('a', 1, 30)]], points, 8);
  assert.equal(w.length, 8 * 6);
  const [x, y, z] = points.plain[0].p, end = [...w.slice(-3)], mid = w[4 * 6 + 1];
  assert.ok(Math.abs(w[0] - x) < 1e-5 && Math.abs(w[1] - 40 - y) < 1e-5 && Math.abs(w[2] - z) < 1e-5);
  assert.ok(Math.abs(end[0] - 30 - x) < 1e-5 && Math.abs(end[1] - 40 - y) < 1e-5);
  assert.ok(Math.abs(40 + y - mid - 0.6) < 1e-4);
  assert.equal(wireLines([[pole('a', 0, 0, 'mv'), pole('a', 1, 30, 'mv')]], points, 8).length, points.mv.length * 8 * 6);
  // plain to mv: one cable, to the low-voltage rack
  const m = wireLines([[pole('a', 0, 0), pole('a', 1, 30, 'mv')]], points, 8);
  assert.equal(m.length, 8 * 6);
  assert.ok(m[m.length - 2] < 40 + 9);
});

test('tile poles[] give a prop and a cable pole with the same place and turn', () => {
  const t = { ix: 0, iy: 0, areas: [], buildings: [], roads: [], poles: [{ id: 'p1', x: 5, y: 7, yaw: 0, kind: 'mv', line: 'L', seq: 0 }] } as unknown as Parameters<typeof propList>[0];
  const p = propList(t, () => 12), [q] = polesOf(t, () => 12);
  assert.equal(p.length, PROP_STRIDE); assert.equal(PROP_TYPES[p[0]], 'power_pole_mv');
  assert.deepEqual([q.x, q.y, q.z], [5, 12, -7]);
  assert.ok(Math.abs(p[4] - q.rot) < 1e-6 && Math.abs(q.rot - Math.PI / 2) < 1e-6);
});
