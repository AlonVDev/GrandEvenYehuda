// Where the painted lines of a road run and where they stop, worked out once per tile so that the road shader only has
// to draw them (roads.ts carries the result, material.ts paints it). On the 2026 aerial a line ends clean before other
// asphalt, zebras, islands, bumps and stop lines; it never fades and never runs under them. Pure.
import type { Road, StreetMark, XY } from '../types.ts';
import { islandHalf } from './marks.ts';

export interface Crossing { x: number; y: number; ang: number; road_w: number; kind: string }
/** What lies on the streets of a tile: lines stop at it. */
export interface OnRoad { crossings?: Crossing[]; marks?: StreetMark[] }
/** A road with its asphalt: metres from the centre line to the left and right edge. */
export interface Strip { r: Road; eL: number; eR: number; box: [number, number, number, number]; from?: Joint; to?: Joint }
/** The road that goes on where this one ends, and the direction (along this road) they share there. */
export interface Joint { at: XY; with: Strip; dir: XY }

/** Dash of a centre or lane line and dash + gap, as measured on the town's streets (m). */
export const DASH = 3, PERIOD = 4.7;
/** Bare asphalt kept before a zebra or a kerbed island, and past the edge of another street (m). */
export const GAP = 0.6, MOUTH = 0.3;
/** Parking strips stop this far before another street (m). */
const CORNER = 5;
/** Shorter pieces of line are left out (m); pieces that stop at both ends, as between a zebra and the junction, from STUB on,
 * and lane lines of one-way arms, as at a roundabout, from ARM on. */
const SHORT = 1.5, STUB = 7, ARM = 20;
/** How a zebra lies along the street: half its length, and to the far side of the stop lines of a signalised one. */
export const ZEBRA = 1.6, ZEBRA_STOP = 3;

const RANK: Record<string, number> = { motorway: 7, trunk: 6, primary: 5, secondary: 4, tertiary: 3, unclassified: 2, residential: 2, living_street: 1, service: 0 };
const rank = (r: Road) => (RANK[r.kind.replace('_link', '')] ?? 0) - (r.kind.endsWith('_link') ? 0.5 : 0);
const level = (r: Road) => (r.bridge ? 1 : 0) + (r.tunnel ? 2 : 0);
/** Of two overlapping roads, whose asphalt is laid through (the other one ends at its edge). */
const beats = (a: Strip, b: Strip) => (rank(a.r) - rank(b.r) || a.r.w - b.r.w || (a.r.id < b.r.id ? 1 : -1)) > 0;

const inRing = (r: Road) => !!(r as Road & { roundabout_c?: unknown }).roundabout_c;
const unit = (a: XY, b: XY): XY => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };

/** Finds, for every road end, the road that carries on there: within 40 degrees, and the only one that does. */
export function join(strips: Strip[]) {
  const ends = new Map<number, { s: Strip; end: boolean; out: XY; at: XY }[]>();
  for (const s of strips) for (const end of [false, true]) {
    const p = s.r.pts, id = s.r.nodes?.[end ? p.length - 1 : 0];
    if (id == null || p.length < 2) continue;
    const at = p[end ? p.length - 1 : 0], out = unit(p[end ? p.length - 2 : 1], at), l = ends.get(id);
    if (l) l.push({ s, end, out, at }); else ends.set(id, [{ s, end, out, at }]);
  }
  for (const l of ends.values()) for (const a of l) {
    const on = l.filter((b) => b !== a && level(b.s.r) === level(a.s.r)).map((b) => ({ b, c: -(a.out[0] * b.out[0] + a.out[1] * b.out[1]) })).filter((q) => q.c > (inRing(a.s.r) && inRing(q.b.s.r) ? 0 : 0.766)).sort((p, q) => (inRing(a.s.r) ? +inRing(q.b.s.r) - +inRing(p.b.s.r) : 0) || q.c - p.c);
    if (!on.length || (on.length > 1 && !inRing(a.s.r) && on[0].c - on[1].c < 0.06)) continue; // a fork: neither arm is the way on
    const b = on[0].b, d = unit([0, 0], [a.out[0] - b.out[0], a.out[1] - b.out[1]]), k = a.end ? 1 : -1;
    a.s[a.end ? 'to' : 'from'] = { at: a.at, with: b.s, dir: [d[0] * k, d[1] * k] };
  }
}

