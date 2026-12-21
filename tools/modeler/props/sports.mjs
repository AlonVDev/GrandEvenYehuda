// Sports, playground and field-edge props. Same rules as street.mjs: one shared palette, metres, base at the origin
// (centred on the feet), front +Z. The game's prop material has no alpha, so nets and wires are thin geometry.
import { Mesh, v3 } from '../lib/mesh.mjs';
import { LOD } from './street.mjs';

const tube = (m, C, col, pts, r, s) => m.tube(pts, pts.map(() => r), s, C(col), { period: 100 });
/** Flat double-sided strip from a to b, w wide across `side` (cords, straps). */
function strip(m, C, col, a, b, w, side, n) {
  const c = C(col), uv = [(c.u0 + c.u1) / 2, (c.v0 + c.v1) / 2], o = v3.mul(side, w / 2);
  const i = [v3.sub(a, o), v3.add(a, o), v3.add(b, o), v3.sub(b, o)].map((p) => m.vert(p, n, uv));
  m.quad(...i);
}
/** Box between two z/y positions, tilted in the YZ plane (slide bed, backs): centre line a -> b, half width w, thickness t. */
function slab(m, C, col, a, b, w, t) {
  const d = v3.norm(v3.sub(b, a)), n = v3.norm(v3.cross(d, [1, 0, 0])), c = C(col), uv = [(c.u0 + c.u1) / 2, (c.v0 + c.v1) / 2];
  const P = (e, x, k) => v3.add(v3.add(e, [x * w, 0, 0]), v3.mul(n, k * t / 2));
  const face = (q, nn) => { const i = q.map((p) => m.vert(p, nn, uv)); m.quadFacing(...i, nn); };
  for (const k of [1, -1]) face([P(a, -1, k), P(a, 1, k), P(b, 1, k), P(b, -1, k)], v3.mul(n, k));
  for (const x of [1, -1]) face([P(a, x, -1), P(a, x, 1), P(b, x, 1), P(b, x, -1)], [x, 0, 0]);
  face([P(b, -1, -1), P(b, 1, -1), P(b, 1, 1), P(b, -1, 1)], d); face([P(a, -1, -1), P(a, 1, -1), P(a, 1, 1), P(a, -1, 1)], v3.mul(d, -1));
}

/** Small-sided football goal 3 x 2 m, white, net sloping back 1 m. */
export function goal(l, C) {
  const m = new Mesh(), L = LOD[l], W = 1.5, H = 2, D = 1, z = D / 2, s = Math.max(4, L.s - 4), T = 0.4;
  tube(m, C, 'white', [[-W, 0, z], [-W, H, z]], 0.05, s); tube(m, C, 'white', [[W, 0, z], [W, H, z]], 0.05, s); tube(m, C, 'white', [[-W - 0.05, H - 0.05, z], [W + 0.05, H - 0.05, z]], 0.05, s);
  tube(m, C, 'white', [[-W, 0.03, z], [-W, 0.03, -z], [W, 0.03, -z], [W, 0.03, z]], 0.03, 4);
  for (const x of [-W, W]) tube(m, C, 'white', [[x, H - 0.05, z], [x, H - 0.05, z - T], [x, 0.03, -z]], 0.02, 4);
  const g = l === 'near' ? 0.2 : l === 'phone' ? 0.3 : 0.5, w = l === 'near' ? 0.012 : l === 'phone' ? 0.016 : 0.025;
  const top = [H - 0.05, z - T], bn = v3.norm([0, D - T, -H]); // back panel runs top -> foot
  const nx = Math.round(2 * W / g), ny = Math.round(H / g);
  for (let i = 0; i <= nx; i++) { const x = -W + 2 * W * i / nx; strip(m, C, 'white', [x, top[0], top[1]], [x, 0.03, -z], w, [1, 0, 0], bn); strip(m, C, 'white', [x, H - 0.05, z], [x, top[0], top[1]], w, [1, 0, 0], [0, 1, 0]); }
  for (let j = 0; j < ny; j++) {
    const t = j / ny, y = top[0] + (0.03 - top[0]) * t, zb = top[1] + (-z - top[1]) * t;
    strip(m, C, 'white', [-W, y, zb], [W, y, zb], w, v3.norm([0, H, D - T]), bn);
    for (const x of [-W, W]) strip(m, C, 'white', [x, y, zb], [x, y, z], w, [0, 1, 0], [Math.sign(x), 0, 0]);
  }
  const ns = Math.round(D / g);
  for (const x of [-W, W]) for (let i = 1; i < ns; i++) { const zz = -z + D * i / ns, y = zz > top[1] ? top[0] : top[0] * (zz + z) / (D - T); strip(m, C, 'white', [x, 0.03, zz], [x, y, zz], w, [0, 0, 1], [Math.sign(x), 0, 0]); }
  return { mesh: m, heads: [] };
}

