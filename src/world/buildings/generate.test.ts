import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { signedArea } from '../geom.ts';
import { terrainFn } from '../mesher.ts';
import type { Building, TileData, XY } from '../types.ts';
import { BSoup } from './bsoup.ts';
import { generate, offsetRing, rectangles } from './generate.ts';
import { compassOf, facades, resolve } from './spec.ts';

const tile = (f: string): TileData => JSON.parse(readFileSync(new URL(`../../../data/chunks/${f}`, import.meta.url), 'utf8'));
const box = (w: number, d: number): XY[] => [[0, 0], [w, 0], [w, d], [0, d]];
const flat = () => 50;

test('facades: street side from the normal, left/right as seen from the street', () => {
  // Street to the south (normal 0,-1): edge 0 (bottom) is street, edge 2 back; east edge is the viewer's right.
  assert.deepEqual(facades(box(10, 8), [0, -1]), ['street', 'right', 'back', 'left']);
});

test('rectangles: an L-shaped footprint splits into two rectangles of the same area', () => {
  const L: XY[] = [[0, 0], [12, 0], [12, 5], [5, 5], [5, 11], [0, 11]];
  const r = rectangles(L)!;
  assert.equal(r.length, 2);
  const sum = r.reduce((s, x) => s + 4 * x.a * x.b, 0);
  assert.ok(Math.abs(sum - Math.abs(signedArea(L))) < 0.5, `${sum}`);
  assert.equal(rectangles([[0, 0], [10, 0], [14, 6], [3, 9]]), null, 'not rectilinear');
});

test('offsetRing moves a square in and out by the distance', () => {
  const o = offsetRing(box(10, 10), -1);
  assert.deepEqual(o.map((p) => p.map((v) => Math.round(v * 100) / 100)), [[1, 1], [9, 1], [9, 9], [1, 9]]);
});

test('resolve: the record height drives floors; a trusted spec wins', () => {
  const b: Building = { id: 'w1', type: 'yes', ring: box(10, 12), h: 7.3, roof: 'hipped', height_rule: 'villa: 110-280 m2, two floors' };
  const r = resolve(b, 120);
  assert.equal(r.kind, 'villa'); assert.equal(r.floors, 2);
  assert.ok(Math.abs(r.wallTop - (7.3 - 1)) < 1e-6, `${r.wallTop}`);
  const s = resolve({ ...b, spec: { parts: [{ floors: 3, floor_height_m: 3.2, base_m: 0.5, trusted: true }] } }, 120);
  assert.equal(s.floors, 3); assert.ok(Math.abs(s.wallTop - (0.5 + 9.6)) < 1e-6);
});

test('a block and a villa generate closed, finite geometry within the triangle budget', () => {
  for (const [b, maxMass, maxDetail] of [
    [{ id: 'w2', type: 'yes', ring: box(24, 14), h: 13.3, roof: 'flat', height_rule: 'block: 280-1500 m2, rectangular (4 floors)', street_edge: { i: 0 } }, 600, 6000],
    [{ id: 'w3', type: 'yes', ring: box(12, 10), h: 7.3, roof: 'hipped', height_rule: 'villa: 110-280 m2, two floors', street_edge: { i: 0 } }, 400, 1500],
  ] as [Building, number, number][]) {
    const m = new BSoup(), d = new BSoup(), r = generate(b, flat, m, { detail: d });
    const mo = m.out(), dout = d.out();
    for (const a of [mo.pos, mo.normal, mo.uv, mo.win, dout.pos]) assert.ok(a.every(Number.isFinite));
    assert.ok(mo.index.length / 3 < maxMass, `${b.id} mass ${mo.index.length / 3} tris`);
    assert.ok(dout.index.length / 3 < maxDetail, `${b.id} detail ${dout.index.length / 3} tris`);
    const ys = mo.pos.filter((_, i) => i % 3 === 1);
    assert.ok(Math.max(...ys) >= 50 + r.wallTop - 0.01, 'reaches the wall top');
    for (let i = 0; i < mo.normal.length; i += 4) assert.ok(Math.abs(Math.hypot(mo.normal[i], mo.normal[i + 1], mo.normal[i + 2]) / 127 - 1) < 0.01);
    assert.ok(d.ledges.length > 0 && d.ledges.length % 19 === 0 && d.ledges.every(Number.isFinite), 'window ledges as instances');
  }
});

test('walls follow the exact footprint: every footprint corner is a wall vertex', () => {
  const ring: XY[] = [[0, 0], [9, 0], [11, 4], [7, 9], [2, 8], [-1, 3]];
  const m = new BSoup(); generate({ id: 'w4', type: 'yes', ring, h: 7, roof: 'hipped' }, flat, m);
  const pos = m.out().pos;
  for (const [x, y] of ring) {
    let hit = false;
    for (let i = 0; i < pos.length; i += 3) if (Math.abs(pos[i] - x) < 1e-4 && Math.abs(-pos[i + 2] - y) < 1e-4) hit = true;
    assert.ok(hit, `corner ${x},${y}`);
  }
});

