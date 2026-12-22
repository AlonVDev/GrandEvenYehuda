// Garden edges of a plot: plastered walls, clipped or wild hedges, slatted, barred and screened fences, gates. One
// style per plot (picked by its id), so a plot looks the same all along its street. The styles and their share follow
// the street photos (KartaView 2025: white and grey slats, reed screens, grey bars, yellow-green clipped hedges).
// Walls and hedge bodies go into the detail mesh; fence panels, gates and loose twigs are flat cards that one instanced
// mesh draws (garden/cards in ../gardencards.ts). Pure: runs in the worker and in node tests.
import { pointInRing, rgb, rng, signedArea } from '../geom.ts';
import type { Plot, XY } from '../types.ts';
import type { BSoup, Paint, RGB, V3 } from './bsoup.ts';
import type { Resolved } from './spec.ts';

type Height = (x: number, y: number) => number;
type Layers = Record<string, number>;

/** What a card shows; the numbers are used in the card shader. */
export const CARD = { slats: 0, hslats: 1, bars: 2, reed: 3, cloth: 4, gate: 5, leaf: 6, flower: 7 } as const;
/** Floats per card: foot middle (3), half vector along it (3), up vector (3), colour (3), what, seed. Three.js frame. */
export const CARD_STRIDE = 14;

export type FenceKind = 'none' | 'hedge' | 'slats' | 'hslats' | 'bars' | 'reed' | 'cloth';
export interface GardenStyle {
  fence: FenceKind; /** wall height at the street */ wall: number; /** top of fence or hedge */ top: number; colour: RGB; gate: RGB;
  hedge: Hedge; /** hedge behind a see-through fence */ behind: boolean;
}
/** Leaf colour, flower colour (or none) and how far from a clean clipped box it grows (1 = clipped). */
interface Hedge { leaf: RGB; flower?: RGB; wild: number }

const HEDGES: [number, Hedge][] = [
  [0.3, { leaf: rgb('#4c7434'), wild: 1 }], // ficus, privet
  [0.24, { leaf: rgb('#7e8944'), wild: 1.1 }], // golden duranta
  [0.2, { leaf: rgb('#5d8440'), wild: 1.2 }], // pittosporum, myoporum
  [0.14, { leaf: rgb('#557a38'), flower: rgb('#b23a78'), wild: 2.2 }], // bougainvillea
  [0.12, { leaf: rgb('#5f8648'), flower: rgb('#a9b8d6'), wild: 2 }], // plumbago
];
const WHITE = '#e6e5e0', GREYS = ['#8d9296', '#6d7377', '#4a4f52'], GREEN = '#2f5a42', WOOD = ['#8a6a4a', '#76583c'], REED = '#b09a78';

function pick<T>(list: [number, T][], r: number): T { for (const [w, v] of list) { if (r < w) return v; r -= w; } return list[list.length - 1][1]; }

export function gardenStyle(id: string, kind: string): GardenStyle {
  const r = rng(`garden${id}`), home = kind === 'house' || kind === 'villa' || kind === 'terrace', block = kind === 'apartment_block';
  const roll = r(), a = r(), b = r(), c = r(), hedge = pick(HEDGES, r());
  const grey = rgb(GREYS[Math.floor(b * 3)]), white = rgb(WHITE), out = (fence: FenceKind, wall: number, top: number, colour: RGB, behind = false): GardenStyle =>
    ({ fence, wall, top, colour, gate: fence === 'none' || fence === 'hedge' || fence === 'reed' || fence === 'cloth' ? (c < 0.45 ? white : c < 0.85 ? grey : rgb(GREEN)) : colour, hedge, behind });
  if (home) {
    if (roll < 0.34) return out('hedge', 0.35 + a * 0.4, 1.45 + b * 0.5, white);
    if (roll < 0.62) return out('slats', 0.5 + a * 0.5, 1.6 + b * 0.25, c < 0.6 ? white : grey);
    if (roll < 0.74) return out('hslats', 0.4 + a * 0.4, 1.6 + b * 0.2, c < 0.5 ? grey : rgb(WOOD[Math.floor(b * 2)]));
    if (roll < 0.86) return out('bars', 0.6 + a * 0.4, 1.55 + b * 0.2, c < 0.6 ? grey : c < 0.8 ? white : rgb(GREEN), true);
    if (roll < 0.91) return out('reed', 0.3 + a * 0.3, 1.75, rgb(REED));
    if (roll < 0.94) return out('cloth', 0.25, 1.7, rgb('#3d6a4a'));
    return out('none', 1.2 + a * 0.5, 0, white);
  }
  if (block) return roll < 0.6 ? out('hedge', 0.6, 1.05 + b * 0.25, white) : roll < 0.85 ? out('bars', 0.5, 1.5, grey, a < 0.6) : out('none', 0.9, 0, white);
  return out('none', 0.5, 0, white);
}