/** Basketball hoop: galvanised post, arm, white board with a red box, rim at 3.05 m toward +Z. */
export function hoop(l, C) {
  const m = new Mesh(), L = LOD[l], s = L.s, Z = 1.2;
  tube(m, C, 'galv', [[0, 0, 0], [0, 2.7, 0], [0, 3.3, Z - 0.05]], 0.07, Math.max(5, s - 4));
  if (L.d) { tube(m, C, 'galv', [[0, 2.4, 0], [0, 2.95, Z - 0.05]], 0.035, 5); m.box([-0.2, 0, -0.2], [0.2, 0.03, 0.2], C('galvDark')); }
  m.box([-0.9, 2.9, Z - 0.03], [0.9, 3.95, Z + 0.02], C('white'));
  const f = Z + 0.025, R = 0.23, rz = Z + 0.17 + R;
  for (const [a, b] of [[[-0.3, 3.05], [-0.25, 3.5]], [[0.25, 3.05], [0.3, 3.5]], [[-0.25, 3.45], [0.25, 3.5]], [[-0.25, 3.05], [0.25, 3.1]]]) m.box([a[0], a[1], Z], [b[0], b[1], f], C('red'));
  const n = l === 'far' ? 8 : s + 2, ring = Array.from({ length: n + 1 }, (_, i) => { const a = i / n * Math.PI * 2; return [Math.cos(a) * R, 3.05, rz + Math.sin(a) * R]; });
  tube(m, C, 'roof', ring, 0.012, l === 'far' ? 3 : 4); m.box([-0.06, 3.02, Z], [0.06, 3.07, Z + 0.18], C('roof'));
  const k = l === 'near' ? 12 : l === 'phone' ? 8 : 0;
  for (let i = 0; i < k; i++) for (const d of [1, -1]) { const p = (t, r, y) => { const a = t / k * Math.PI * 2; return [Math.cos(a) * r, y, rz + Math.sin(a) * r]; }; const a = p(i, R, 3.05), b = p(i + d, 0.17, 2.82), c = p(i + 2 * d, 0.12, 2.6); for (const [u, v] of [[a, b], [b, c]]) { const o = v3.norm([u[0], 0, u[2] - rz]); strip(m, C, 'white', u, v, 0.012, v3.norm(v3.cross(o, v3.sub(v, u))), o); } }
  return { mesh: m, heads: [] };
}

/** Pool ladder handrails above the deck (steel): the feet stand on the edge, the rails bend down on the +Z (water) side. */
export function ladder(l, C) {
  const m = new Mesh(), s = LOD[l].d ? 7 : 4, n = l === 'near' ? 8 : l === 'phone' ? 5 : 3;
  for (const x of [-0.25, 0.25]) {
    const arc = Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI * (1 - i / n); return [x, 0.6 + Math.sin(a) * 0.3, Math.cos(a) * 0.3]; });
    tube(m, C, 'galv', [[x, 0, -0.3], ...arc, [x, 0, 0.3]], 0.02, s);
    if (LOD[l].d) m.lathe([[0, 0], [0.05, 0], [0.05, 0.02], [0, 0.02]], 8, C('galvDark'), [x, 0, -0.3]);
  }
  m.box([-0.25, 0.02, 0.26], [0.25, 0.05, 0.34], C('galvDark'));
  return { mesh: m, heads: [] };
}

/** Play tower with a slide: platform at 1.5 m, roof, ladder at the back, slide toward +Z. ~1.3 x 4 m, 3.2 m. */
export function slide(l, C) {
  const m = new Mesh(), L = LOD[l], H = 1.5, a = 0.6, z0 = -1.5, s = L.d ? 6 : 4; // tower centre z0
  for (const x of [-a, a]) for (const z of [z0 - a, z0 + a]) tube(m, C, 'blue', [[x, 0, z], [x, 2.6, z]], 0.05, s);
  m.box([-a, H - 0.08, z0 - a], [a, H, z0 + a], C('wood'));
  for (const x of [-a, a]) m.box([x - 0.02, H + 0.12, z0 - a + 0.05], [x + 0.02, H + 0.75, z0 + a - 0.05], C('go'));
  // pyramid roof
  const c = C('red'), uv = [(c.u0 + c.u1) / 2, (c.v0 + c.v1) / 2], q = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([x, z]) => [x * 0.8, 2.55, z0 + z * 0.8]);
  q.forEach((p, i) => { const b = q[(i + 1) % 4], t = [0, 3.2, z0], n = v3.norm(v3.cross(v3.sub(b, p), v3.sub(t, p))); m.tri(m.vert(p, n, uv), m.vert(b, n, uv), m.vert(t, n, uv)); });
  // slide bed: steep run and a flat end, with side walls
  const P = [[0, H, z0 + a], [0, 0.4, z0 + a + 2.1], [0, 0.3, z0 + a + 2.7]];
  for (let i = 0; i < 2; i++) { slab(m, C, 'yellow', P[i], P[i + 1], 0.27, 0.04); for (const x of [-0.29, 0.29]) slab(m, C, 'yellow', v3.add(P[i], [x, 0.09, 0]), v3.add(P[i + 1], [x, 0.09, 0]), 0.02, 0.2); }
  for (const x of [-0.25, 0.25]) tube(m, C, 'blue', [[x, 0, P[1][2]], [x, 0.4, P[1][2]]], 0.025, 4);
  // ladder
  for (const x of [-0.25, 0.25]) tube(m, C, 'yellow', [[x, 0, z0 - a - 0.5], [x, H + (L.d ? 0.6 : 0), z0 - a]], 0.025, 4);
  for (let i = 1; i < (L.d ? 6 : 4); i++) { const t = i / (L.d ? 6 : 4); tube(m, C, 'yellow', [[-0.25, H * t, z0 - a - 0.5 + 0.36 * t], [0.25, H * t, z0 - a - 0.5 + 0.36 * t]], 0.018, 4); }
  return { mesh: m, heads: [] };
}

