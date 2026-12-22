// Cypress (Cupressus sempervirens, columnar "flame"), Washingtonia robusta (tall slim fan palm) and Phoenix
// canariensis (thick diamond-patterned trunk, big crown of arching pinnate fronds). Seeded.
import { Mesh, rng, v3 } from '../lib/mesh.mjs';

const frame = (dir) => { const a = v3.norm(v3.cross(dir, Math.abs(dir[1]) < 0.95 ? [0, 1, 0] : [1, 0, 0])); return [a, v3.cross(a, dir)]; };

// ---------------- cypress
export const CYPRESS = { height: 10, R: 1.0, cards: { near: 900, phone: 360, far: 90 }, sides: { near: 6, phone: 5, far: 3 }, cardScale: { near: 1, phone: 1.45, far: 2.6 } };
const flame = (t) => (t < 0.08 ? 0.55 + 4 * t : t < 0.35 ? 0.87 + 0.4 * (t - 0.08) : Math.pow((1 - t) / 0.65, 0.75) * 0.98);
export function cypress(lod, cells, seed = 5, P = CYPRESS) {
  const r = rng(seed), m = new Mesh(), H = P.height;
  m.tube([[0, 0, 0], [0, H * 0.3, 0], [0, H * 0.8, 0]], [0.16, 0.11, 0.04], P.sides[lod], cells.bark, { period: 1.6 });
  for (let k = 0; k < P.cards[lod]; k++) {
    const t = Math.pow(r(), 0.85) * 0.97 + 0.03, y = 0.5 + t * (H - 0.5), rad = P.R * flame(t) * Math.sqrt(r.range(0.25, 1));
    const a = r() * Math.PI * 2, p = [Math.cos(a) * rad, y, Math.sin(a) * rad];
    const out = v3.norm([Math.cos(a), 0.35, Math.sin(a)]);
    const n = v3.norm(v3.add(out, [r.gauss() * 0.3, r.gauss() * 0.2, r.gauss() * 0.3]));
    const [ax] = frame(n), ay = v3.norm(v3.add([0, 1, 0], v3.mul(out, -0.2)));
    const ax2 = v3.norm(v3.cross(ay, n));
    const s = 0.6 * P.cardScale[lod] * r.range(0.8, 1.2) * (0.6 + 0.4 * flame(t));
    const cell = rad < P.R * flame(t) * 0.55 ? cells.leaf[2] : (a > 2.2 && a < 4.5) ? cells.leaf[1] : cells.leaf[0];
    m.card(p, ax2, ay, s * 0.8, s * 1.3, cell, out);
    void ax;
  }
  return m;
}

// ---------------- palms
export const WASHINGTONIA = { height: 12, trunkR: [0.3, 0.19, 0.15], fronds: { near: 38, phone: 30, far: 22 }, skirt: { near: 34, phone: 16, far: 8 }, petiole: 1.0, blade: { near: 1.4, phone: 1.5, far: 1.65 }, rows: { near: [0, 0.3, 0.62, 1], phone: [0, 0.5, 1], far: [0, 1] }, sides: { near: 9, phone: 7, far: 4 } };
export const CANARY = { height: 6, trunkR: [0.5, 0.42, 0.44], fronds: { near: 68, phone: 40, far: 22 }, frondLen: 3.6, sides: { near: 12, phone: 8, far: 5 }, segs: { near: 6, phone: 4, far: 3 } };

