import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import type { Road, StreetMark, TileData, XY } from '../types.ts';
import { along, standing } from './kerbs.ts';
import { type OnRoad, blocks, dashes } from './lines.ts';
import { islandHalf } from './marks.ts';
import { type RoadArrays, roadRibbons, roadTop } from './roads.ts';
import { surfaces } from './surfaces.ts';

const road = (id: string, pts: XY[], nodes: (number | null)[], o: Partial<Road> = {}): Road => ({ id, kind: 'residential', w: 7, pts, nodes, ...o });
const at = (r: RoadArrays, x: number, y: number) => {
  // Lines at a point, from the topmost triangle over it: [left, centre, right] in metres to the line's end.
  let top = -Infinity, out: number[] | null = null;
  for (let i = 0; i < r.pos.length / 3; i += 3) {
    const [x0, y0, x1, y1, x2, y2] = [0, 1, 2].flatMap((k) => [r.pos[(i + k) * 3], -r.pos[(i + k) * 3 + 2]]), d = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2); if (Math.abs(d) < 1e-6) continue;
    const s = ((y1 - y2) * (x - x2) + (x2 - x1) * (y - y2)) / d, t = ((y2 - y0) * (x - x2) + (x0 - x2) * (y - y2)) / d, w = [s, t, 1 - s - t]; if (Math.min(...w) < -1e-6) continue;
    const m = (a: Float32Array, n: number, k: number) => w.reduce((q, f, j) => q + f * a[(i + j) * n + k], 0), z = m(r.pos, 3, 1);
    if (z > top) { top = z; out = [0, 1, 2, 3].map((k) => m(r.cut, 4, k)); }
  }
  return out;
};
const flat = () => 20;
const centre = (roads: Road[], on: OnRoad, xs: number[], y = 0) => { const r = roadRibbons(roads, flat, flat, on); return xs.map((x) => at(r, x, y)![1] > 0); };

test('the centre line stops clean before a zebra, an island, a bump and a stop line, and goes on behind it', () => {
  const r = [road('a', [[0, 0], [100, 0]], [1, 2])];
  assert.deepEqual(centre(r, { crossings: [{ x: 50, y: 0, ang: 0, road_w: 7, kind: 'zebra' }] }, [47.5, 47.9, 50, 52.1, 52.5]), [true, false, false, false, true]);
  for (const m of [{ k: 'island', x: 50, y: 0, a: 0, l: 8, w: 1.6 }, { k: 'bump', x: 50, y: 0, a: 0, l: 3.7, w: 6.5 }, { k: 'stop', x: 50, y: -1.6, a: 0, l: 0.4, w: 3.1 }] as StreetMark[])
    assert.deepEqual(centre(r, { marks: [m] }, [50 - m.l / 2 - 0.7, 50, 50 + m.l / 2 + 0.7]), [true, false, true], m.k);
});

test('junctions: a side street leaves the centre line whole, a crossing of equals breaks both, and no line fades', () => {
  const main = road('a', [[0, 0], [50, 0], [100, 0]], [1, 2, 3], { kind: 'tertiary' }), side = road('b', [[50, 0], [50, 60]], [2, 4]);
  assert.deepEqual(centre([main, side], {}, [40, 48, 50, 52, 60]), [true, true, true, true, true]);
  const r = roadRibbons([main, side], flat, flat); assert.ok(at(r, 50, 3)![1] > 0 && at(r, 50, 3.6)![1] < 0 && at(r, 50, 5)![1] > 0, 'the side street starts at the edge of the main one');
  const cross = road('c', [[50, -60], [50, 0], [50, 60]], [5, 2, 6], { kind: 'tertiary' });
  for (const q of [centre([main, cross], {}, [45, 48, 50, 52, 55])]) assert.deepEqual(q, [true, false, false, false, true]);
});

