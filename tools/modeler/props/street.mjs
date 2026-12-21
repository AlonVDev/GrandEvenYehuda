// Street furniture, built by script with one shared colour palette (one material per model).
// Frame: metres, Y up, base at the origin; lamps: arm toward +X (manifest `front: "x+"`, `heads`);
// other props face +Z (the open/front side). Look references are noted per model.
import { Mesh, v3 } from '../lib/mesh.mjs';

export const PALETTE = {
  green: '#2f4a3a', greenDark: '#24382c', glass: '#e9e2c8', darkMetal: '#3a3f3c', lamp: '#fff4d6',
  galv: '#9aa0a3', galvDark: '#7d8386', black: '#1c1d1e', red: '#8a1a14', amber: '#a8701a', go: '#1f7a4a',
  yellow: '#e0b81c', roof: '#c4502e', panel: '#9fb4bf', wood: '#8a5a34', bin: '#2e6b3a', white: '#e8e8e4',
  blue: '#1f4fa0', concrete: '#b0aca4', rubber: '#2a2a2a', woodGrey: '#8a8074',
};
export const KEYS = Object.keys(PALETTE);

/** Detail level per LOD: sides of round parts, curve steps, whether small details are kept. */
export const LOD = { near: { s: 12, c: 14, d: true }, phone: { s: 8, c: 9, d: true }, far: { s: 5, c: 5, d: false } };

const cyl = (m, c, x, y0, y1, r0, r1, z, sides) => m.lathe([[0, y0], [r0, y0], [r1 ?? r0, y1], [0, y1]], sides, c, [x, 0, z]);
const bezier = (c0, c1, c2, c3, n) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t; return v3.add(v3.add(v3.mul(c0, u * u * u), v3.mul(c1, 3 * u * u * t)), v3.add(v3.mul(c2, 3 * u * t * t), v3.mul(c3, t * t * t))); });

/** Dark-green curved single-arm light ("gooseneck"): Hadassim road and residential streets (street_features.json,
 *  KartaView 2622791529 and others, 2025). ~6.8 m. */
export function gooseneck(lod, C) {
  const m = new Mesh(), L = LOD[lod], H = 6.2, R0 = 0.085, R1 = 0.055;
  m.lathe([[0, 0], [0.2, 0], [0.2, 0.04], [0.13, 0.08], [0.115, 0.09], [0.115, 0.55], [0.13, 0.6], [0.1, 0.66], [R0, 0.7]], Math.max(6, L.s), C('green'));
  const pole = [[0, 0.7, 0], [0, H, 0]], arm = bezier([0, H, 0], [0, H + 0.66, 0], [0.74, H + 0.63, 0], [1.35, H + 0.3, 0], L.c).slice(1);
  m.tube([...pole, ...arm], [R0, R1, ...arm.map((_, i) => R1 - (R1 - 0.035) * (i + 1) / arm.length)], L.s, C('green'), { period: 100 });
  if (L.d) for (const y of [2.6, H - 0.1]) m.lathe([[R0 * 0.9, y - 0.03], [R0 + 0.015, y - 0.015], [R0 + 0.015, y + 0.015], [R0 * 0.9, y + 0.03]], L.s, C('greenDark'));
  const hx = 1.4, hy = H + 0.28;
  m.lathe([[0.03, 0.12], [0.05, 0.1], [0.12, 0.06], [0.22, -0.02], [0.27, -0.1], [0.28, -0.13]], L.s + 4, C('green'), [hx, hy, 0], { flip: true });
  m.lathe([[0.27, -0.13], [0.23, -0.17], [0.14, -0.2], [0.0, -0.21]], L.s + 4, C('glass'), [hx, hy, 0], { flip: true });
  return { mesh: m, heads: [[hx, hy - 0.18, 0]] };
}

