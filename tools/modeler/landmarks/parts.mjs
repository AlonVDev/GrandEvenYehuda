// Landmark parts: reusable small models placed per building (manifest `landmarks`). One 512 atlas for all parts:
// quadrant 0 Israeli flag, 1 council flag, 2 colour palette, 3 chain-link mesh (alpha). Metres, Y up, base at the
// origin; +X along the facade, +Z out of the facade (toward the street) unless noted.
import { Mesh, v3 } from '../lib/mesh.mjs';

export const PAL = ['#2f4a3a', '#9aa0a3', '#e8e8e4', '#8a5a34', '#6e4a2c', '#f3f1ea', '#c8a040', '#fff4d6', '#3a3f3c', '#a8a49a', '#d8d4c8', '#5a5a52'];
export const PN = { green: 0, galv: 1, white: 2, wood: 3, woodDark: 4, paint: 5, brass: 6, bulb: 7, dark: 8, fibre: 9, cream: 10, batten: 11 };
const q = (i) => ({ u0: (i % 2) / 2 + 0.003, v0: Math.floor(i / 2) / 2 + 0.003, u1: (i % 2) / 2 + 0.497, v1: Math.floor(i / 2) / 2 + 0.497 });
/** Atlas cells: flag(0|1), chain link, palette colour by name. */
export const CELL = {
  flag: (k) => q(k), chain: q(3),
  pal: (name) => { const i = PN[name], n = 4, c = q(2), w = (c.u1 - c.u0) / n, h = (c.v1 - c.v0) / n, x = i % n, y = Math.floor(i / n); return { u0: c.u0 + (x + 0.3) * w, v0: c.v0 + (y + 0.3) * h, u1: c.u0 + (x + 0.7) * w, v1: c.v0 + (y + 0.7) * h }; },
};
export const LOD = { near: { s: 10, d: true }, phone: { s: 6, d: false } };