const len = (p: XY, q: XY) => Math.hypot(q[0] - p[0], q[1] - p[1]);
const scale = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const h2 = (i: number, j: number) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
/** Smooth noise 0..1 over the ground plan. */
function noise(x: number, y: number) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return (h2(i, j) * (1 - u) + h2(i + 1, j) * u) * (1 - v) + (h2(i, j + 1) * (1 - u) + h2(i + 1, j + 1) * u) * v;
}

/** `fine`: High graphics (shorter hedge pieces, more twigs). `solid` collects collision triangles (Three.js frame). */
export function plotWalls(s: BSoup, plot: Plot, hAt: Height, R: Resolved, wallCol: RGB, L: Layers, foot: XY[], fine: boolean, solid?: number[]) {
  if (R.kind === 'shed' || R.kind === 'industrial') return;
  const ccwRing = signedArea(plot.ring) > 0 ? plot.ring : plot.ring.slice().reverse(), flip = ccwRing !== plot.ring;
  const rawTags = flip ? [...plot.edges].reverse().map((_, i, arr) => arr[(i + 1) % arr.length]) : plot.edges;
  const { ring, tags } = simplifyTagged(ccwRing, rawTags);
  const home = R.kind === 'house' || R.kind === 'villa' || R.kind === 'terrace', st = gardenStyle(plot.id, R.kind);
  const wallP: Paint = { col: scale(wallCol, 0.97), layer: L.plaster }, cap: Paint = { col: rgb('#d9d6cf'), layer: L.concrete };
  const from = s.pos.length;
  // The gate: in the longest street edge, facing the building.
  let gi = -1, gl = 0;
  ring.forEach((p, i) => { const l = len(p, ring[(i + 1) % ring.length]); if (tags[i] === 'street' && l > gl) { gl = l; gi = i; } });
  const block = (A: XY, B: XY, h: number) => { if (solid) { const o = (p: XY, z: number) => [p[0], hAt(p[0], p[1]) + z, -p[1]]; solid.push(...o(A, 0), ...o(B, 0), ...o(B, h), ...o(A, 0), ...o(B, h), ...o(A, h)); } };
  const hedges: [XY, XY, XY][] = [];
  ring.forEach((p, i) => {
    const tag = tags[i];
    if (tag === 'back') return;
    const q = ring[(i + 1) % ring.length], l = len(p, q);
    if (l < 0.5) return;
    const u: XY = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], inw: XY = [-u[1], u[0]], street = tag === 'street';
    const h = street ? st.wall : home ? 1.6 : 0;
    if (!h) return;
    // A side edge is shared with the neighbour's plot: only the plot on its west (or south) side builds it.
    if (tag === 'side' && (Math.abs(inw[0]) > 0.05 ? inw[0] < 0 : inw[1] < 0)) return;
    const off = tag === 'side' ? 0.12 : 0.1;
    const at = (t: number, k = 0): XY => [p[0] + u[0] * t + inw[0] * (off + k), p[1] + u[1] * t + inw[1] * (off + k)];
    const gaps: [number, number][] = [];
    if (i === gi && l > 3) { gaps.push([l / 2 - 0.6, l / 2 + 0.6]); if (home && l > 12) gaps.push([l * 0.2 - 1.8, l * 0.2 + 1.8]); }
    const segs: [number, number][] = [];
    let t0 = 0;
    for (const [a, b] of gaps.sort((x, y) => x[0] - y[0])) { if (a > t0) segs.push([t0, a]); t0 = b; }
    if (t0 < l) segs.push([t0, l]);
    for (const [a, b] of segs) {
      const A = at(a), B = at(b);
      wallSeg(s, A, B, inw, 0.1, h, hAt, wallP, cap);
      if (!street) continue;
      if (st.fence !== 'none' && st.fence !== 'hedge') { panel(s, A, B, h, st.top, hAt, st.colour, CARD[st.fence]); block(A, B, st.top); }
      // No room for a hedge where the house stands right behind the wall.
      if ((st.fence === 'hedge' || st.behind) && ![0.1, 0.5, 0.9].some((k) => pointInRing(...at(a + (b - a) * k, 0.95), foot))) hedges.push([at(a, 0.5), at(b, 0.5), inw]);
    }
    for (const [a, b] of gaps) { // gates a little lower than the fence, between two pillars
      const top = Math.max(1.25, Math.min(1.75, Math.max(st.top, h))), A = at(a + 0.2), B = at(b - 0.2);
      panel(s, A, B, 0.06, top, hAt, st.gate, CARD.gate); block(A, B, top);
      for (const t of [a, b]) { const [px, py] = at(t), z = hAt(px, py); s.box(px, py, u, 0.2, 0.2, z - 0.3, z + top + 0.12, wallP); }
    }
  });
  if (solid) for (let i = from; i < s.pos.length; i++) solid.push(s.pos[i]);
  for (const [A, B, inw] of hedges) { hedge(s, A, B, inw, st.behind ? st.top - 0.15 : st.top, st.hedge, hAt, L.hedge ?? 0, fine); block(A, B, st.top); }
}