/** Plain galvanised pole, straight arm rising slightly, flat "cobra head" luminaire: main roads (KartaView). */
function galvArm(m, L, C, H, dir) {
  const a0 = [0, H - 0.25, 0], a1 = [dir * 1.9, H + 0.05, 0];
  m.tube([a0, v3.lerp(a0, a1, 0.5), a1], [0.04, 0.035, 0.03], Math.max(4, L.s - 4), C('galv'), { period: 100 });
  // luminaire: flattened lathe (ellipsoid-ish), long axis along X
  const h = new Mesh();
  h.lathe([[0, -0.06], [0.16, -0.05], [0.22, 0], [0.18, 0.05], [0, 0.07]], L.s, C('galvDark'));
  if (L.d) h.lathe([[0.15, -0.05], [0.12, -0.07], [0, -0.075]], L.s, C('glass'), [0, 0, 0], { flip: true });
  for (let i = 0; i < h.pos.length; i += 3) { h.pos[i] = h.pos[i] * 1.9 * dir + dir * 2.15; h.pos[i + 1] += H + 0.07; h.pos[i + 2] *= 0.9; }
  m.append(h);
  return [dir * 2.15, H - 0.02, 0];
}
export function galvanised(lod, C, H = 8, arms = 1) {
  const m = new Mesh(), L = LOD[lod];
  m.lathe([[0, 0], [0.17, 0], [0.17, 0.03], [0.1, 0.05]], Math.max(6, L.s), C('galvDark'));
  m.tube([[0, 0.05, 0], [0, H, 0]], [0.1, 0.055], Math.max(6, L.s - 2), C('galv'), { period: 100 });
  const heads = [galvArm(m, L, C, H, 1)];
  if (arms === 2) heads.push(galvArm(m, L, C, H, -1));
  return { mesh: m, heads };
}

/** Signal head: black housing with n round lenses and visors, facing +Z, centred at (x, y, z). */
function signalHead(m, L, C, x, y, z, lenses) {
  const n = lenses.length, h = 0.3 * n + 0.1;
  m.box([x - 0.17, y - h / 2, z - 0.12], [x + 0.17, y + h / 2, z + 0.12], C('black'));
  if (L.d) m.box([x - 0.26, y - h / 2 - 0.04, z - 0.14], [x + 0.26, y + h / 2 + 0.04, z - 0.12], C('yellow')); // back plate edge
  lenses.forEach((col, i) => {
    const cy = y + h / 2 - 0.2 - i * 0.3;
    const lens = new Mesh(); lens.lathe([[0, 0], [0.11, 0], [0.11, 0.01], [0, 0.02]], Math.max(6, L.s), C(col));
    for (let k = 0; k < lens.pos.length; k += 3) { const yy = lens.pos[k + 1]; lens.pos[k + 1] = cy - lens.pos[k + 2]; lens.pos[k + 2] = z + 0.12 + yy; const ny = lens.nrm[k + 1]; lens.nrm[k + 1] = -lens.nrm[k + 2]; lens.nrm[k + 2] = ny; lens.pos[k] += x; }
    m.append(lens);
    if (L.d) m.box([x - 0.13, cy + 0.12, z + 0.12], [x + 0.13, cy + 0.14, z + 0.32], C('black')); // visor
  });
}
/** Traffic signal pole: galvanised with yellow-black bands at the foot, vehicle head at the top. ~4.2 m. */
export function trafficLight(lod, C, H = 4.2, lenses = ['red', 'amber', 'go']) {
  const m = new Mesh(), L = LOD[lod], s = Math.max(6, L.s - 2);
  for (let i = 0; i < (L.d ? 6 : 1); i++) cyl(m, L.d ? C(i % 2 ? 'black' : 'yellow') : C('yellow'), 0, i * 0.2, L.d ? (i + 1) * 0.2 : 1.2, 0.075, 0.075, 0, s);
  cyl(m, C('galv'), 0, 1.2, H - 0.2, 0.07, 0.06, 0, s);
  signalHead(m, L, C, 0, H - 0.2 - (0.3 * lenses.length + 0.1) / 2 + 0.15, 0.2, lenses);
  return { mesh: m, heads: [] };
}
export const pedLight = (lod, C) => trafficLight(lod, C, 2.9, ['red', 'go']);

/** Bus shelter: grey steel frame, curved orange-red roof, back and side panels, bench (KartaView Hadassim
 *  shelter 2025: orange-red roof, bench, timetable panel). 3.6 x 1.5 x 2.6 m, open side +Z. */