/** Two-seat swing: A-frames and a beam along X, 3.2 m wide, 2.3 m high; seats swing along Z. */
export function swing(l, C) {
  const m = new Mesh(), L = LOD[l], W = 1.6, H = 2.25, s = L.d ? 7 : 4;
  for (const x of [-W, W]) { for (const z of [-0.8, 0.8]) tube(m, C, 'red', [[x * 1.06, 0, z], [x, H, 0]], 0.045, s); if (L.d) tube(m, C, 'red', [[x * 1.03, 1, -0.45], [x * 1.03, 1, 0.45]], 0.03, 5); }
  tube(m, C, 'blue', [[-W - 0.08, H, 0], [W + 0.08, H, 0]], 0.05, s);
  for (const c of [-0.75, 0.75]) { for (const x of [c - 0.22, c + 0.22]) tube(m, C, 'galvDark', [[x, H, 0], [x, 0.48, 0]], 0.01, 3); m.box([c - 0.24, 0.45, -0.09], [c + 0.24, 0.49, 0.09], C('rubber')); }
  return { mesh: m, heads: [] };
}

/** W-beam guardrail, one 4 m section along X, posts at both quarter points, rail face toward +Z. 0.75 m. */
export function guardrail(l, C) {
  const m = new Mesh(), prof = l === 'far' ? [[0.44, 0], [0.6, 0.08], [0.75, 0]] : [[0.44, 0], [0.48, 0.08], [0.55, 0.08], [0.595, 0.01], [0.64, 0.08], [0.71, 0.08], [0.75, 0]];
  const c = C('galv'), uv = [(c.u0 + c.u1) / 2, (c.v0 + c.v1) / 2], Z = 0.09;
  for (let i = 0; i < prof.length - 1; i++) { const [y0, a] = prof[i], [y1, b] = prof[i + 1], n = v3.norm([0, a - b, y1 - y0]); m.quad(...[[-2, y0, Z + a], [2, y0, Z + a], [2, y1, Z + b], [-2, y1, Z + b]].map((p) => m.vert(p, n, uv))); }
  for (const x of [-1, 1]) { m.box([x - 0.05, 0, -0.06], [x + 0.05, 0.72, 0.06], C('galvDark')); if (LOD[l].d) m.box([x - 0.05, 0.52, 0.06], [x + 0.05, 0.67, Z + 0.02], C('galvDark')); }
  return { mesh: m, heads: [] };
}

/** Wire field fence, one 3 m section along X: wooden posts at the quarter points, 4 wires. 1.3 m. */
export function fenceWire(l, C) {
  const m = new Mesh(), L = LOD[l];
  for (const x of [-0.75, 0.75]) tube(m, C, 'wood', [[x, 0, 0], [x, 1.3, 0]], 0.045, L.d ? 6 : 4);
  const n = l === 'far' ? 2 : 4;
  for (let i = 0; i < n; i++) { const y = 1.2 - i * (n === 2 ? 0.5 : 0.28); tube(m, C, 'galvDark', [[-1.5, y, 0.05], [1.5, y, 0.05]], l === 'far' ? 0.012 : 0.006, 3); }
  return { mesh: m, heads: [] };
}

const G = 'generic, no local photo';
export const PROPS = {
  football_goal: { make: goal, label: 'Small-sided football goal 3 x 2 m with net (open side +Z)', basedOn: G, front: 'z+' },
  basketball_hoop: { make: hoop, label: 'Basketball hoop, rim 3.05 m, board top 3.95 m', basedOn: G + ' (standard dimensions)', front: 'z+' },
  pool_ladder: { make: ladder, label: 'Pool ladder handrails above the deck, water side +Z', basedOn: G, front: 'z+' },
  playground_slide: { make: slide, label: 'Play tower with roof, ladder and slide toward +Z', basedOn: G, front: 'z+', footprintM: [1.6, 4.6] },
  playground_swing: { make: swing, label: 'Two-seat swing', basedOn: G, front: 'z+', footprintM: [3.5, 1.6] },
  guardrail: { make: guardrail, label: 'W-beam guardrail, 4 m section along X (tile end to end)', basedOn: G, front: 'z+', lengthM: 4 },
  fence_wire: { make: fenceWire, label: 'Wire field fence with wooden posts, 3 m section along X (tile end to end)', basedOn: G, front: 'z+', lengthM: 3 },
};
