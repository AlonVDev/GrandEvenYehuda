// Wooden electricity poles. The line runs along X, crossarms along Z, +Z = the road side (lamp arm).
// `wires` = attachment points the game strings cables between (same index on the next pole): kind bundle | mv | lv.
import { Mesh } from '../lib/mesh.mjs';
import { LOD } from './street.mjs';
const tube = (m, C, col, pts, r, s) => m.tube(pts, pts.map(() => r), s, C(col), { period: 100 });
const pole = (m, L, C, H, r0, r1) => { m.tube([[0, 0, 0], [0, H, 0]], [r0, r1], Math.max(5, L.s - 2), C('woodGrey'), { period: 100, cap: true }); };
const insulator = (m, L, C, x, y, z) => m.lathe(L.d ? [[0.015, 0], [0.05, 0.05], [0.03, 0.09], [0.06, 0.13], [0.03, 0.18], [0, 0.2]] : [[0.05, 0], [0.05, 0.18], [0, 0.2]], L.d ? 7 : 4, C('rubber'), [x, y, z]);

/** Plain wooden pole, 8.5 m, one twisted bundle cable on a hook near the top (KartaView 2622791529). */
export function poleBundle(l, C) {
  const m = new Mesh(), L = LOD[l], H = 8.5, y = H - 0.45, z = 0.17;
  pole(m, L, C, H, 0.15, 0.1);
  tube(m, C, 'galvDark', [[0, y + 0.08, 0.08], [0, y + 0.08, z], [0, y, z]], 0.015, 4);
  if (L.d) { m.lathe([[0.112, H - 0.4], [0.122, H - 0.4], [0.122, H - 0.34], [0.112, H - 0.34]], L.s - 2, C('galv')); m.box([-0.1, 1.6, 0.13], [0.1, 1.85, 0.15], C('yellow')); tube(m, C, 'galvDark', [[0.1, 0, 0.1], [0.08, 3, 0.09]], 0.02, 4); }
  return { mesh: m, heads: [], wires: [{ p: [0, y, z], kind: 'bundle' }] };
}

/** Tall pole, 11.5 m: braced crossarm with three insulators, a side rack with four low-voltage wires and a street-lamp
 *  arm below (KartaView 2622791508). */
export function poleMV(l, C) {
  const m = new Mesh(), L = LOD[l], H = 11.5, wires = [];
  pole(m, L, C, H, 0.17, 0.11);
  m.box([-0.05, H - 0.1, -1.05], [0.05, H, 1.05], C('galvDark'));
  for (const s of [-1, 1]) tube(m, C, 'galvDark', [[0, H - 0.75, s * 0.1], [0, H - 0.08, s * 0.75]], 0.025, 4);
  for (const z of [-1, 0, 1]) { insulator(m, L, C, 0, z ? H : H + 0.05, z); wires.push({ p: [0, (z ? H : H + 0.05) + 0.2, z], kind: 'mv' }); }
  m.box([-0.03, 7.75, 0.13], [0.03, 8.95, 0.17], C('galvDark'));
  for (let i = 0; i < 4; i++) { const y = 7.85 + i * 0.33; if (L.d) insulator(m, L, C, 0, y - 0.08, 0.22); wires.push({ p: [0, +(y + 0.02).toFixed(2), 0.27], kind: 'lv' }); }
  tube(m, C, 'galv', [[0, 6.6, 0.12], [0, 7.05, 0.7], [0, 7.2, 1.5]], 0.03, L.d ? 6 : 4);
  m.box([-0.13, 7.15, 1.4], [0.13, 7.27, 2.0], C('galvDark')); m.box([-0.1, 7.12, 1.5], [0.1, 7.15, 1.95], C('glass'));
  if (L.d) m.box([-0.12, 1.8, 0.15], [0.12, 2.1, 0.17], C('yellow'));
  return { mesh: m, heads: [[0, 7.1, 1.75]], wires };
}
export const PROPS = {
  power_pole: { make: poleBundle, label: 'Wooden electricity pole, 8.5 m, one bundle cable', basedOn: 'KartaView 2622791529 (2025)', front: 'z+' },
  power_pole_mv: { make: poleMV, label: 'Tall electricity pole, 11.5 m: crossarm with 3 wires, 4 low-voltage wires, street lamp', basedOn: 'KartaView 2622791508 (2025)', front: 'z+' },
};