test('every building on the start tiles generates; same input, same output', () => {
  for (const f of ['c_3_0.json', 'c_2_0.json']) {
    const t = tile(f), hAt = terrainFn(t);
    let tris = 0, dtris = 0;
    for (const b of t.buildings) {
      const m = new BSoup(), d = new BSoup();
      generate(b, hAt, m, { pois: t.pois, plot: t.plots?.find((p) => p.id === b.id), detail: d });
      const o = m.out();
      assert.ok(o.pos.every(Number.isFinite) && d.out().pos.every(Number.isFinite), b.id);
      tris += o.index.length / 3; dtris += d.count / 3;
    }
    assert.ok(tris < 60000 && dtris < 120000, `${f}: mass ${tris}, detail ${dtris}`);
    const b = t.buildings[0], a1 = new BSoup(), a2 = new BSoup();
    generate(b, hAt, a1, { pois: t.pois }); generate(b, hAt, a2, { pois: t.pois });
    assert.deepEqual(a1.pos, a2.pos);
  }
});

test('spec features: parts on parts, round part with dome, arcade, entrance with steps, awning, per-storey windows', () => {
  const b: Building = {
    id: 'w9', type: 'yes', ring: box(20, 12), h: 8, roof: 'flat', street_edge: { i: 0 },
    spec: {
      main_facade: { edge: 0 },
      parts: [
        { id: 'main', floors: 2, floor_height_m: 3.4, base_m: 0.6, trusted: true, arcade: { facade: 'street', count: 4, form: 'round', height_m: 3.2, depth_m: 2 } },
        { id: 'top', on_part: 'main', inset_m: 2, floors: 1, floor_height_m: 3, trusted: true },
        { id: 'tank', area: { circle: { centre: [5, 6], r_m: 2 } }, floors: 1, floor_height_m: 9, trusted: true, roof: { form: 'dome' } },
      ],
      entrances: [{ facade: 'street', offset_m: 4, steps: { count: 3 }, ramp: { length_m: 5 } }],
      awnings: [{ facade: 'E', width_m: 4 }],
      windows: { floors: [{ floor: 0, pattern: 'none' }, { floor: 1, per_floor: { street: 5 } }], bars: true },
    },
  };
  const m = new BSoup(), d = new BSoup();
  generate(b, flat, m, { detail: d });
  const mo = m.out(), dout = d.out();
  assert.ok(mo.pos.every(Number.isFinite) && dout.pos.every(Number.isFinite));
  const ys = mo.pos.filter((_, i) => i % 3 === 1);
  assert.ok(Math.max(...ys) > 50 + 0.6 + 6.8 + 2.9, 'the part on top stands on the main part');
  assert.ok(Math.max(...ys) > 59 + 1, 'the dome rises over the 9 m tank');
  assert.ok(dout.index.length / 3 > 40, 'steps, ramp and awning in the detail');
});

test('compass facades: an edge facing east is E', () => {
  assert.equal(compassOf([1, 0]), 'E'); assert.equal(compassOf([0, 1]), 'N'); assert.equal(compassOf([-0.7, -0.7]), 'SW');
});

test('campus: buildings of one school share wall colour and material; an own wall still wins', () => {
  const b = (id: string, color: string, spec: object) => resolve({ id, type: 'school', ring: box(20, 12), h: 7, roof: 'flat', color, wall_material: 'stone', spec } as Building, 240).wall;
  const a = b('w1', '#111111', { campus: 'School' }), c = b('w2', '#222222', { campus: 'School' });
  assert.deepEqual(a, c);
  assert.ok(new Set(['A', 'B', 'C', 'D', 'E', 'F'].map((n) => b('w1', '#111111', { campus: n }).colour)).size > 1, 'campuses differ');
  assert.equal(b('w3', '#222222', { campus: 'School', walls: { colour: '#abcdef' } }).colour, '#abcdef');
  assert.equal(b('w4', '#222222', {}).colour, '#222222');
});

test('campus: merge_specs shares the seen wall and leaves other buildings alone', { skip: spawnSync('python3', ['--version']).status !== 0 }, () => {
  const py = `import sys, json; sys.path.insert(0, sys.argv[1]); import merge_specs as M
S = {"w1": {"id": "w1", "campus": "s", "walls": {"colour": {"v": "#111111", "src": "rule"}}}, "w2": {"id": "w2", "campus": "s", "walls": {"colour": {"v": "#222222", "src": "photo"}}}, "w3": {"id": "w3", "campus": "s"}, "w4": {"id": "w4"}}
g = M.campus_walls(S); print(json.dumps({i: M.compact({"status": "partial", **M.share_campus(s, g)}, {}) for i, s in S.items()}))`;
  const r = spawnSync('python3', ['-c', py, new URL('../../../data/scripts', import.meta.url).pathname], { encoding: 'utf8', env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } });
  assert.equal(r.status, 0, r.stderr);
  const o = JSON.parse(r.stdout);
  for (const i of ['w1', 'w2', 'w3']) { assert.equal(o[i].walls.colour, '#222222'); assert.equal(o[i].campus, 's'); }
  assert.equal(o.w4, null);
});