/** Flat fence panel or gate on top of the wall, from `z0` to `z1` above the ground. */
function panel(s: BSoup, A: XY, B: XY, z0: number, z1: number, hAt: Height, col: RGB, what: number) {
  const za = hAt(A[0], A[1]) + z0, zb = hAt(B[0], B[1]) + z0;
  s.cards.push((A[0] + B[0]) / 2, (za + zb) / 2, -(A[1] + B[1]) / 2, (B[0] - A[0]) / 2, (zb - za) / 2, -(B[1] - A[1]) / 2, 0, z1 - z0, 0, ...col, what, h2(A[0], A[1]));
}

/** Cross-section from the street side over the top to the garden side: across (half widths), up (heights), normal, shade. */
const PROFILE: [number, number, [number, number], number][] = [
  [-0.9, 0, [-0.95, 0.15], 0.5], [-1.02, 0.8, [-0.85, 0.5], 0.9], [-0.68, 1, [-0.35, 0.94], 1.12], [0.68, 1, [0.35, 0.94], 1.12], [1.02, 0.8, [0.85, 0.5], 0.9], [0.9, 0, [0.95, 0.15], 0.5]];
/** Phones: one edge fewer, on the garden side. */
const PROFILE_LOW = PROFILE.filter((_, i) => i !== 4).map((p): typeof p => (p[0] === 0.68 ? [0.9, 0.95, [0.6, 0.8], 1.05] : p));