/** Is (x, y) on the road's asphalt, `grow` wider at its sides? Nothing beyond its two ends counts. */
export function onStrip(s: Strip, x: number, y: number, grow = 0): boolean {
  const e = Math.max(s.eL, s.eR) + grow, p = s.r.pts, n = p.length - 1;
  if (x < s.box[0] - e || y < s.box[1] - e || x > s.box[2] + e || y > s.box[3] + e) return false;
  for (let i = 0; i < n; i++) {
    const a = p[i], b = p[i + 1], ax = a[0], ay = a[1], bx = b[0], by = b[1];
    if (x < (ax < bx ? ax : bx) - e || x > (ax > bx ? ax : bx) + e || y < (ay < by ? ay : by) - e || y > (ay > by ? ay : by) + e) continue;
    const dx = bx - ax, dy = by - ay, l = Math.sqrt(dx * dx + dy * dy); if (l < 1e-6) continue;
    const u = ((x - ax) * dx + (y - ay) * dy) / l, v = (dx * (y - ay) - dy * (x - ax)) / l;
    if ((v >= 0 ? v <= s.eL + grow : -v <= s.eR + grow) && u >= (i ? -0.01 : 0.05) && u <= l + (i < n - 1 ? 0.01 : -0.05)) return true;
    // The outer side of a bend.
    if (i && u < 0 && Math.hypot(x - ax, y - ay) <= (v >= 0 ? s.eL : s.eR) + grow) return true;
  }
  return false;
}

/** Things that lie on the asphalt, as tests in their own frame. */
export type Block = { x: number; y: number; r: number; hit: (x: number, y: number) => boolean };
export function blocks(t: OnRoad, roads: Road[]): Block[] {
  const out: Block[] = [];
  const add = (x: number, y: number, deg: number, l: number, w: number, hit: (s: number, t: number) => boolean) => {
    const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
    out.push({ x, y, r: Math.hypot(l, w), hit: (px, py) => { const u = (px - x) * c + (py - y) * s, v = (py - y) * c - (px - x) * s; return Math.abs(u) < l && Math.abs(v) < w && hit(u, v); } });
  };
  for (const c of t.crossings ?? []) add(c.x, c.y, c.ang, (c.kind === 'signal' ? ZEBRA_STOP : ZEBRA) + GAP, c.road_w / 2 + 0.3, () => true);
  for (const m of t.marks ?? []) {
    if (m.k === 'island') add(m.x, m.y, m.a, m.l / 2 + GAP, m.w / 2 + 0.35, (s, v) => Math.abs(v) < islandHalf(m, Math.max(-m.l / 2, Math.min(m.l / 2, s))) + 0.35);
    else if (m.k === 'bays') add(m.x, m.y, m.a, m.l / 2, m.w / 2, () => true);
    else add(m.x, m.y, m.a, m.l / 2 + 0.15, m.w / 2 + 0.4, () => true);
  }
  for (const r of roads as (Road & { roundabout_c?: [number, number, number] })[]) if (r.roundabout_c) { const [x, y, R] = r.roundabout_c, i = R - r.w / 2; out.push({ x, y, r: i, hit: (px, py) => Math.hypot(px - x, py - y) < i }); }
  return out;
}

/** A piece of a road where a line shows, or where its asphalt is hidden: from, to (m along the drawn ribbon). */
export type Span = [number, number];

/** Spans of [0, len] where `test` holds, their ends found to a centimetre. */
export function spans(len: number, test: (u: number) => boolean, step = 0.5): Span[] {
  const out: Span[] = [], n = Math.max(1, Math.ceil(len / step));
  let was = test(0), from = 0;
  for (let i = 1; i <= n; i++) {
    const u = (len * i) / n, now = test(u);
    if (now !== was) {
      let a = (len * (i - 1)) / n, b = u;
      while (b - a > 0.01) { const m = (a + b) / 2; if (test(m) === was) a = m; else b = m; }
      if (was) out.push([from, a]); else from = b;
      was = now;
    }
  }
  if (was) out.push([from, len]);
  return out;
}

