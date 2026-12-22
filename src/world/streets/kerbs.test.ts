import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TileData } from '../types.ts';
import { KERB_LAYER, PAINTS, kerbPaint } from './kerbs.ts';
import { surfaces } from './surfaces.ts';

const pts: [number, number][] = [[10, 100], [130, 100]];
const road = (id: string, kind: string, parking = {}) => ({ id, kind, w: 7, pts, parking }) as never;
const on = (kind: string, k = {}, more = {}, id = 'r1') => kerbPaint({ road: id, side: 'left', pts, ...k }, { roads: [road(id, kind)], ...more });

test('kerb paint: plain on living streets and trunk roads, red-white by a crossing, bare where the kerb is lowered', () => {
  assert.ok(on('living_street').every((p) => p === 'plain')); assert.ok(on('trunk').every((p) => p === 'plain'));
  const p = on('living_street', { drops: [[50, 53, 'crossing'], [90, 94, 'driveway']] });
  assert.equal(p.length, 120); assert.equal(p[40], 'red'); assert.equal(p[60], 'red'); assert.equal(p[51], 'plain'); assert.equal(p[30], 'plain'); assert.equal(p[91], 'plain');
});

test('kerb paint: bus stops red-yellow on their own side only; about the measured share of streets is painted', () => {
  const bus = { bus_stops: [{ road: 'r1', side: 'left', x: 60, y: 101.2 }] };
  assert.equal(on('residential', {}, bus)[50], 'bus'); assert.notEqual(on('residential', { side: 'right' }, bus)[50], 'bus');
  const share = (kind: string) => { let n = 0, m = 0; for (let i = 0; i < 400; i++) for (const p of on(kind, {}, {}, `w${i * 131}`)) { m++; if (p !== 'plain') n++; } return n / m; };
  assert.ok(share('tertiary') > 0.4 && share('tertiary') < 0.6, `${share('tertiary')}`); assert.ok(share('residential') > 0.1 && share('residential') < 0.25);
});

test('kerb stones: metres along the kerb as texture coordinate, paint changes on a joint, tops up and faces to the road', () => {
  const t = { v: 1, ix: 0, iy: 0, bounds: [0, 0, 256, 256], roads: [road('r1', 'living_street')], sidewalks: [], buildings: [], pois: [], areas: [], kerbs: [{ road: 'r1', side: 'left', pts, drops: [[50, 53, 'crossing']] }], terrain: { n: 33, cm: new Array(33 * 33).fill(0) } } as unknown as TileData;
  const { surf: s } = surfaces(t, () => 0), at = new Map<number, [number, number]>();
  for (let i = 0; i < s.index.length; i += 3) {
    const v = [0, 1, 2].map((k) => s.index[i + k]), l = s.layer[v[0]]; if (l < KERB_LAYER) continue;
    for (const k of v) { const x = s.pos[k * 3] - 10; assert.ok(Math.abs(s.uv[k * 2] - x) < 1e-3); const r = at.get(l) ?? [1e9, -1e9]; at.set(l, [Math.min(r[0], x), Math.max(r[1], x)]); }
    const n = [s.normal[v[0] * 4], s.normal[v[0] * 4 + 1], s.normal[v[0] * 4 + 2]];
    if (Math.abs(n[1]) < 40) assert.ok(n[2] > 100, 'left kerb faces the road to its south'); else assert.ok(n[1] > 0);
  }
  const red = at.get(KERB_LAYER + PAINTS.red)!;
  assert.ok(Math.abs(red[0] - 38) < 1e-3 && Math.abs(red[1] - 65) < 1e-3, `${red}`);
});