export function busShelter(lod, C) {
  const m = new Mesh(), L = LOD[lod], W = 1.8, D = 0.75, H = 2.45;
  for (const x of [-W, W]) for (const z of [-D, D * 0.4]) m.box([x - 0.04, 0, z - 0.04], [x + 0.04, H, z + 0.04], C('galvDark'));
  // roof: curved sheet across the depth, as a ribbon of n segments with thickness
  const n = L.d ? 6 : 3;
  for (let i = 0; i < n; i++) {
    const t0 = i / n, t1 = (i + 1) / n, z0 = -D - 0.1 + t0 * (2 * D + 0.4), z1 = -D - 0.1 + t1 * (2 * D + 0.4);
    const y0 = H + 0.18 * Math.sin(Math.PI * t0), y1 = H + 0.18 * Math.sin(Math.PI * t1);
    const nrm = v3.norm([0, z1 - z0, -(y1 - y0)]);
    const a = m.vert([-W - 0.15, y0, z0], nrm, [0, 0]), b = m.vert([W + 0.15, y0, z0], nrm, [0, 0]), c = m.vert([W + 0.15, y1, z1], nrm, [0, 0]), d = m.vert([-W - 0.15, y1, z1], nrm, [0, 0]);
    const cell = C('roof'); for (const k of [a, b, c, d]) { m.uv[k * 2] = (cell.u0 + cell.u1) / 2; m.uv[k * 2 + 1] = (cell.v0 + cell.v1) / 2; }
    m.quad(a, d, c, b);
  }
  m.box([-W, 0.5, -D - 0.02], [W, H - 0.1, -D + 0.02], C('panel'));            // back panel
  m.box([W - 0.02, 0.5, -D], [W + 0.02, H - 0.1, D * 0.4], C('panel'));          // side panel (right)
  m.box([-W - 0.02, 0.6, -D], [-W + 0.02, 2.1, D * 0.1], C('white'));             // timetable panel (left side)
  m.box([-W + 0.2, 0.42, -D + 0.05], [W - 0.2, 0.47, -D + 0.45], C('galvDark'));  // bench seat
  if (L.d) for (const x of [-W + 0.4, W - 0.4]) m.box([x - 0.03, 0, -D + 0.2], [x + 0.03, 0.42, -D + 0.3], C('galvDark'));
  return { mesh: m, heads: [] };
}

/** Bus stop pole with a blue and white sign plate (no operator logos). 3 m. */
export function busPole(lod, C) {
  const m = new Mesh(), L = LOD[lod];
  cyl(m, C('galv'), 0, 0, 3, 0.04, 0.04, 0, Math.max(5, L.s - 4));
  m.box([0.05, 2.35, -0.02], [0.55, 2.95, 0.02], C('blue'));
  if (L.d) m.box([0.12, 2.45, 0.021], [0.48, 2.65, 0.025], C('white'));
  return { mesh: m, heads: [] };
}

/** Municipal bench: wooden slats (seat and back) on dark steel legs, 1.8 m. */
export function bench(lod, C) {
  const m = new Mesh(), L = LOD[lod], W = 0.9, n = L.d ? 3 : 1;
  for (let i = 0; i < n; i++) { const z0 = -0.22 + i * (0.44 / n); m.box([-W, 0.42, z0 + 0.01], [W, 0.46, z0 + 0.44 / n - 0.01], C('wood')); }
  for (let i = 0; i < (L.d ? 2 : 1); i++) { const y0 = 0.55 + i * 0.17; m.box([-W, y0, -0.27], [W, y0 + (L.d ? 0.12 : 0.3), -0.23], C('wood')); }
  for (const x of [-W + 0.15, W - 0.15]) { m.box([x - 0.03, 0, -0.2], [x + 0.03, 0.42, 0.2], C('darkMetal')); m.box([x - 0.03, 0.42, -0.28], [x + 0.03, 0.9, -0.22], C('darkMetal')); }
  return { mesh: m, heads: [] };
}

/** Green 360 l wheelie bin (council photo 1): tapered body, lid, wheels at the back. 1.1 m. */
export function binGreen(lod, C) {
  const m = new Mesh(), L = LOD[lod];
  // tapered body: lathe with 4 sides = a square frustum
  const b = new Mesh(); b.lathe([[0, 0.05], [0.33, 0.05], [0.44, 1.0], [0, 1.0]], 4, C('bin'));
  for (let i = 0; i < b.pos.length; i += 3) { const x = b.pos[i], z = b.pos[i + 2]; b.pos[i] = (x - z) * 0.707 * 0.95; b.pos[i + 2] = (x + z) * 0.707 * 0.85; const nx = b.nrm[i], nz = b.nrm[i + 2]; b.nrm[i] = (nx - nz) * 0.707; b.nrm[i + 2] = (nx + nz) * 0.707; }
  m.append(b);
  m.box([-0.43, 1.0, -0.42], [0.43, 1.06, 0.4], C('bin'));          // lid
  if (L.d) m.box([-0.3, 0.95, -0.48], [0.3, 1.02, -0.38], C('bin')); // handle
  for (const x of [-0.3, 0.3]) { const w = new Mesh(); w.lathe([[0, -0.03], [0.1, -0.03], [0.1, 0.03], [0, 0.03]], L.d ? 8 : 5, C('rubber')); for (let i = 0; i < w.pos.length; i += 3) { const y = w.pos[i + 1]; w.pos[i + 1] = w.pos[i + 2] + 0.1; w.pos[i + 2] = w.pos[i] - 0.36; w.pos[i] = y + x; const ny = w.nrm[i + 1]; w.nrm[i + 1] = w.nrm[i + 2]; w.nrm[i + 2] = w.nrm[i]; w.nrm[i] = ny; } m.append(w); }
  return { mesh: m, heads: [] };
}