/** Waving cloth flag (1.2 x 0.87 m, Israeli proportions 11:8) on the pole's +X side. */
function flag(m, L, k, top, W = 1.2) {
  const H = W * 8 / 11, nx = L.d ? 8 : 4, ny = L.d ? 3 : 1, c = CELL.flag(k), id = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const u = i / nx, v = j / ny, z = 0.09 * Math.sin(u * 5.5) * u, dz = 0.09 * 5.5 * Math.cos(u * 5.5) * u / W;
    id.push(m.vert([0.04 + u * W, top - v * H, z], v3.norm([-dz, 0, 1]), [c.u0 + (c.u1 - c.u0) * u, c.v0 + (c.v1 - c.v0) * v]));
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = id[j * (nx + 1) + i]; m.quad(a, a + nx + 1, a + nx + 2, a + 1); }
}
/** Flagpole with flag k (0 Israel, 1 council). H: 3.2 m roof pole or 8 m ground pole. */
export function flagpole(L, k, H) {
  const m = new Mesh();
  m.tube([[0, 0, 0], [0, H, 0]], [H > 5 ? 0.05 : 0.025, H > 5 ? 0.03 : 0.018], L.s - 2 || 4, CELL.pal('galv'), { period: 100 });
  m.lathe([[0, H], [0.05, H + 0.02], [0.04, H + 0.08], [0, H + 0.1]], 6, CELL.pal('brass'));
  if (H > 5) m.lathe([[0, 0], [0.25, 0], [0.25, 0.3], [0.12, 0.35], [0, 0.35]], 8, CELL.pal('cream'));
  flag(m, L, k, H - 0.08, H > 5 ? 1.5 : 1.0);
  return m;
}
/** Crest disc on a short stand (council roof box, council photo 1): 1.2 m disc facing +Z. */
export function crestDisc(L) {
  const m = new Mesh(), s = L.d ? 20 : 10;
  m.tube([[0, 0, -0.05], [0, 0.9, -0.05]], [0.03, 0.03], 5, CELL.pal('galv'), { period: 100 });
  const d = new Mesh(); d.lathe([[0, -0.03], [0.6, -0.03], [0.6, 0.03], [0.5, 0.035], [0, 0.035]], s, CELL.pal('cream'));
  for (let i = 0; i < d.pos.length; i += 3) { const y = d.pos[i + 1]; d.pos[i + 1] = 1.4 - d.pos[i + 2]; d.pos[i + 2] = y; const ny = d.nrm[i + 1]; d.nrm[i + 1] = -d.nrm[i + 2]; d.nrm[i + 2] = ny; }
  m.append(d);
  const r = new Mesh(); r.lathe([[0.5, 0.036], [0.6, 0.036], [0.6, 0.04], [0.5, 0.04]], s, CELL.pal('green'));
  for (let i = 0; i < r.pos.length; i += 3) { const y = r.pos[i + 1]; r.pos[i + 1] = 1.4 - r.pos[i + 2]; r.pos[i + 2] = y; const ny = r.nrm[i + 1]; r.nrm[i + 1] = -r.nrm[i + 2]; r.nrm[i + 2] = ny; }
  m.append(r);
  return m;
}
/** Slim roof antenna mast with two cross bars, 4 m. */
export function antenna(L) {
  const m = new Mesh();
  m.tube([[0, 0, 0], [0, 4, 0]], [0.025, 0.012], L.d ? 5 : 3, CELL.pal('galv'), { period: 100 });
  for (const y of L.d ? [2.8, 3.5] : [3.2]) m.tube([[-0.35, y, 0], [0.35, y, 0]], [0.008, 0.008], 3, CELL.pal('galv'), { period: 100 });
  return m;
}
/** Wooden pergola, 3 x 3 m, 2.5 m high: 4 posts, 2 beams, rafters (council photo 1, right of the entrance). */
export function pergolaWood(L) {
  const m = new Mesh(), W = 1.5, D = 1.5, H = 2.5;
  for (const x of [-W, W]) for (const z of [-D, D]) m.box([x - 0.07, 0, z - 0.07], [x + 0.07, H, z + 0.07], CELL.pal('woodDark'));
  for (const z of [-D, D]) m.box([-W - 0.3, H, z - 0.06], [W + 0.3, H + 0.2, z + 0.06], CELL.pal('wood'));
  const n = L.d ? 9 : 5;
  for (let i = 0; i < n; i++) { const x = -W - 0.2 + i * (2 * W + 0.4) / (n - 1); m.box([x - 0.04, H + 0.2, -D - 0.3], [x + 0.04, H + 0.32, D + 0.3], CELL.pal('wood')); }
  return m;
}
/** White slatted metal pergola, 5 x 3 m, sloping 2.6 -> 2.3 m (synagogue photo 1, left foreground). */
export function pergolaSlatted(L) {
  const m = new Mesh(), W = 2.5, D = 1.5;
  for (const x of [-W, W]) for (const z of [-D, D]) m.box([x - 0.05, 0, z - 0.05], [x + 0.05, z < 0 ? 2.6 : 2.3, z + 0.05], CELL.pal('white'));
  const n = L.d ? 14 : 6;
  for (let i = 0; i < n; i++) {
    const x = -W + i * (2 * W) / (n - 1);
    const a = [x, 2.62, -D - 0.2], b = [x, 2.32, D + 0.2];
    m.tube([a, b], [0.045, 0.045], 4, CELL.pal('white'), { period: 100 });
  }
  for (const z of [-D, D]) m.box([-W - 0.1, (z < 0 ? 2.55 : 2.25), z - 0.04], [W + 0.1, (z < 0 ? 2.62 : 2.32), z + 0.04], CELL.pal('white'));
  return m;
}
/** Large Hanukkah menorah statue: central stem, 4 nested semicircular arms each side, 9 lamp holders with bulbs,
 *  galvanised wire look (synagogue photo 1). 5.5 m, arms in the XY plane. Returns heads (bulb positions). */