/** The road's strip for tests against it. */
export function stripOf(r: Road, left: number, right: number): Strip {
  const xs = r.pts.map((p) => p[0]), ys = r.pts.map((p) => p[1]);
  return { r, eL: r.w / 2 + left, eR: r.w / 2 + right, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
}

/** Everything about one road's lines. `at(u, v)`: the point u along and v left of the centre line, as drawn. */
export function roadLines(me: Strip, all: Strip[], on: Block[], len: number, at: (u: number, v: number) => XY, sides: { left: number[]; right: number[] }) {
  const reach = Math.max(me.eL, me.eR) + 1, near = (b: readonly number[], e: number) => b[0] - e < me.box[2] + reach && b[2] + e > me.box[0] - reach && b[1] - e < me.box[3] + reach && b[3] + e > me.box[1] - reach;
  const others = all.filter((s) => s !== me && level(s.r) === level(me.r) && near(s.box, Math.max(s.eL, s.eR)));
  const things = level(me.r) ? [] : on.filter((b) => near([b.x, b.y, b.x, b.y], b.r));
  // The road that carries on at an end doesn't stop the lines there.
  const goesOn = (s: Strip, p: XY) => [me.from, me.to].some((j) => j?.with === s && Math.hypot(p[0] - j.at[0], p[1] - j.at[1]) < Math.max(me.eL, me.eR, s.eL, s.eR) * 1.15 + 0.5);
  // A side street that ends on this road breaks its edge, not its centre line; nor does a driveway across it.
  const mine = new Set((me.r.nodes ?? []).filter((n, i, a) => n != null && ((i > 0 || me.from) && (i < a.length - 1 || me.to))));
  const sideEnd = new Map(others.map((s) => [s, [0, s.r.pts.length - 1].filter((i) => mine.has(s.r.nodes?.[i] ?? NaN)).map((i) => s.r.pts[i])]));
  const minor = (s: Strip, p: XY) => (rank(s.r) <= 0 && rank(me.r) > 0) || sideEnd.get(s)!.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 15);
  const free = (p: XY, centre: boolean, mouth: number) => !things.some((b) => Math.hypot(p[0] - b.x, p[1] - b.y) < b.r && b.hit(p[0], p[1])) && !others.some((s) => onStrip(s, p[0], p[1], rank(s.r) > 0 ? mouth : MOUTH) && !goesOn(s, p) && !(centre && minor(s, p)));
  const nodes = me.r.nodes ?? [], open = (j: Joint | undefined, id: number | null | undefined) => id === null || (!!j && (!me.r.oneway || !!j.with.r.oneway));
  const first = open(me.from, nodes[0]), last = open(me.to, nodes[nodes.length - 1]), stub = me.r.oneway ? ARM : STUB;
  const shown = (vs: number[], centre: boolean, mouth = MOUTH) => (vs.length ? spans(len, (u) => vs.every((v) => free(at(u, v), centre, mouth))).filter(([a, b]) => b - a >= ((a <= 0 && first) || (b >= len && last) ? SHORT : centre ? stub : STUB)) : []);
  // Asphalt that lies wholly under a bigger road is left out: two layers a finger apart fight for the pixels.
  const over = others.filter((s) => beats(s, me)), across = [-me.eR + 0.02, -me.eR / 2, 0, me.eL / 2, me.eL - 0.02];
  const hidden = over.length ? spans(len, (u) => { const ps = across.map((v) => at(u, v)); return ps.every((p) => over.some((s) => onStrip(s, p[0], p[1]))); })
    .map(([a, b]): Span => [a > 0 ? a + 0.3 : 0, b < len ? b - 0.3 : len]).filter(([a, b]) => b - a > 1 && b - a < len - 0.5) : [];
  return inRing(me.r) ? /* roundabouts here have no lines inside */ { left: [], right: [], centre: [], hidden } : { left: shown(sides.left, false, sides.left.length > 1 ? CORNER : MOUTH), right: shown(sides.right, false, sides.right.length > 1 ? CORNER : MOUTH), centre: shown([0], true), hidden };
}

/** Dash count along a line (whole numbers in the middle of the gaps), fitted to each piece: a piece that stops at something
 * starts and ends with a whole dash, one that goes on past the road's end does so in the middle of a gap. */
export function dashes([a, b]: Span, len: number, goesOn: [boolean, boolean]): (u: number) => number {
  const g = (PERIOD - DASH) / PERIOD / 2, d0 = a <= 0 && goesOn[0] ? 0 : g, d1 = b >= len && goesOn[1] ? 0 : g;
  const n = Math.max(1, Math.round((b - a) / PERIOD + d0 + d1)), k = (n - d0 - d1) / (b - a);
  return (u) => d0 + (u - a) * k;
}