export function washingtonia(lod, cells, seed = 9, P = WASHINGTONIA) {
  const r = rng(seed), m = new Mesh(), H = P.height, top = H - 1.75;
  const bend = [r.gauss() * 0.25, 0, r.gauss() * 0.25];
  const pts = [], rad = [];
  for (let i = 0; i <= 6; i++) { const t = i / 6; pts.push([bend[0] * Math.sin(t * Math.PI * 0.8), t * top, bend[2] * Math.sin(t * Math.PI * 0.8)]); rad.push(t < 0.1 ? P.trunkR[0] - (P.trunkR[0] - P.trunkR[1]) * t * 10 : P.trunkR[1] - (P.trunkR[1] - P.trunkR[2]) * (t - 0.1) / 0.9); }
  m.tube(pts, rad, P.sides[lod], cells.trunk, { period: 3 });
  const crown = pts[6], ns = P.skirt[lod], nf = P.fronds[lod];
  // Skirt: dry leaves folded down against the trunk, wide under the green head and narrowing below it.
  for (let k = 0; k < ns; k++) {
    const t = (k + 0.5) / ns, a = k * 2.399 + r.gauss() * 0.15, out = [Math.cos(a), 0, Math.sin(a)], L = r.range(0.75, 1.05) * (1 - 0.2 * t);
    const from = v3.add([crown[0], crown[1] + 0.1 - 1.15 * t, crown[2]], v3.mul(out, 0.14)), down = v3.norm(v3.add([0, -1, 0], v3.mul(out, 0.5 - 0.36 * t)));
    const i0 = m.idx.length;
    m.card(v3.add(from, v3.mul(down, L / 2)), v3.norm(v3.cross(down, out)), down, lod === 'far' ? 0.5 : 0.36, L / 2, cells.dead, v3.norm(v3.add(out, [0, 0.25, 0])), out);
    if (lod !== 'near') continue;
    m.backSide(i0);
  }
  // Round head: leaves spread evenly over a ball (golden angle), each a stalk with a folded fan whose tips droop.
  const W = P.blade[lod], rows = P.rows[lod], HUB = 0.3;
  for (let k = 0; k < nf; k++) {
    const t = (k + 0.5) / nf, sin = 0.97 - 1.5 * t, el = Math.asin(sin) + r.gauss() * 0.06, a = k * 2.399 + r.gauss() * 0.12;
    const dir = [Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)], lat = [-Math.sin(a), 0, Math.cos(a)];
    const base = v3.add(crown, [0, 0.25 + 0.2 * sin, 0]), tip = v3.add(base, v3.mul(dir, P.petiole * r.range(0.85, 1.1) * (0.35 + 0.65 * Math.min(1, t * 2.5))));
    if (lod === 'near') m.tube([base, tip], [0.03, 0.018], 3, cells.trunk, { period: 3 });
    // The blade leans down from its stalk, so from the street one looks at open fans.
    const pitch = 0.2 + 0.4 * Math.cos(el) + r.gauss() * 0.12, up0 = v3.norm(v3.cross(lat, dir)), up = up0[1] < 0 ? v3.mul(up0, -1) : up0;
    const f = v3.norm(v3.add(v3.mul(dir, Math.cos(pitch)), v3.mul(up, -Math.sin(pitch)))), n = v3.norm(v3.add(v3.mul(dir, Math.sin(pitch)), v3.mul(up, Math.cos(pitch))));
    const roll = r.gauss() * 0.3, ax = v3.norm(v3.add(lat, v3.mul(n, roll))), size = W * r.range(0.88, 1.08);
    const cell = sin < -0.05 ? cells.leaf[1] : cells.leaf[0], i0 = m.idx.length, V = [];
    for (const v of rows) for (const u of [0, 0.5, 1]) {
      const x = (u - 0.5) * size, y = (v - HUB) * size, d = Math.hypot(x, y) / size, z = 0.32 * Math.abs(x) - 0.45 * size * Math.max(0, d - 0.3) ** 1.5;
      const p = v3.add(tip, v3.add(v3.mul(ax, x), v3.add(v3.mul(f, y), v3.mul(n, z))));
      V.push(m.vert(p, v3.norm(v3.add(v3.sub(p, crown), [0, 0.5, 0])), [cell.u0 + (cell.u1 - cell.u0) * u, cell.v0 + (cell.v1 - cell.v0) * v]));
    }
    for (let q = 0; q < rows.length - 1; q++) for (const c of [0, 1]) { const b = q * 3 + c; m.quadFacing(V[b], V[b + 1], V[b + 4], V[b + 3], n); }
    m.backSide(i0);
  }
  return m;
}

export function canary(lod, cells, seed = 13, P = CANARY) {
  const r = rng(seed), m = new Mesh(), H = P.height, top = H * 0.45;
  m.tube([[0, 0, 0], [0, 0.4, 0], [0, top * 0.5, 0], [0, top, 0]], [P.trunkR[0] * 1.15, P.trunkR[0], P.trunkR[1], P.trunkR[2]], P.sides[lod], cells.trunk, { period: 1.4 });
  // the "pineapple" of leaf bases under the crown
  m.lathe([[P.trunkR[2], 0], [0.62, 0.35], [0.6, 0.7], [0.35, 1.0], [0.05, 1.1]], P.sides[lod], cells.trunk, [0, top, 0]);
  const crown = [0, top + 0.8, 0];
  for (let k = 0; k < P.fronds[lod]; k++) {
    const a = k * 2.399 + r.gauss() * 0.1, el = r.range(-0.35, 1.2);
    let dir = v3.norm([Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)]);
    const L = P.frondLen * r.range(0.85, 1.1), n = P.segs[lod], seg = L / n;
    const [lat0] = frame(dir); const lat = v3.norm([lat0[0], 0, lat0[2]]);
    let p = v3.add(crown, v3.mul(dir, 0.3)); const spine = [p];
    for (let i = 0; i < n; i++) { dir = v3.norm(v3.add(dir, [0, -0.13 - 0.06 * i / n, 0])); p = v3.add(p, v3.mul(dir, seg)); spine.push(p); }
    const cell = el < 0.1 ? cells.leaf[1] : cells.leaf[0];
    // two ribbons in a V (leaflets rise from the rachis)
    const i0 = m.idx.length;
    for (const s of [-1, 1]) {
      const vi = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n, w = 0.7 * Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.95)) ** 0.6, tan = v3.norm(v3.sub(spine[Math.min(n, i + 1)], spine[Math.max(0, i - 1)]));
        const upv = v3.norm(v3.cross(lat, tan)), off = v3.norm(v3.add(v3.mul(lat, s), v3.mul(upv, 0.55 * (upv[1] < 0 ? -1 : 1))));
        const u0 = (cell.u0 + cell.u1) / 2, uu = u0 + s * (cell.u1 - cell.u0) / 2 * 0.98, v = cell.v0 + (cell.v1 - cell.v0) * t;
        const hz = v3.norm([tan[0], 0, tan[2]]), nrm = v3.norm(v3.add(hz, [0, 0.8, 0]));
        vi.push([m.vert(spine[i], nrm, [u0, v]), m.vert(v3.add(spine[i], v3.mul(off, w)), nrm, [uu, v])]);
      }
      const F = v3.add(v3.norm([dir[0], 0, dir[2]]), [0, -0.7, 0]);
      for (let i = 0; i < n; i++) m.quadFacing(vi[i][0], vi[i][1], vi[i + 1][1], vi[i + 1][0], F);
    }
    if (lod !== 'far') m.backSide(i0);
  }
  return m;
}
