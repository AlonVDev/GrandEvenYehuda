// Kerb stones along the roads, and how they are painted. Plain grey concrete unless a rule paints them. The rules
// follow the street photos and the 2026 aerial (kerbs measured on 4,900 pieces of 13 m: on collector roads about half
// are painted, mostly red-white; on residential streets about one in five; living streets hardly). Which streets get
// the paint is a seeded pick to match those shares, not a survey of each street:
//   red-white   no stopping: 12 m each side of a crossing, corners, and the whole length of about half the collector roads
//   blue-white  marked parking along collector roads and in the centre
//   red-yellow  bus stops (the usual Israeli marking; not checked on our photos)
//   black-white traffic islands (marks.ts) and roundabout islands
// The shader (material.ts) draws the joints and the paint from the distance along the kerb. Pure.
import type { StreetMark, TileData, XY } from '../types.ts';
import { type Span, spans } from './lines.ts';
import { islandHalf } from './marks.ts';

/** Layers from here on are kerb stones: KERB_LAYER + paint. Texture coordinate: metres along, metres over the stone. */
export const KERB_LAYER = 40;
export const PAINTS = { plain: 0, red: 1, blue: 2, black: 3, bus: 4 } as const;
/** Layer of white road paint: zebras, stop lines and bays, worn like the lines of the road shader (material.ts PAINT_GLSL). */
export const PAINT_LAYER = KERB_LAYER + 8;
export type KerbPaint = keyof typeof PAINTS;
export const kerbLayer = (p: KerbPaint) => KERB_LAYER + PAINTS[p];

export interface Kerb { id?: string; road?: string; pts: XY[]; side?: string; drops?: [number, number, string][]; ring?: boolean }
type Ctx = Pick<TileData, 'roads'> & { bus_stops?: { road?: string; side?: string; x: number; y: number }[] };

const COLLECTOR = new Set(['tertiary', 'secondary', 'tertiary_link', 'secondary_link']);
const LOCAL = new Set(['residential', 'unclassified']);
/** Start of the old centre, where parking along the street is marked blue-white (data frame). */
const CENTRE: XY = [850, 195], CENTRE_R = 300;
const share = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };

/** Paint per whole metre of the kerb (stones are 1 m long). */
export function kerbPaint(k: Kerb, t: Ctx): KerbPaint[] {
  let len = 0; const at: number[] = [0];
  for (let i = 1; i < k.pts.length; i++) at.push((len += Math.hypot(k.pts[i][0] - k.pts[i - 1][0], k.pts[i][1] - k.pts[i - 1][1])));
  const n = Math.max(1, Math.ceil(len)), out: KerbPaint[] = new Array(n).fill('plain');
  const road = t.roads.find((r) => r.id === k.road), kind = road?.kind ?? '';
  const collector = COLLECTOR.has(kind), local = LOCAL.has(kind);
  if (!collector && !local && kind !== 'living_street') return out;
  const set = (a: number, b: number, p: KerbPaint) => { for (let i = Math.max(0, Math.floor(a)); i < Math.min(n, Math.ceil(b)); i++) out[i] = p; };
  const park = (road as { parking?: Record<string, { type: string }> } | undefined)?.parking?.[k.side ?? '']?.type, r = share(`${k.road}${k.side}`);
  const [mx, my] = k.pts[k.pts.length >> 1], centre = Math.hypot(mx - CENTRE[0], my - CENTRE[1]) < CENTRE_R;
  if (park === 'parallel' && (collector || (centre && r < 0.5))) set(0, n, 'blue');
  else if ((collector && r < 0.42) || (local && r < 0.08)) set(0, n, 'red');
  if (collector || (local && r < 0.7)) { set(0, 8, 'red'); set(n - 8, n, 'red'); }
  for (const [a, b, why] of k.drops ?? []) if (why === 'crossing') set(a - 12, b + 12, 'red');
  for (const s of t.bus_stops ?? []) {
    if (s.road !== k.road || s.side !== k.side) continue;
    let best = 9, bs = -1; // metres along the kerb where the stop stands
    for (let i = 1; i < k.pts.length; i++) {
      const [ax, ay] = k.pts[i - 1], l = at[i] - at[i - 1]; if (l < 1e-6) continue;
      const ux = (k.pts[i][0] - ax) / l, uy = (k.pts[i][1] - ay) / l, u = Math.min(l, Math.max(0, (s.x - ax) * ux + (s.y - ay) * uy)), d = Math.hypot(ax + ux * u - s.x, ay + uy * u - s.y);
      if (d < best) { best = d; bs = at[i - 1] + u; }
    }
    if (bs >= 0) set(bs - 10, bs + 10, 'bus');
  }
  for (const [a, b] of k.drops ?? []) set(a, b, 'plain'); // lowered stones are left bare
  return out;
}

