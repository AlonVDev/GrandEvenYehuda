// Kerb stones along the roads, and how they are painted. Plain grey concrete unless a rule paints them. The rules
// follow the street photos and the 2026 aerial (kerbs measured on 4,900 pieces of 13 m: on collector roads about half
// are painted, mostly red-white; on residential streets about one in five; living streets hardly). Which streets get
// the paint is a seeded pick to match those shares, not a survey of each street:
//   red-white   no stopping: 12 m each side of a crossing, corners, and the whole length of about half the collector roads
//   blue-white  marked parking along collector roads and in the centre
//   red-yellow  bus stops (the usual Israeli marking; not checked on our photos)
//   black-white traffic islands (marks.ts) and roundabout islands
// The shader (material.ts) draws the joints and the paint from the distance along the kerb. Pure.
import type { TileData, XY } from '../types.ts';

/** Layers from here on are kerb stones: KERB_LAYER + paint. Texture coordinate: metres along, metres over the stone. */
export const KERB_LAYER = 40;
export const PAINTS = { plain: 0, red: 1, blue: 2, black: 3, bus: 4 } as const;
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
