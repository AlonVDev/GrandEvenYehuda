// S6 street furniture placement (worker; pure): street lights (data lights[], rule positions from the map),
// traffic lights at signalised junctions, pedestrian signals at signalised crossings, bus shelters and stop
// poles (data bus_stops[]), benches and bins, football goals, basketball hoops and pool ladders.
import { orientedBox } from './geom.ts';
import { poolDeck } from './streets/surfaces.ts';
import type { TileData, XY } from './types.ts';
import type { Pole, PoleData } from './wires.ts';

export const PROP_TYPES = ['street_light_single', 'street_light_double', 'traffic_light', 'ped_light', 'bus_shelter', 'bus_pole', 'bench', 'bin_green', 'football_goal', 'basketball_hoop', 'pool_ladder', 'street_light_gooseneck', 'bollard', 'railing', 'playground_slide', 'playground_swing', 'guardrail', 'fence_wire', 'power_pole', 'power_pole_mv'] as const;
/** Section length (m, manifest lengthM) of the types tiled end to end along a line; their height slot is the rise over the section. */
export const SECTION_M = { guardrail: 4, fence_wire: 3 } as const;
/** Street-light types: single, double, gooseneck, and the tall electricity pole with its lamp (lit at night, lamps in LAMPS). */
export const LIGHT_TYPES = new Set((['street_light_single', 'street_light_double', 'street_light_gooseneck', 'power_pole_mv'] as const).map((k) => PROP_TYPES.indexOf(k)));
export type PropType = (typeof PROP_TYPES)[number];
/** Floats per prop: type index, x, elevation, z (Three.js frame), yaw (Three.js rotation.y for the model's front), height m
 * (railing: segment length; SECTION_M types: rise from the section's start to its end). */
export const PROP_STRIDE = 6;

/** Landmark parts (manifest landmarks/landmarkParts): per building id, parts placed on the ground or on a part's roof. */
export interface LandmarkItem { part: string; x: number; y: number; yawDeg: number; on: 'ground' | 'roof'; roofPart?: string }
/** Props for landmark parts: type = PROP_TYPES.length + index of the part name; yaw is the model's own rotation.y. */
export function landmarkProps(t: TileData, hAt: Height, items: Record<string, LandmarkItem[]>, partNames: string[], roofTop: (buildingId: string, part: string) => number | undefined): number[] {
  const out: number[] = [];
  for (const b of t.buildings) for (const it of items[b.id] ?? []) {
    const k = partNames.indexOf(it.part);
    if (k < 0) continue;
    const z = it.on === 'roof' ? roofTop(b.id, it.roofPart ?? 'main') ?? hAt(it.x, it.y) : hAt(it.x, it.y);
    out.push(PROP_TYPES.length + k, it.x, z, -it.y, (it.yawDeg * Math.PI) / 180, 0);
  }
  return out;
}

type Height = (x: number, y: number) => number;
interface Light { x: number; y: number; h: number; arms: number; facing: number; kind: string; ring?: boolean; style?: string }
interface Junction { x: number; y: number; signal?: boolean; legs: { dir: XY; width: number; drive: boolean }[]; ring_zone?: boolean }
interface BusStop { x: number; y: number; facing: number; shelter?: boolean; bench?: boolean; ring_zone?: boolean }
interface Crossing { x: number; y: number; ang: number; road_w: number; kind: string }

/** Three.js yaw that turns a model's front (+Z) to face data-frame direction (dx, dy). */
export const yawFor = (dx: number, dy: number) => Math.atan2(dx, -dy);