test('two pieces of one street meet edge to edge, with the same line across the joint and evenly spaced dashes', () => {
  const r = roadRibbons([road('a', [[0, 0], [40, 0]], [1, 2]), road('b', [[40, 0], [80, 8]], [2, 3])], flat, flat);
  const ends = (x: (p: number) => boolean) => { const s = new Set<string>(); for (let i = 0; i < r.pos.length; i += 3) if (Math.abs(r.pos[i] - 40) < 1 && x(i)) s.add(`${r.pos[i].toFixed(3)},${r.pos[i + 2].toFixed(3)}`); return s; };
  assert.equal(ends(() => true).size, 2, 'both share the two corners');
  const d = dashes([0, 40], 40, [true, true]); assert.equal(d(0), 0); assert.ok(Math.abs(d(40) - Math.round(d(40))) < 1e-9);
  const e = dashes([10, 30], 40, [false, false]); assert.ok(Math.abs(e(10) - 0.181) < 1e-3 && Math.abs((e(30) % 1) - 0.819) < 1e-3, 'whole dashes at both ends');
});

const dir = new URL('../../../data/chunks/', import.meta.url);
const tiles = readdirSync(dir).filter((x) => /^c_/.test(x)).map((f) => [f, JSON.parse(readFileSync(new URL(f, dir), 'utf8'))] as [string, TileData & OnRoad]);

test('whole town: no centre line on a zebra, bump, island or stop line, nor on the asphalt of a roundabout', () => {
  let n = 0, shown = 0;
  for (const [f, t] of tiles) {
    const on = blocks({ crossings: (t.crossings ?? []).map((c) => ({ ...c, kind: 'zebra' })), marks: (t.marks ?? []).filter((m) => m.k !== 'bays') }, t.roads);
    if (!on.length) continue;
    const a = roadRibbons(t.roads, () => 0, () => 0, t);
    for (let i = 0; i < a.pos.length / 3; i += 3) {
      if (a.normal[i * 3 + 1] < 0.5) continue;
      const v = [0, 1, 2].map((k) => a.uv[(i + k) * 2 + 1]);
      for (const [p, q] of [[0, 1], [1, 2], [2, 0]]) { // where the triangle's sides cross the centre line
        if (v[p] * v[q] >= 0) continue;
        const w = v[p] / (v[p] - v[q]), m = (A: Float32Array, s: number, k: number) => A[(i + p) * s + k] * (1 - w) + A[(i + q) * s + k] * w;
        if (m(a.road, 4, 0) < 0.5) continue;
        n++; if (m(a.cut, 4, 1) < 0.1) continue;
        shown++;
        const x = m(a.pos, 3, 0), y = -m(a.pos, 3, 2);
        assert.ok(!on.some((b) => b.hit(x, y)), `${f}: line at ${x.toFixed(1)}, ${y.toFixed(1)}`);
      }
    }
  }
  assert.ok(n > 5000 && shown > n * 0.6, `${shown} of ${n}`);
});

test('whole town: no kerb through a traffic island or a parking row, and roundabouts have their own stones only', () => {
  let cut = 0;
  for (const [f, t] of tiles) for (const { k, keep, len } of standing(t)) {
    if (!keep.length) cut++;
    for (const [a, b] of keep) for (let s = a + 0.2; s < b - 0.2; s += 0.5) {
      const { p } = along(k.pts, s);
      for (const m of t.marks ?? []) {
        const r = (m.a * Math.PI) / 180, u = (p[0] - m.x) * Math.cos(r) + (p[1] - m.y) * Math.sin(r), v = (p[1] - m.y) * Math.cos(r) - (p[0] - m.x) * Math.sin(r);
        if (m.k === 'island') assert.ok(Math.abs(u) > m.l / 2 || Math.abs(v) > islandHalf(m, u) - 0.1, `${f} island ${m.x}, ${m.y}`);
        if (m.k === 'bays') assert.ok(Math.abs(u) > m.l / 2 - 0.3 || Math.abs(v) > m.w / 2 - 1.1, `${f} bays ${m.x}, ${m.y}`);
      }
    }
    if (keep.length < 2 && len > 0) continue;
    cut++;
  }
  assert.ok(cut > 20, `${cut} kerbs shortened or left out`);
});