/** A hedge as one leafy body with an uneven outline, plus loose twigs along its edges (cards). */
function hedge(s: BSoup, A: XY, B: XY, inw: XY, h: number, H: Hedge, hAt: Height, layer: number, fine: boolean) {
  const l = len(A, B), half = 0.36 * (0.85 + 0.15 * H.wild), prof = fine ? PROFILE : PROFILE_LOW;
  if (l < 0.6) return;
  const n = Math.max(1, Math.round(l / (fine ? 0.8 : 3))), u: XY = [(B[0] - A[0]) / l, (B[1] - A[1]) / l];
  type P = { p: V3; n: V3; c: RGB; v: number };
  /** Hedge colour at a spot: shade, light and dark patches, and flowers in loose clouds on the lit parts. */
  const tint = (x: number, y: number, z: number, k: number): RGB => {
    const c = scale(H.leaf, k * (0.8 + 0.4 * noise(x * 1.3 + z, y * 1.3 - z)));
    const dry = Math.max(0, noise(x * 0.35 + 40, y * 0.35) - 0.72) * 1.6;
    const m = mix(c, [c[0] * 1.5, c[1] * 1.05, c[2] * 0.8], dry);
    return H.flower ? mix(m, scale(H.flower, k), Math.max(0, Math.min(0.5, (noise(x * 0.9 + 9, y * 0.9 + z) - 0.5) * 2)) * Math.min(1, Math.max(0, k - 0.5) * 2.5)) : m;
  };
  const ring = (t: number, end: number): P[] => {
    const x = A[0] + u[0] * t, y = A[1] + u[1] * t, g = hAt(x, y), hh = h * (1 + (noise(x * 0.8, y * 0.8) - 0.5) * 0.12 * H.wild) * (end ? 0.93 : 1);
    let v = 0, last: XY | null = null;
    return prof.map(([a, b, nm, k], j) => {
      const j1 = (noise(x * 1.1 + j * 17, y * 1.1) - 0.5) * 0.16 * H.wild, across = half * a * (end ? 0.72 : 1) + (j ? j1 : 0) * (a < 0 ? 1 : -1), up = b * hh + (b === 1 ? (noise(x * 1.7 + j * 31, y * 1.7) - 0.5) * 0.12 * H.wild : 0);
      if (last) v += Math.hypot(across - last[0], up - last[1]);
      last = [across, up];
      const lean = (noise(x * 2 + j * 7, y * 2) - 0.5) * 0.9 + end * 0.7;
      let N: V3 = [inw[0] * nm[0] + u[0] * lean, inw[1] * nm[0] + u[1] * lean, nm[1]];
      const nl = Math.hypot(...N); N = [N[0] / nl, N[1] / nl, N[2] / nl];
      const p: V3 = [x + inw[0] * across, y + inw[1] * across, g + (b ? up : -0.05)];
      return { p, n: N, c: tint(p[0], p[1], up, k), v };
    });
  };
  const face = (a: P, b: P, c: P, d: P, ta: number, tb: number) => {
    s.smooth(a.p, b.p, c.p, a.n, b.n, c.n, a.c, b.c, c.c, [ta, a.v], [tb, b.v], [tb, c.v], layer);
    s.smooth(a.p, c.p, d.p, a.n, c.n, d.n, a.c, c.c, d.c, [ta, a.v], [tb, c.v], [ta, d.v], layer);
  };
  let prev = ring(0, -1);
  const endCap = (r: P[], e: number) => {
    const N: V3 = [u[0] * e, u[1] * e, 0], uv = (q: P): XY => { const a = (q.p[0] - r[0].p[0]) * inw[0] + (q.p[1] - r[0].p[1]) * inw[1]; return [a, q.p[2] - r[0].p[2]]; };
    for (let j = 1; j < r.length - 1; j++) { const [a, b, c] = e > 0 ? [r[0], r[j + 1], r[j]] : [r[0], r[j], r[j + 1]]; s.smooth(a.p, b.p, c.p, N, N, N, a.c, b.c, c.c, uv(a), uv(b), uv(c), layer); }
  };
  endCap(prev, -1);
  for (let i = 1; i <= n; i++) {
    const t = (l * i) / n, cur = ring(t, i === n ? 1 : 0), t1 = (l * (i - 1)) / n;
    for (let j = 0; j < prof.length - 1; j++) face(prev[j], cur[j], cur[j + 1], prev[j + 1], t1, t);
    prev = cur;
  }
  endCap(prev, 1);
  // Loose twigs along the top edges and on the street side.
  const r = rng(`twig${A[0].toFixed(1)},${A[1].toFixed(1)}`), count = Math.round(l * (fine ? 9 : 4) * (0.8 + 0.2 * H.wild));
  for (let k = 0; k < count; k++) {
    const t = r() * l, x = A[0] + u[0] * t, y = A[1] + u[1] * t, w = r(), side = w < 0.7 ? -1 : 1, low = w < 0.3;
    const across = half * side * (low ? 1.0 : 0.45 + 0.5 * r()), up = low ? h * (0.45 + 0.4 * r()) : h * (0.9 + 0.06 * r()), size = (0.09 + 0.06 * r()) * (0.8 + 0.2 * H.wild);
    const px = x + inw[0] * across, py = y + inw[1] * across, z = hAt(x, y) + up - size * 0.7, out = side * (low ? 0.75 : 0.35), turn = (r() - 0.5) * 1.2;
    const dir: XY = [u[0] * Math.cos(turn) + inw[0] * Math.sin(turn), u[1] * Math.cos(turn) + inw[1] * Math.sin(turn)];
    const fl = H.flower && r() < Math.max(0.12, (noise(px * 0.9 + 9, py * 0.9 + up) - 0.42) * 3);
    const c = fl ? scale(H.flower!, 0.9 + 0.3 * r()) : scale(H.leaf, 0.85 + 0.45 * r());
    s.twigs.push(px, z, -py, dir[0] * size, (r() - 0.5) * size * 0.5, -dir[1] * size, inw[0] * out * size * 2, size * 2.1, -inw[1] * out * size * 2, ...c, fl ? CARD.flower : CARD.leaf, r());
  }
}