export function propList(t: TileData & { lights?: Light[]; junctions?: Junction[]; bus_stops?: BusStop[]; crossings?: Crossing[]; bollards?: { x: number; y: number }[]; railings?: { pts: XY[] }[]; guardrails?: { pts: XY[] }[]; wire_fences?: { pts: XY[] }[]; poles?: PoleData[]; play_equipment?: { type: string; x: number; y: number; facing: number }[] }, hAt: Height): Float32Array {
  const out: number[] = [];
  const put = (type: PropType, x: number, y: number, dx: number, dy: number, h: number) => out.push(PROP_TYPES.indexOf(type), x, hAt(x, y), -y, yawFor(dx, dy), h);
  const deg = (a: number): XY => [Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180)];
  for (const l of t.lights ?? []) {
    if (l.ring) continue;
    const [dx, dy] = deg(l.facing);
    // Model by the data's style (gooseneck / galvanised / double), else by arms.
    const type: PropType = l.style === 'gooseneck' ? 'street_light_gooseneck' : l.style === 'double' || l.arms >= 2 || l.kind === 'median' ? 'street_light_double' : 'street_light_single';
    put(type, l.x, l.y, dx, dy, l.h);
  }
  // Traffic lights: on each driven leg of a signalised junction, on the kerb to the right of incoming traffic.
  for (const j of t.junctions ?? []) {
    if (!j.signal || j.ring_zone) continue;
    for (const leg of j.legs) {
      if (!leg.drive) continue;
      const [ux, uy] = leg.dir, d = leg.width / 2 + 4, side = leg.width / 2 + 0.8;
      const x = j.x + ux * d - uy * side, y = j.y + uy * d + ux * side;
      put('traffic_light', x, y, ux, uy, 4.5); // faces incoming traffic (which drives towards the junction)
    }
  }
  for (const c of t.crossings ?? []) {
    if (c.kind !== 'signal') continue;
    const [ux, uy] = deg(c.ang), vx = -uy, vy = ux, off = c.road_w / 2 + 0.6;
    put('ped_light', c.x + vx * off, c.y + vy * off, -vx, -vy, 2.8);
    put('ped_light', c.x - vx * off, c.y - vy * off, vx, vy, 2.8);
  }
  for (const b of t.bus_stops ?? []) {
    if (b.ring_zone) continue;
    const [fx, fy] = deg(b.facing); // from the stop towards the road
    if (b.shelter) put('bus_shelter', b.x - fx * 1.2, b.y - fy * 1.2, fx, fy, 2.6);
    put('bus_pole', b.x + fx * 0.6 - fy * 2.2, b.y + fy * 0.6 + fx * 2.2, fx, fy, 2.8);
    if (b.bench && !b.shelter) put('bench', b.x - fx * 0.6, b.y - fy * 0.6, fx, fy, 0.85);
    put('bin_green', b.x - fy * 3.2 - fx * 0.2, b.y + fx * 3.2 - fy * 0.2, fx, fy, 1.05);
  }
  // Sports: goals at the ends of football pitches, hoops at the ends of basketball courts, ladders in pools.
  for (const a of t.areas as (TileData['areas'][number] & { sport_guess?: string })[]) {
    if (a.ring_zone) continue;
    const ob = orientedBox(a.ring), [ux, uy] = ob.u;
    if (a.kind === 'pitch' && (a.sport_guess === 'football' || a.sport_guess === 'basketball')) {
      const type: PropType = a.sport_guess === 'football' ? 'football_goal' : 'basketball_hoop', e = ob.a - (type === 'football_goal' ? 1.6 : 1.2);
      for (const s of [-1, 1]) put(type, ob.c[0] + ux * e * s, ob.c[1] + uy * e * s, -ux * s, -uy * s, type === 'football_goal' ? 2 : 3.5);
    } else if (a.kind === 'pool') {
      // On the water's edge at deck height, near a corner of the longest side (not a side cut by the tile border).
      const { ring, inner, z } = poolDeck(a, hAt), S = t.bounds ? [t.bounds[0], t.bounds[2]] : [], T = t.bounds ? [t.bounds[1], t.bounds[3]] : [];
      const cut = (p: XY, q: XY) => S.some((s) => Math.abs(p[0] - s) < 0.1 && Math.abs(q[0] - s) < 0.1) || T.some((s) => Math.abs(p[1] - s) < 0.1 && Math.abs(q[1] - s) < 0.1);
      let best = -1, len = 0;
      inner.forEach((p, i) => { const k = (i + 1) % inner.length, q = inner[k], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > len && !cut(ring[i], ring[k])) { len = l; best = i; } });
      if (best < 0) continue;
      const p = inner[best], q = inner[(best + 1) % inner.length], sx = (q[0] - p[0]) / len, sy = (q[1] - p[1]) / len, d = Math.min(1.2, len / 2);
      out.push(PROP_TYPES.indexOf('pool_ladder'), p[0] + sx * d, z, -(p[1] + sy * d), yawFor(-sy, sx), 0.9); // ccw: water on the left
    }
  }
  for (const b of t.bollards ?? []) put('bollard', b.x, b.y, 0, -1, 0.85);
  // Railings: one stretched piece per polyline segment (height slot = segment length; model length along x).
  for (const r of t.railings ?? []) for (let i = 0; i < r.pts.length - 1; i++) {
    const [ax, ay] = r.pts[i], [bx, by] = r.pts[i + 1], l = Math.hypot(bx - ax, by - ay);
    if (l < 0.3) continue;
    const sx = (bx - ax) / l, sy = (by - ay) / l;
    put('railing', (ax + bx) / 2, (ay + by) / 2, sy, -sx, l);
  }
  for (const e of t.play_equipment ?? []) {
    const [dx, dy] = deg(e.facing);
    if (e.type === 'slide' || e.type === 'swing') put(`playground_${e.type}`, e.x, e.y, dx, dy, e.type === 'slide' ? 3.2 : 2.3);
  }
  for (const p of t.poles ?? []) { const [dx, dy] = deg(p.yaw); put(p.kind === 'mv' ? 'power_pole_mv' : 'power_pole', p.x, p.y, dx, dy, p.kind === 'mv' ? 11.75 : 8.58); }
  const line = (type: keyof typeof SECTION_M, pts: XY[]) => {
    for (const [a, b] of sections(pts, SECTION_M[type])) put(type, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, b[1] - a[1], a[0] - b[0], hAt(b[0], b[1]) - hAt(a[0], a[1]));
  };
  for (const g of t.guardrails ?? []) line('guardrail', g.pts);
  for (const f of t.wire_fences ?? []) line('fence_wire', f.pts);
  return new Float32Array(out);
}