test('roundabout island: follows its ring, on the slope of the ground, and stays off the asphalt', () => {
  const slope = (x: number, y: number) => 30 + 0.05 * x, n = 24, c: [number, number, number] = [100, 100, 14];
  const ring = Array.from({ length: n + 1 }, (_, i): XY => [100 + 14 * Math.cos((i / n) * 2 * Math.PI), 100 + 20 * Math.sin((i / n) * 2 * Math.PI)]); // a drop, not a circle
  const t = { v: 1, ix: 0, iy: 0, bounds: [0, 0, 256, 256], buildings: [], areas: [], pois: [], sidewalks: [], terrain: { n: 33, cm: new Array(33 * 33).fill(0) }, roads: [road('r', ring, ring.map((_, i) => (i === n ? 0 : i)), { roundabout_c: c, oneway: 1 } as Partial<Road>)] } as unknown as TileData;
  const top = roadTop(roadRibbons(t.roads, slope, slope, t)), { surf: s } = surfaces(t, slope, undefined, top, slope);
  let hi = 0;
  for (let i = 0; i < s.pos.length; i += 3) {
    const x = s.pos[i], y = -s.pos[i + 2], h = s.pos[i + 1] - slope(x, y);
    assert.ok(h > -0.2 && h < 0.25, `${h}`); if (h > 0.1) hi = Math.max(hi, Math.hypot((x - 100) / (14 - 3.4), (y - 100) / (20 - 3.4)));
  }
  assert.ok(hi > 0.9 && hi < 1.03, `${hi}`);
});

test('sidewalks: none on the asphalt or inside a roundabout; cut square at a street, not slantwise', () => {
  const r = [road('a', [[0, 100], [200, 100]], [1, 2]), road('b', [[100, 100], [100, 200]], [3, 4], { w: 4 })];
  const walk = (pts: XY[]) => { const t = { v: 1, ix: 0, iy: 0, bounds: [0, 0, 256, 256], buildings: [], areas: [], pois: [], terrain: { n: 33, cm: new Array(33 * 33).fill(0) }, roads: r, sidewalks: [{ id: 's', kind: 'sidewalk', w: 2.4, pts }] } as unknown as TileData; const { surf: s } = surfaces(t, flat); return { t, p: Array.from({ length: s.pos.length / 3 }, (_, i): XY => [s.pos[i * 3], -s.pos[i * 3 + 2]]), n: s.index.length / 3 }; };
  const { p, n } = walk([[20, 104.6], [180, 104.6]]);
  assert.ok(p.every(([x, y]) => y > 103.4 && Math.abs(x - 100) > 1.9), 'clear of both streets');
  assert.ok(p.some(([x]) => x > 97.4 && x < 98) && p.some(([x]) => x > 102 && x < 102.6), 'up to the edges of the side street');
  assert.ok(n < 420, `${n} triangles`);
  assert.ok(walk([[20, 102], [180, 102]]).p.every(([, y]) => Math.abs(y - 100) > 3.4), 'the part beside the street is left');
  let inside = 0;
  for (const [, t] of tiles) for (const s of t.sidewalks) if (t.roads.some((q) => { const c = (q as { roundabout_c?: number[] }).roundabout_c; return c && s.id.startsWith('g') && s.pts.every((e) => Math.hypot(e[0] - c[0], e[1] - c[1]) < c[2] - q.w / 2); })) {
    inside++; const one = surfaces({ ...t, sidewalks: [s], kerbs: [], areas: [], marks: [], crossings: [], roads: t.roads } as TileData, () => 0).surf, none = surfaces({ ...t, sidewalks: [], kerbs: [], areas: [], marks: [], crossings: [] } as TileData, () => 0).surf;
    assert.equal(one.index.length, none.index.length, s.id);
  }
  assert.ok(inside > 5, `${inside} inside`);
});
