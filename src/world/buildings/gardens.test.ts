import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BSoup } from './bsoup.ts';
import { CARD, CARD_STRIDE, gardenStyle, plotWalls } from './gardens.ts';
import type { Resolved } from './spec.ts';
import type { Plot, XY } from '../types.ts';

const ring: XY[] = [[0, 0], [30, 0], [30, 25], [0, 25]], foot: XY[] = [[8, 8], [22, 8], [22, 18], [8, 18]];
const plot = (id: string): Plot => ({ id, ring, edges: ['street', 'side', 'back', 'side'] });
const build = (id: string, kind: string, fine = true, r = plot(id)) => {
  const s = new BSoup(), solid: number[] = [];
  plotWalls(s, r, () => 10, { kind } as Resolved, [0.8, 0.8, 0.8], { plaster: 1, concrete: 3, hedge: 9 }, foot, fine, solid);
  return { s, solid };
};
const ids = Array.from({ length: 300 }, (_, i) => `w${i * 7919}`);

test('garden: one plot always gets the same style, a town gets a mix of all', () => {
  assert.deepEqual(gardenStyle('w1', 'villa'), gardenStyle('w1', 'villa'));
  const n: Record<string, number> = {};
  for (const id of ids) { const f = gardenStyle(id, 'villa').fence; n[f] = (n[f] ?? 0) + 1; }
  for (const k of ['hedge', 'slats', 'hslats', 'bars', 'reed', 'none']) assert.ok(n[k] > 0, k);
  assert.ok(n.hedge > n.reed && n.slats > n.reed);
});

test('garden: hedge faces look outwards, stay near their line and have finite normals', () => {
  const id = ids.find((i) => gardenStyle(i, 'villa').fence === 'hedge')!, { s } = build(id, 'villa');
  let faces = 0;
  for (let i = 0; i < s.layer.length; i += 3) {
    if (s.layer[i] !== 9) continue;
    const p = s.pos.slice(i * 3, i * 3 + 9), n = s.nor.slice(i * 3, i * 3 + 3), u = [p[3] - p[0], p[4] - p[1], p[5] - p[2]], v = [p[6] - p[0], p[7] - p[1], p[8] - p[2]];
    const f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    assert.ok(Math.abs(Math.hypot(...n) - 1) < 1e-6);
    assert.ok(f[0] * n[0] + f[1] * n[1] + f[2] * n[2] > -1e-4, 'winding agrees with the normal');
    for (let k = 0; k < 3; k++) { const y = -p[k * 3 + 2]; assert.ok(y > -0.3 && y < 1.6, `${y}`); assert.ok(p[k * 3 + 1] < 10 + 2.6); }
    faces++;
  }
  assert.ok(faces > 50);
  assert.ok(s.twigs.length > 0 && s.twigs.length % CARD_STRIDE === 0);
  assert.ok(build(id, 'villa', false).s.pos.length < s.pos.length, 'phones get fewer pieces');
});

test('garden: fences and gates are cards, and they stop the player', () => {
  const id = ids.find((i) => gardenStyle(i, 'villa').fence === 'slats')!, { s, solid } = build(id, 'villa');
  const kinds = Array.from({ length: s.cards.length / CARD_STRIDE }, (_, i) => s.cards[i * CARD_STRIDE + 12]);
  assert.equal(kinds.filter((k) => k === CARD.gate).length, 2); assert.ok(kinds.includes(CARD.slats));
  assert.equal(solid.length % 9, 0); assert.ok(solid.length > s.pos.length);
});

test('garden: no hedge inside a house that stands right behind its wall', () => {
  const id = ids.find((i) => gardenStyle(i, 'villa').fence === 'hedge')!, s = new BSoup();
  plotWalls(s, plot(id), () => 0, { kind: 'villa' } as Resolved, [1, 1, 1], { hedge: 9 }, [[-1, 0.4], [31, 0.4], [31, 20], [-1, 20]], true);
  assert.ok(!s.layer.includes(9)); assert.equal(s.twigs.length, 0);
});
