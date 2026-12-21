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
export const WASHINGTONIA = { height: 12, trunkR: [0.3, 0.2, 0.15], fronds: { near: 26, phone: 18, far: 16 }, skirt: { near: 26, phone: 14, far: 6 }, frondLen: 1.1, fan: 1.35, sides: { near: 9, phone: 7, far: 4 } };
export const CANARY = { height: 6, trunkR: [0.5, 0.42, 0.44], fronds: { near: 68, phone: 40, far: 22 }, frondLen: 3.6, sides: { near: 12, phone: 8, far: 5 }, segs: { near: 6, phone: 4, far: 3 } };

export function washingtonia(lod, cells, seed = 9, P = WASHINGTONIA) {
  const r = rng(seed), m = new Mesh(), H = P.height, top = H - 1.1;
  const bend = [r.gauss() * 0.25, 0, r.gauss() * 0.25];
  const pts = [], rad = [];
  for (let i = 0; i <= 6; i++) { const t = i / 6; pts.push([bend[0] * Math.sin(t * Math.PI * 0.8), t * top, bend[2] * Math.sin(t * Math.PI * 0.8)]); rad.push(t < 0.1 ? P.trunkR[0] - (P.trunkR[0] - P.trunkR[1]) * t * 10 : P.trunkR[1] - (P.trunkR[1] - P.trunkR[2]) * (t - 0.1) / 0.9); }
  m.tube(pts, rad, P.sides[lod], cells.trunk, { period: 3 });
  const crown = pts[6];
  // skirt of dead fronds hanging against the trunk below the crown
  for (let k = 0; k < P.skirt[lod]; k++) {
    const a = r() * Math.PI * 2, y = top - r.range(0.1, 1.6), out = [Math.cos(a), 0, Math.sin(a)];
    const c = v3.add([crown[0], y, crown[2]], v3.mul(out, 0.28));
    const down = v3.norm(v3.add([0, -1, 0], v3.mul(out, 0.18)));
    const side = v3.norm(v3.cross(down, out));
    m.card(v3.add(c, v3.mul(down, 0.5)), side, down, 0.5, 0.55, cells.dead, out, out);
  }
  // living fan fronds: petiole + fan folded in a V (two cards)
  for (let k = 0; k < P.fronds[lod]; k++) {
    const a = (k / P.fronds[lod]) * Math.PI * 2 + r.gauss() * 0.2, el = r.range(-0.5, 1.05);
    const dir = v3.norm([Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)]);
    const base = v3.add(crown, [0, r.range(0, 0.4), 0]), tip = v3.add(base, v3.mul(dir, P.frondLen));
    if (lod !== 'far') m.tube([base, tip], [0.035, 0.02], 3, cells.trunk, { period: 3 });
    const fdir = v3.norm(v3.add(dir, [0, -0.35, 0])), [lat] = frame(fdir), up = v3.norm(v3.cross(lat, fdir));
    const cell = el < 0 ? cells.leaf[1] : cells.leaf[0];
    const i0 = m.idx.length;
    for (const s of [-1, 1]) {
      const ax = v3.norm(v3.add(lat, v3.mul(up, 0.45 * s)));
      const half = v3.add(tip, v3.mul(ax, s * P.fan * 0.5));
      const hz = v3.norm([dir[0], 0, dir[2]]);
      m.card(v3.add(half, v3.mul(fdir, P.fan * 0.5)), v3.mul(ax, 1), fdir, P.fan * 0.5, P.fan * 0.55, s < 0 ? { ...cell, u1: (cell.u0 + cell.u1) / 2 } : { ...cell, u0: (cell.u0 + cell.u1) / 2 }, v3.norm(v3.add(hz, [0, 0.7, 0])), v3.add(hz, [0, -0.6, 0]));
    }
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