/** The tile's electricity poles for the cables (wires.ts), placed and turned like their props. */
export const polesOf = (t: TileData & { poles?: PoleData[] }, hAt: Height): Pole[] => (t.poles ?? []).map((p) => {
  const a = (p.yaw * Math.PI) / 180;
  return { x: p.x, y: hAt(p.x, p.y), z: -p.y, rot: yawFor(Math.cos(a), Math.sin(a)), kind: p.kind, line: p.line, seq: p.seq };
});

/** Start and end of each fixed-length section along a line: runs between sharp corners (> 25 degrees) are filled
 * end to end, the sections overlapping a little when the run is not a whole number of them (never stretched). */
export function sections(pts: XY[], L: number): [XY, XY][] {
  const p = pts.filter((q, i) => !i || Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]) > 0.01), out: [XY, XY][] = [];
  for (let i = 0; i < p.length - 1;) {
    const s = [0]; let j = i;
    do { j++; s.push(s[s.length - 1] + Math.hypot(p[j][0] - p[j - 1][0], p[j][1] - p[j - 1][1])); }
    while (j < p.length - 1 && Math.abs(turn(p[j - 1], p[j], p[j + 1])) < 0.44);
    const T = s[s.length - 1], n = Math.max(1, Math.ceil(T / L - 0.02)), run = i;
    const at = (d: number): XY => {
      let k = 1; while (k < s.length - 1 && s[k] < d) k++;
      const f = (d - s[k - 1]) / (s[k] - s[k - 1]), a = p[run + k - 1], b = p[run + k];
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    };
    if (T >= L / 2) for (let k = 0; k < n; k++) {
      const d = n > 1 ? ((T - L) * k) / (n - 1) : (T - L) / 2; // d < 0 or past the end: runs on straight
      out.push([at(d), at(d + L)]);
    }
    i = j;
  }
  return out;
}
const turn = (a: XY, b: XY, c: XY) => {
  const ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - b[0], vy = c[1] - b[1];
  return Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
};
