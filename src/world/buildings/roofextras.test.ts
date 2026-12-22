import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Building, XY } from '../types.ts';
import { BSoup } from './bsoup.ts';
import { generate } from './generate.ts';
import { PV_LAYER, type RoofExtra } from './roofextras.ts';

const H = 10; // flat ground
const rect = (w: number, d: number, turn = 0): XY[] => ([[0, 0], [w, 0], [w, d], [0, d]] as XY[]).map(([x, y]) => [x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn)]);
const make = (roof: string, extras: RoofExtra[], ring = rect(16, 11)) => {
  const b = { id: 'w1', type: 'house', h: 7.2, roof, ring, height_rule: 'house', solar_heaters: 1, roof_extras: extras } as Building;
  const mass = new BSoup(), detail = new BSoup();
  const R = generate(b, () => H, mass, { detail });
  const plain = new BSoup(), pd = new BSoup(); generate({ ...b, roof_extras: undefined }, () => H, plain, { detail: pd });
  return { R, mass, detail, plain, pd };
};
/** PV corners (Three.js frame) and normals. */
const pv = (s: BSoup) => s.layer.flatMap((l, i) => (l === PV_LAYER ? [{ x: s.pos[i * 3], z: s.pos[i * 3 + 1], y: -s.pos[i * 3 + 2], n: [s.nor[i * 3], -s.nor[i * 3 + 2], s.nor[i * 3 + 1]] }] : []));

test('flat roof: panel rows inside the outline, facing south at a low tilt', () => {
  const { detail, R } = make('flat', ['panels']), p = pv(detail);
  assert.ok(p.length >= 12, `${p.length} vertices`);
  for (const q of p) {
    assert.ok(q.x > 0.5 && q.x < 15.5 && q.y > 0.5 && q.y < 10.5);
    assert.ok(q.z > H + R.wallTop && q.z < H + R.wallTop + 0.6);
    assert.ok(q.n[1] < -0.1 && q.n[1] > -0.35 && q.n[2] > 0.9, String(q.n));
  }
});

test('flat roof: rows follow a turned building and still face mostly south', () => {
  for (const a of [0.3, 0.7, 1.2, 2.5]) { const p = pv(make('flat', ['panels'], rect(16, 11, a)).detail); assert.ok(p.length > 0); for (const q of p) assert.ok(q.n[1] < -0.1, `${a}: ${q.n}`); }
});

test('tiled roof: panels lie on the south-most slope, parallel to it', () => {
  for (const [roof, ring] of [['hipped', rect(16, 11)], ['gabled', rect(16, 11)], ['gabled', rect(11, 16, 0.4)]] as [string, XY[]][]) {
    const p = pv(make(roof, ['panels'], ring).detail);
    assert.ok(p.length >= 6, roof);
    for (const q of p) assert.ok(q.n[2] > 0.8 && (q.n[1] < -0.1), `${roof} ${q.n}`);
  }
});

test('a tiled roof gets a heater only when one was seen; flat homes keep theirs', () => {
  const seen = make('hipped', ['solar_heater']), none = make('hipped', []), flat = make('flat', ['panels']);
  assert.ok(seen.detail.count > seen.pd.count);
  assert.equal(none.detail.count, none.pd.count);
  const white = (s: BSoup) => s.col.filter((_, i) => i % 3 === 0 && s.col[i] > 0.87).length;
  assert.ok(white(flat.detail) >= white(flat.pd));
});

test('roof room is massing in the wall colour, same in both passes; pergola is detail', () => {
  const r = make('flat', ['roof_room']), top = (s: BSoup) => Math.max(...s.pos.filter((_, i) => i % 3 === 1));
  assert.ok(top(r.mass) > top(r.plain) + 1);
  const pg = make('flat', ['pergola']);
  assert.equal(pg.mass.count, pg.plain.count);
  assert.ok(pg.detail.count > pg.pd.count);
});

test('extras stay cheap', () => {
  const x = make('flat', ['panels', 'solar_heater']);
  assert.ok((x.detail.count - x.pd.count) / 3 < 120, `${(x.detail.count - x.pd.count) / 3} triangles`);
});
