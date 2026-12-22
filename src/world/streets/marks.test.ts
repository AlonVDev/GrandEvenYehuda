import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { StreetMark, TileData } from '../types.ts';
import { grassPoints } from '../grass.ts';
import { BUMP_H, islandHalf } from './marks.ts';
import { roadRibbons, roadTop } from './roads.ts';
import { surfaces } from './surfaces.ts';

const ground = (x: number, y: number) => 20 + 0.03 * x + 0.4 * Math.sin(y / 9); // a slope with a bulge
const roadTile = (marks: StreetMark[], extra: Partial<TileData> = {}): TileData => ({ v: 1, ix: 0, iy: 0, bounds: [0, 0, 256, 256], buildings: [], areas: [], pois: [], sidewalks: [], terrain: { n: 33, cm: new Array(33 * 33).fill(2000) },
  roads: [{ id: 'r', kind: 'residential', w: 7, pts: [[20, 100], [120, 100]] }], marks, ...extra } as TileData);
const mesh = (marks: StreetMark[]) => {
  const t = roadTile(marks), top = roadTop(roadRibbons(t.roads, ground, ground)), { surf } = surfaces(t, ground, undefined, top, ground);
  const tri = (f: (v: number[][], n: number[]) => void) => { for (let i = 0; i < surf.index.length; i += 3) { const v = [0, 1, 2].map((k) => { const j = surf.index[i + k] * 3; return [surf.pos[j], -surf.pos[j + 2], surf.pos[j + 1]]; }); const j = surf.index[i] * 4; f(v, [surf.normal[j] / 127, -surf.normal[j + 2] / 127, surf.normal[j + 1] / 127]); } };
  return { surf, top, tri };
};
/** Highest surface over (x, y). */
const over = (m: ReturnType<typeof mesh>, x: number, y: number) => {
  let z = -Infinity;
  m.tri((v) => { const [[x0, y0, z0], [x1, y1, z1], [x2, y2, z2]] = v, d = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2); if (Math.abs(d) < 1e-6) return;
    const s = ((y1 - y2) * (x - x2) + (x2 - x1) * (y - y2)) / d, t = ((y2 - y0) * (x - x2) + (x0 - x2) * (y - y2)) / d; if (s >= 0 && t >= 0 && s + t <= 1) z = Math.max(z, s * z0 + t * z1 + (1 - s - t) * z2); });
  return z;
};

test('speed bump: rises from the road and back without a step or a steep face, no holes in its top', () => {
  for (const o of [undefined, 1, -1]) {
    const m = mesh([{ k: 'bump', x: 60, y: 100, a: 0, l: 3.7, w: 6.5, ...(o ? { o } : {}) }]);
    let last = 0;
    for (let x = 58.2; x < 61.8; x += 0.1) for (const y of [97.3, 98.4, 100.05, 102.9]) {
      const h = over(m, x, y) - m.top(x, y)!;
      assert.ok(h > 0 && h < BUMP_H + 0.02, `${x.toFixed(1)}, ${y}: ${h}`);
      if (y === 98.4) { assert.ok(Math.abs(h - last) < 0.03); last = h; }
    }
    m.tri((v, n) => { if (Math.abs(n[2]) > 0.3) assert.ok(n[2] > 0.95, `slope ${n}`); });
  }
});

test('traffic island: a kerb high all over, closed sides facing outwards, smaller at its tips', () => {
  for (const w of [1.6, 3.4]) {
    const i: StreetMark = { k: 'island', x: 60, y: 100, a: 30, l: 14, w }, m = mesh([i]);
    assert.ok(Math.abs(over(m, 60, 100) - m.top(60, 100)! - 0.15) < 0.03);
    let sides = 0;
    m.tri((v, n) => { if (Math.abs(n[2]) > 0.3) { assert.ok(n[2] > 0); return; } sides++; const c = [0, 1].map((k) => (v[0][k] + v[1][k] + v[2][k]) / 3), side = -(c[0] - 60) * 0.5 + (c[1] - 100) * Math.sqrt(0.75); assert.ok((-n[0] * 0.5 + n[1] * Math.sqrt(0.75)) * side > -1e-3, 'outward'); });
    assert.ok(sides > 20);
    assert.ok(islandHalf(i, 6.98) < w / 4 && Math.abs(islandHalf(i, 0) - w / 2) < 1e-6);
    assert.equal(islandHalf({ ...i, c: 2 }, 6.98), w / 2);
  }
});

test('stop line and bay lines lie just above the asphalt, also where the street bulges', () => {
  const m = mesh([{ k: 'stop', x: 60, y: 98.2, a: 0, l: 0.4, w: 3.1 }, { k: 'bays', x: 90, y: 100, a: 0, l: 12.5, w: 4.6, n: 5 }]);
  let n = 0;
  m.tri((v) => { const c = [0, 1, 2].map((k) => (v[0][k] + v[1][k] + v[2][k]) / 3), h = c[2] - m.top(c[0], c[1])!; n++; assert.ok(h > 0.004 && h < 0.07, `${h}`); });
  assert.ok(n >= 14 && n < 120, `${n} triangles`);
  assert.equal(m.surf.far.length, 0, 'paint is left out on far tiles');
});

test('no grass on marked bays', () => {
  const plots = [{ id: 'p', ring: [[10, 10], [60, 10], [60, 60], [10, 60]] as [number, number][], edges: [] }];
  const g = grassPoints(roadTile([{ k: 'bays', x: 35, y: 35, a: 20, l: 20, w: 5, n: 8 }], { plots } as Partial<TileData>), () => 0);
  assert.ok(g.length > 0);
  const c = Math.cos(Math.PI / 9), s = Math.sin(Math.PI / 9);
  for (let i = 0; i < g.length; i += 4) { const x = g[i] - 35, y = -g[i + 2] - 35; assert.ok(Math.abs(x * c + y * s) > 9.9 || Math.abs(y * c - x * s) > 2.4); }
});