/** Short dark-green bollard with a domed top and a ring (KartaView 2622791559). 0.85 m. */
export function bollard(lod, C) {
  const m = new Mesh(), L = LOD[lod];
  m.lathe([[0, 0], [0.08, 0], [0.075, 0.72], [0.07, 0.78], [0.04, 0.84], [0, 0.85]], Math.max(5, L.s - 2), C('green'));
  if (L.d) m.lathe([[0.076, 0.6], [0.088, 0.61], [0.088, 0.65], [0.076, 0.66]], L.s - 2, C('greenDark'));
  return { mesh: m, heads: [] };
}

/** Dark-green tubular pedestrian railing section, 2 m long (along X), 1 m high (council spec railings). */
export function railing(lod, C) {
  const m = new Mesh(), L = LOD[lod], s = L.d ? 6 : 4;
  for (const x of [-1, 1]) m.tube([[x, 0, 0], [x, 1, 0]], [0.03, 0.03], s, C('green'), { period: 100 });
  for (const y of L.d ? [0.15, 0.55, 1.0] : [1.0]) m.tube([[-1, y, 0], [1, y, 0]], [0.022, 0.022], s, C('green'), { period: 100 });
  if (L.d) for (let i = 1; i < 10; i++) m.tube([[-1 + i * 0.2, 0.15, 0], [-1 + i * 0.2, 1.0, 0]], [0.01, 0.01], 3, C('green'), { period: 100 });
  return { mesh: m, heads: [] };
}

export const PROPS = {
  street_light_single: { make: (l, C) => galvanised(l, C, 8, 1), label: 'Galvanised single-arm street light, 8 m (main roads)', basedOn: 'KartaView 2025 road photos (plain grey poles with a short arm); owner: galvanised on main roads', front: 'x+' },
  street_light_gooseneck: { make: gooseneck, label: 'Dark-green curved single-arm street light ("gooseneck"), 6.8 m (old centre, residential streets)', basedOn: 'data/photos/street_features.json, KartaView 2622791529 and others (2025); owner: old centre and residential streets', front: 'x+' },
  street_light_double: { make: (l, C) => galvanised(l, C, 10, 2), label: 'Galvanised two-arm median light, 10 m', basedOn: 'common Israeli median lights; no local photo yet', front: 'x+' },
  traffic_light: { make: trafficLight, label: 'Traffic signal pole with vehicle head', basedOn: 'KartaView 2545898553 (signal on the Hadassim road); Israeli yellow-black pole foot', front: 'z+' },
  ped_light: { make: pedLight, label: 'Pedestrian signal pole', basedOn: 'Israeli two-lens pedestrian signal', front: 'z+' },
  bus_shelter: { make: busShelter, label: 'Bus shelter with orange-red curved roof and bench', basedOn: 'KartaView 2545898553 (Hadassim shelter, 2025)', front: 'z+' },
  bus_pole: { make: busPole, label: 'Bus stop pole with sign plate (no logos)', basedOn: 'generic Israeli stop pole', front: 'z+' },
  bench: { make: bench, label: 'Municipal bench, wooden slats on steel legs', basedOn: 'generic municipal bench; no local photo yet', front: 'z+' },
  bin_green: { make: binGreen, label: 'Green 360 l wheelie bin', basedOn: 'council photo 1 (Commons 2021)', front: 'z+' },
  bollard: { make: bollard, label: 'Dark-green bollard', basedOn: 'KartaView 2622791559 (dark green short bollards, 2025)', front: 'z+' },
  railing: { make: railing, label: 'Dark-green tubular railing section, 2 m', basedOn: 'council spec w1083211542 (dark green tubular railings)', front: 'z+' },
};