/** Merge runs of plot edges with the same tag that are nearly straight (Voronoi outlines have many tiny kinks). */
export function simplifyTagged(ring: XY[], tags: string[]): { ring: XY[]; tags: string[] } {
  const n = ring.length;
  if (n < 4) return { ring, tags };
  const keep = ring.map((p, i) => {
    const a = ring[(i - 1 + n) % n], b = ring[(i + 1) % n];
    if (tags[(i - 1 + n) % n] !== tags[i]) return true;
    const ux = p[0] - a[0], uy = p[1] - a[1], vx = b[0] - p[0], vy = b[1] - p[1];
    const lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
    if (lu < 0.8 || lv < 0.8) return Math.min(lu, lv) >= 0.3 && Math.abs(ux * vy - uy * vx) / (lu * lv) > 0.5;
    return Math.abs(ux * vy - uy * vx) / (lu * lv) > 0.2; // keep corners over ~12 degrees
  });
  const out: XY[] = [], t: string[] = [];
  ring.forEach((p, i) => { if (keep[i]) { out.push(p); t.push(tags[i]); } });
  return out.length >= 3 ? { ring: out, tags: t } : { ring, tags };
}

/** Garden wall piece from A to B, `t` half thick, following the ground; `from` = start height above ground. */
function wallSeg(s: BSoup, A: XY, B: XY, inw: XY, t: number, h: number, hAt: Height, side: Paint, top: Paint, from = -0.3) {
  const za = hAt(A[0], A[1]), zb = hAt(B[0], B[1]);
  const o = (p: XY, k: number): XY => [p[0] - inw[0] * t * k, p[1] - inw[1] * t * k];
  const Ao = o(A, 1), Bo = o(B, 1), Ai = o(A, -1), Bi = o(B, -1);
  s.wall(Ao, Bo, za + from, za + h, za, side, zb + from, zb + h);
  s.wall(Bi, Ai, zb + from, zb + h, zb, side, za + from, za + h);
  s.quad([Ao[0], Ao[1], za + h], [Bo[0], Bo[1], zb + h], [Bi[0], Bi[1], zb + h], [Ai[0], Ai[1], za + h], Ao, Bo, Bi, Ai, top);
}