export function menorah(L) {
  const m = new Mesh(), top = 5.2, s = L.d ? 5 : 3, heads = [];
  m.lathe([[0, 0], [0.4, 0], [0.4, 0.4], [0.15, 0.5], [0, 0.5]], 8, CELL.pal('cream'));
  m.tube([[0, 0.5, 0], [0, top, 0]], [0.06, 0.045], s + 1, CELL.pal('galv'), { period: 100 });
  const rs = [0.55, 1.05, 1.55, 2.05], yc = top - 2.1;
  for (const r of rs) {
    const n = L.d ? 14 : 8, pts = [];
    for (let i = 0; i <= n; i++) { const a = Math.PI + (i / n) * Math.PI; pts.push([Math.cos(a) * r, yc + Math.sin(a) * r * 0.95, 0]); }
    pts.unshift([-r, top, 0]); pts.push([r, top, 0]);
    m.tube(pts, pts.map(() => 0.03), s, CELL.pal('galv'), { period: 100 });
    for (const x of [-r, r]) heads.push([x, top + 0.15, 0]);
  }
  heads.push([0, top + 0.15, 0]);
  m.tube([[-2.1, top, 0], [2.1, top, 0]], [0.025, 0.025], s, CELL.pal('galv'), { period: 100 });
  for (const [x, y] of heads) { m.lathe([[0, y - 0.15], [0.05, y - 0.15], [0.05, y - 0.05], [0, y - 0.05]], 5, CELL.pal('galv')); m.lathe([[0, y - 0.05], [0.06, y], [0.05, y + 0.07], [0, y + 0.1]], L.d ? 6 : 4, CELL.pal('bulb')); }
  return { mesh: m, heads };
}
/** Guard house eave: wooden battens with fibre-cement sheets hanging off one wall (2021 photos), 6.5 x 1.6 m,
 *  sloping down along +Z from y 0 to -0.6 (attach at the roof slab edge). */
export function eave(L) {
  const m = new Mesh(), W = 3.25;
  for (const x of [-W + 0.2, 0, W - 0.2]) m.tube([[x, 0, 0], [x, -0.6, 1.6]], [0.035, 0.035], 4, CELL.pal('batten'), { period: 100 });
  const n = L.d ? 4 : 2;
  for (let i = 0; i < n; i++) {
    const x0 = -W + i * (2 * W / n) + 0.05, x1 = x0 + 2 * W / n - 0.15, sag = (i % 2 ? 0.12 : 0.04);
    const a = m.vert([x0, 0.04, 0], [0, 0.94, 0.35], [0, 0]), b = m.vert([x1, 0.04, 0], [0, 0.94, 0.35], [0, 0]), c = m.vert([x1, -0.56 - sag, 1.6], [0, 0.94, 0.35], [0, 0]), d = m.vert([x0, -0.56, 1.6], [0, 0.94, 0.35], [0, 0]);
    const cell = CELL.pal('fibre'); for (const k of [a, b, c, d]) { m.uv[k * 2] = (cell.u0 + cell.u1) / 2; m.uv[k * 2 + 1] = (cell.v0 + cell.v1) / 2; }
    m.quad(a, d, c, b);
  }
  return m;
}
/** Sagging chain-link fence section, 2.5 m along X, 1.0 m high: two posts, a top wire and an alpha mesh card. */
export function chainLink(L) {
  const m = new Mesh();
  for (const x of [-1.25, 1.25]) m.tube([[x, 0, 0], [x, 1.05, 0]], [0.025, 0.025], L.d ? 5 : 3, CELL.pal('galv'), { period: 100 });
  const n = L.d ? 6 : 2, c = CELL.chain, id = [];
  for (let i = 0; i <= n; i++) { const u = i / n, x = -1.25 + 2.5 * u, sag = 0.12 * Math.sin(Math.PI * u); for (const [y, v] of [[0.05, 1], [1.0 - sag, 0]]) id.push(m.vert([x, y, 0], [0, 0, 1], [c.u0 + (c.u1 - c.u0) * u, c.v0 + (c.v1 - c.v0) * v])); }
  for (let i = 0; i < n; i++) m.quad(id[i * 2], id[i * 2 + 2], id[i * 2 + 3], id[i * 2 + 1]);
  return m;
}