const markFrame = (m: StreetMark, x: number, y: number): XY => { const a = (m.a * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return [(x - m.x) * c + (y - m.y) * s, (y - m.y) * c - (x - m.x) * s]; };
/** Kerbs this far inside a parking row (m) can't be there: cars drive across. Nearer to its edge the bay lines stop at the kerb. */
const DEEP = 1;

/** Point s metres along a polyline, and the direction there. */
export function along(pts: XY[], s: number): { p: XY; d: XY } {
  for (let i = 1; ; i++) {
    const a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9;
    if (s <= l || i === pts.length - 1) return { p: [a[0] + ((b[0] - a[0]) * s) / l, a[1] + ((b[1] - a[1]) * s) / l], d: [(b[0] - a[0]) / l, (b[1] - a[1]) / l] };
    s -= l;
  }
}
const lengthOf = (pts: XY[]) => pts.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);

/** The kerbs that stand in the street, each with the pieces of it to build (m along it). Left out: what runs into a traffic
 * island or through a row of parking bays, and the inner side of roundabouts (their island has its own stones). */
export function standing(t: Pick<TileData, 'roads' | 'marks'> & { kerbs?: Kerb[] }): { k: Kerb; keep: Span[]; len: number }[] {
  const marks = (t.marks ?? []).filter((m) => m.k === 'island' || m.k === 'bays'), centre = new Map(t.roads.map((r) => [r.id, (r as { roundabout_c?: [number, number, number] }).roundabout_c]));
  return (t.kerbs ?? []).filter((k) => !k.ring && k.pts.length > 1).map((k) => {
    const len = lengthOf(k.pts), near = marks.filter((m) => { const r = (m.l + m.w) / 2 + 2; return k.pts.some((p, i) => i && boxHit(p, k.pts[i - 1], m.x, m.y, r)); }), c = centre.get(k.road ?? '');
    if (c && inner(k, c)) return { k, keep: [], len };
    if (!near.length) return { k, keep: [[0, len]], len };
    const service = t.roads.find((r) => r.id === k.road)?.kind === 'service';
    const keep = spans(len, (s) => { const { p, d } = along(k.pts, s); return !near.some((m) => {
      const [u, v] = markFrame(m, p[0], p[1]);
      if (m.k === 'island') return Math.abs(u) < m.l / 2 && Math.abs(v) < islandHalf(m, u) + 0.05;
      const a = (m.a * Math.PI) / 180, askew = Math.abs(d[0] * Math.sin(a) - d[1] * Math.cos(a)) > 0.5;
      return Math.abs(u) < m.l / 2 + (askew ? 0 : 0.3) && Math.abs(v) < m.w / 2 - (askew ? 0.3 : DEEP);
    }); }, 0.4).filter(([a, b]) => b - a > 0.8);
    // The lane of a car park has no kerb at all, not one with a gap before the bays.
    return { k, len, keep: service && keep.reduce((s, [a, b]) => s + b - a, 0) < len - 1 && near.some((m) => m.k === 'bays') ? [] : keep };
  });
}
const boxHit = (p: XY, q: XY, x: number, y: number, r: number) => Math.min(p[0], q[0]) < x + r && Math.max(p[0], q[0]) > x - r && Math.min(p[1], q[1]) < y + r && Math.max(p[1], q[1]) > y - r;
/** On the island's side of a roundabout road? (The road's own radius is c[2].) */
const inner = (k: Kerb, c: [number, number, number]) => { const { p, d } = along(k.pts, lengthOf(k.pts) / 2), left = d[0] * (c[1] - p[1]) - d[1] * (c[0] - p[0]) > 0; return left === (k.side === 'left'); };

/** For a point on a kerb and the direction away from its road: metres to the back of another road's kerb, up to `max`.
 * Closer than two stones and a bit there is no sidewalk between them, just one solid nose. */
export function behind(all: { k: Kerb }[], k: Kerb, p: XY, n: XY, max: number): number {
  let best = max;
  for (const { k: o } of all) {
    if (o.road === k.road) continue;
    for (let i = 1; i < o.pts.length; i++) {
      const a = o.pts[i - 1], b = o.pts[i]; if (!boxHit(a, b, p[0], p[1], max)) continue;
      const ex = b[0] - a[0], ey = b[1] - a[1], det = n[0] * ey - n[1] * ex, l = Math.hypot(ex, ey) || 1;
      if (Math.abs(det) < 0.3 * l || (o.side === 'left' ? 1 : -1) * det <= 0) continue; // only kerbs that turn their back
      const t = ((a[0] - p[0]) * ey - (a[1] - p[1]) * ex) / det, s = ((a[0] - p[0]) * n[1] - (a[1] - p[1]) * n[0]) / det;
      if (t >= 0 && s >= -0.02 && s <= 1.02) best = Math.min(best, t);
    }
  }
  return best;
}
