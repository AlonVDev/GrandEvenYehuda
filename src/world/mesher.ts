// Turns one tile's JSON into geometry arrays. Pure (no DOM), so it runs in the worker and in node tests.
import { ShapeUtils, Vector2 } from 'three';
import {
  GRID, STEP, Soup, centroid, closestOnSegment, heightAt, inPolygon, meshHeightAt, orientedBox, pointInRing, rgb, rng, signedArea,
} from './geom.ts';
import type { Building, MapLabel, Poi, Road, TileData, XY } from './types.ts';

type V3 = [number, number, number];
type Height = (x: number, y: number) => number;

export const CAR_ROADS = new Set([
  'motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'residential', 'living_street', 'service', 'unclassified',
  'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link',
]);
const ROAD_COLOR: Record<string, string> = { motorway: '#45464b', trunk: '#45464b', primary: '#48494e', secondary: '#4b4c51', tertiary: '#4e4f54', service: '#5d5d61', living_street: '#77706a' };
const roadColor = (k: string) => ROAD_COLOR[k.replace('_link', '')] ?? '#525357';
// Major roads sit a little higher so they win where they overlap minor ones at junctions.
const roadLift = (k: string) => (/motorway|trunk|primary|secondary/.test(k) ? 0.12 : k === 'service' ? 0.07 : 0.09);

const WALLS = ['#f3ede0', '#efe6d4', '#f7f4ec', '#e9dcc3', '#ddd0b6', '#efe3d8', '#e4e0d6'];
const FLAT_ROOFS = ['#a3a19b', '#b3b0a8', '#97958f', '#c4c0b6'];
const TILE_ROOFS = ['#b4553c', '#a84a35', '#c0613f', '#9c4634'];
const HOME_TYPES = new Set(['yes', 'house', 'detached', 'apartments', 'residential', 'semidetached_house', 'terrace']);

export const terrainFn = (t: TileData): Height => (x, y) => heightAt(t.terrain.cm, t.bounds[0], t.bounds[1], x, y);
/** The drawn ground (terrain mesh), for things that must not sink into it. */
export const groundFn = (t: TileData): Height => (x, y) => meshHeightAt(t.terrain.cm, t.bounds[0], t.bounds[1], x, y);

function ccw(r: XY[], want: boolean): XY[] { return (signedArea(r) > 0) === want ? r : r.slice().reverse(); }

/** Vertical walls along a ring (CCW ring: outward faces; CW hole ring: faces into the hole). */
function walls(s: Soup, r: XY[], z0: number, z1: number, color: [number, number, number]) {
  for (let i = 0; i < r.length; i++) {
    const p = r[i], q = r[(i + 1) % r.length];
    s.quad([p[0], p[1], z0], [q[0], q[1], z0], [q[0], q[1], z1], [p[0], p[1], z1], color);
  }
}

function cap(s: Soup, ring: XY[], holes: XY[][], z: number, color: [number, number, number]) {
  const v = (r: XY[]) => r.map((p) => new Vector2(p[0], p[1]));
  const all = [ring, ...holes].flat();
  for (const [a, b, c] of ShapeUtils.triangulateShape(v(ring), holes.map(v))) {
    s.triUp([all[a][0], all[a][1], z], [all[b][0], all[b][1], z], [all[c][0], all[c][1], z], color);
  }
}

/** Box on the ground plane rotated by axis u. */
function box(s: Soup, cx: number, cy: number, u: XY, hu: number, hv: number, z0: number, z1: number, color: [number, number, number]) {
  const v: XY = [-u[1], u[0]];
  const c = (su: number, sv: number): XY => [cx + u[0] * hu * su + v[0] * hv * sv, cy + u[1] * hu * su + v[1] * hv * sv];
  const r = [c(-1, -1), c(1, -1), c(1, 1), c(-1, 1)];
  walls(s, r, z0, z1, color);
  cap(s, r, [], z1, color);
}

/** Extrude one building. `far` = low-detail skyline version (flat top, no extras). */
export function building(s: Soup, b: Building, hAt: Height, far = false) {
  const rand = rng(b.id);
  const ring = ccw(b.ring, true);
  const holes = (b.holes ?? []).map((h) => ccw(h, false));
  const [cx, cy] = centroid(ring);
  const ground = hAt(cx, cy);
  const base = Math.min(...ring.map((p) => hAt(p[0], p[1]))) - 0.3; // walls start below ground, never float
  const top = ground + b.h;
  const wall = rgb(b.color ?? WALLS[Math.floor(rand() * WALLS.length)]);
  const box_ = orientedBox(ring);
  const area = Math.abs(signedArea(ring));
  const pitchedKind = b.roof !== 'flat';
  // shortcut: pitched roofs are built on the oriented bounding box, so only near-rectangular footprints get one;
  // others fall back to flat. Upgrade to a straight-skeleton roof when real roof data needs it.
  const pitched = pitchedKind && !far && !holes.length && area / (4 * box_.a * box_.b) > 0.8 && b.h > 3;
  const roofCol = rgb(b.roof_color ?? (pitched ? TILE_ROOFS : FLAT_ROOFS)[Math.floor(rand() * 4)]);
  if (far) {
    const z = pitchedKind ? top - Math.min(2, b.h * 0.3) : top;
    walls(s, ring, base, z, wall);
    for (const h of holes) walls(s, h, base, z, wall);
    cap(s, ring, holes, z, roofCol);
    return;
  }
  // Heights in the data are floors x 3.1 m + 1 m for the roof (data/scripts/improve_heights.py), so a pitched roof
  // takes only that 1 m from the walls and rises above `h`; before, it ate up to 4 m and two-storey houses had
  // one-and-a-half-storey walls.
  const roofH = pitched ? Math.min(Math.max(box_.b * 0.6, 1), 3.5) : 0;
  const eave = top - Math.min(roofH, 1), ridge = eave + roofH;
  walls(s, ring, base, eave, wall);
  for (const h of holes) walls(s, h, base, eave, wall);
  if (pitched) return pitchedRoof(s, box_, eave, ridge, b.roof === 'gabled', roofCol, wall);
  cap(s, ring, holes, eave, roofCol);
  // Solar water heater (dud shemesh) on most flat home roofs: panel facing south plus a white tank.
  const homeSized = area > 50 && area < 500 && HOME_TYPES.has(b.type);
  if (homeSized && rand() < 0.65 && [[-2, -2], [2, -2], [2, 2], [-2, 2]].every(([dx, dy]) => inPolygon(cx + dx, cy + dy, ring, holes))) {
    s.quad([cx - 1, cy - 1.2, eave + 0.2], [cx + 1, cy - 1.2, eave + 0.2], [cx + 1, cy + 0.2, eave + 1], [cx - 1, cy + 0.2, eave + 1], rgb('#2b3f63'));
    box(s, cx, cy + 0.7, [1, 0], 0.8, 0.3, eave, eave + 0.9, rgb('#f2f2ee'));
  }
}

function pitchedRoof(s: Soup, bx: ReturnType<typeof orientedBox>, eave: number, top: number, gabled: boolean, roof: [number, number, number], wall: [number, number, number]) {
  const { c, u } = bx;
  const v: XY = [-u[1], u[0]];
  const a = bx.a + 0.4, b = bx.b + 0.4; // eave overhang
  const p = (su: number, sv: number, z: number): V3 => [c[0] + u[0] * su + v[0] * sv, c[1] + u[1] * su + v[1] * sv, z];
  const ridge = gabled ? a : Math.max(a - b, 0);
  const P1 = p(-a, -b, eave), P2 = p(a, -b, eave), P3 = p(a, b, eave), P4 = p(-a, b, eave);
  const R1 = p(-ridge, 0, top), R2 = p(ridge, 0, top);
  s.quad(P1, P2, R2, R1, roof);
  s.quad(P3, P4, R1, R2, roof);
  s.tri(P2, P3, R2, gabled ? wall : roof);
  s.tri(P4, P1, R1, gabled ? wall : roof);
}

/** Car roads as ribbons draped on the terrain, resampled every 4 m. */
export function roads(s: Soup, list: Road[], hAt: Height) {
  for (const r of list) {
    if (!CAR_ROADS.has(r.kind) || r.tunnel) continue;
    const pts: XY[] = [];
    for (let i = 0; i < r.pts.length - 1; i++) {
      const a = r.pts[i], b = r.pts[i + 1];
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4));
      for (let k = 0; k < n; k++) pts.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
    }
    pts.push(r.pts[r.pts.length - 1]);
    if (pts.length < 2) continue;
    const hw = r.w / 2, lift = roadLift(r.kind), col = rgb(roadColor(r.kind));
    const edge = pts.map((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nx = -(b[1] - a[1]) / len, ny = (b[0] - a[0]) / len;
      const L: XY = [p[0] + nx * hw, p[1] + ny * hw], R: XY = [p[0] - nx * hw, p[1] - ny * hw];
      return [[L[0], L[1], hAt(L[0], L[1]) + lift], [R[0], R[1], hAt(R[0], R[1]) + lift]] as [V3, V3];
    });
    for (let i = 0; i < edge.length - 1; i++) {
      const [L0, R0] = edge[i], [L1, R1] = edge[i + 1];
      s.triUp(L0, R0, R1, col);
      s.triUp(L0, R1, L1, col);
    }
  }
}

/** 33x33 terrain grid in Three.js frame; uv row 0 = north edge (texture flipY = false). */
export function ground(t: TileData) {
  const [x0, y0] = t.bounds, n = GRID;
  const pos = new Float32Array(n * n * 3), uv = new Float32Array(n * n * 2), index = new Uint32Array((n - 1) * (n - 1) * 6);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i;
    pos.set([x0 + i * STEP, t.terrain.cm[k] / 100, -(y0 + j * STEP)], k * 3);
    uv.set([i / (n - 1), 1 - j / (n - 1)], k * 2);
  }
  let o = 0;
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
    const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
    index.set([a, b, d, a, d, c], o); o += 6;
  }
  return { pos, uv, index };
}

const TREE_DENSITY: Record<string, number> = { forest: 1 / 60, park: 1 / 220, cemetery: 1 / 200, playground: 1 / 300, nature: 1 / 350, scrub: 1 / 400, residential: 1 / 450, grass: 1 / 600, education: 1 / 500, religious: 1 / 400 };

/** Floats per tree in trees(): x, elevation, z (Three.js frame), crown radius m, height m, rotation, species index. */
export const TREE_STRIDE = 7;
/** Species codes (data `trees_sp`, data/README.md "Tree species") in index order. */
export const SPECIES = ['ficus', 'washingtonia', 'canary', 'olive', 'cypress', 'citrus', 'jacaranda', 'pine', 'eucalyptus'] as const;
export type Species = (typeof SPECIES)[number];

const hash = (x: number, y: number, k: number) => Math.abs((Math.sin(x * 12.9898 + y * 78.233 + k * 37.719) * 43758.5453) % 1);

/** Own height range (m) of the tall species: taller within it for a wider crown, with a fixed spread. */
const TALL: Partial<Record<Species, [number, number]>> = { jacaranda: [7, 10], pine: [9, 14], eucalyptus: [14, 20] };

/** Crown radius and height (m) for a tree of a species with the data's canopy radius, with a fixed spread so
 * neighbours differ. Broadleaf trees: height from the crown (3.5 m crown -> about 7.8 m); palms and cypresses
 * keep their own shape whatever the canopy blob says. */
export function treeSize(x: number, y: number, r: number, sp: Species = 'ficus'): [number, number] {
  const a = hash(x, y, 1), b = hash(x, y, 2);
  if (sp === 'washingtonia') return [1.8 * (0.85 + 0.3 * b), 12 * (0.7 + 0.6 * a)];
  if (sp === 'canary') return [Math.min(3.2, Math.max(2, r * 0.8)) * (0.9 + 0.2 * b), 6 * (0.7 + 0.6 * a)];
  if (sp === 'cypress') return [Math.min(1.3, Math.max(0.7, r * 0.3)) * (0.9 + 0.2 * b), Math.min(15, 6 + r * 1.6) * (0.85 + 0.3 * a)];
  const tall = TALL[sp];
  if (tall) {
    // The crown follows the data, within the species' proportions (no 14 m tree with a 1.5 m crown).
    const h = tall[0] + (tall[1] - tall[0]) * (0.5 * a + 0.5 * Math.min(1, r / 6));
    return [Math.min(h * 0.6, Math.max(h * 0.25, r)) * (0.92 + 0.16 * b), h];
  }
  const height = Math.min(14, Math.max(3.5, 2.5 + 1.5 * r)) * (0.88 + 0.24 * a);
  return [r * (0.92 + 0.16 * b), sp === 'olive' || sp === 'citrus' ? Math.min(height, 2 + r * 1.3) : height];
}

const PLACEHOLDER: Record<string, Species[]> = { forest: ['pine', 'pine', 'cypress', 'eucalyptus'], park: ['ficus', 'jacaranda', 'olive', 'pine'], cemetery: ['cypress', 'pine'], nature: ['olive', 'pine', 'eucalyptus'], scrub: ['olive', 'olive', 'pine'] };

/** Real trees (trees_v2 with crown radius and trees_sp species, plus ring trees outside the edge as decor) and,
 * only on tiles without full canopy data (`trees_complete`), placeholders scattered by area kind (seeded). */
export function trees(t: TileData, hAt: Height): Float32Array {
  const out: number[] = [];
  const add = (x: number, y: number, r: number, sp: Species) => {
    const [cr, h] = treeSize(x, y, r, sp);
    out.push(x, hAt(x, y), -y, cr, h, (x * 7 + y) % 6.28, Math.max(0, SPECIES.indexOf(sp)));
  };
  const real = (v2?: [number, number, number][], v1?: XY[]) => v2 ?? (v1 ?? []).map(([x, y]) => [x, y, 1.8] as [number, number, number]);
  const spOf = (list: string[] | undefined, i: number, x: number, y: number): Species =>
    (SPECIES as readonly string[]).includes(list?.[i] ?? '') ? (list![i] as Species) : hash(x, y, 3) < 0.6 ? 'ficus' : 'olive';
  real(t.trees_v2, t.trees).forEach(([x, y, r], i) => add(x, y, r, spOf(t.trees_sp, i, x, y)));
  real(t.ring_trees_v2, t.ring_trees).forEach(([x, y, r], i) => add(x, y, r, spOf(t.ring_trees_sp, i, x, y)));
  if (t.trees_complete) return new Float32Array(out); // canopy data covers this tile: real trees only
  const rand = rng(`trees${t.ix},${t.iy}`);
  const segs: { a: XY; b: XY; r: number }[] = [];
  for (const r of [...t.roads, ...t.sidewalks]) for (let i = 0; i < r.pts.length - 1; i++) segs.push({ a: r.pts[i], b: r.pts[i + 1], r: r.w / 2 + 1.5 });
  const blocked = (x: number, y: number) =>
    t.buildings.some((b) => pointInRing(x, y, b.ring)) || segs.some((s) => closestOnSegment(x, y, s.a, s.b).d2 < s.r * s.r);
  let budget = 600;
  for (const a of t.areas) {
    const dens = TREE_DENSITY[a.kind];
    if (!dens) continue;
    const pool = PLACEHOLDER[a.kind] ?? ['olive', 'ficus', 'citrus'];
    const xs = a.ring.map((p) => p[0]), ys = a.ring.map((p) => p[1]);
    const minX = Math.min(...xs), minY = Math.min(...ys), w = Math.max(...xs) - minX, h = Math.max(...ys) - minY;
    const tries = Math.min(Math.round(Math.abs(signedArea(a.ring)) * dens * 1.3), budget * 3);
    for (let i = 0; i < tries && budget > 0; i++) {
      const x = minX + rand() * w, y = minY + rand() * h;
      if (!inPolygon(x, y, a.ring, a.holes) || blocked(x, y)) continue;
      add(x, y, 1.5 + rand() * 2.5, pool[Math.floor(rand() * pool.length)]);
      budget--;
    }
  }
  return new Float32Array(out);
}

/** Named POIs that get a sign board. Bus stops and road features do not. */
export const signPois = (t: TileData): Poi[] =>
  t.pois.filter((p) => p.name && !p.ring && !/^(public_transport|highway):/.test(p.kind)).slice(0, 31);

/** Name boards written in a building spec (e.g. the council's name): a point just inside the main facade's middle,
 * so signs() puts the board on that wall. Shop/POI boards are not drawn any more (owner, 2026-12-16). */
export function specSigns(t: TileData, lang: Lang): Poi[] {
  const out: Poi[] = [];
  for (const b of t.buildings as (Building & { spec?: { signs?: { text?: string; text_en?: string }[]; main_facade?: { edge?: number } } })[]) {
    const list = b.spec?.signs ?? [];
    if (!list.length) continue;
    const r = b.ring, e = b.spec?.main_facade?.edge ?? b.street_edge?.i ?? 0, p = r[e % r.length], q = r[(e + 1) % r.length];
    const [cx, cy] = centroid(r), mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, d = Math.hypot(cx - mx, cy - my) || 1;
    list.forEach((sg, k) => {
      const text = lang === 'en' ? sg.text_en ?? sg.text : sg.text;
      if (text) out.push({ id: `${b.id}_sign${k}`, kind: 'spec:sign', x: mx + ((cx - mx) / d) * 0.5, y: my + ((cy - my) / d) * 0.5, name: text });
    });
  }
  return out.slice(0, 31);
}

export const SIGN_CELL = { w: 256, h: 64, cols: 2 };
/** Atlas cell rect in pixels; cell 0 is a solid colour used for posts and backs. */
export const signCell = (i: number) => ({ x: (i % SIGN_CELL.cols) * SIGN_CELL.w, y: Math.floor(i / SIGN_CELL.cols) * SIGN_CELL.h });
export const atlasSize = (n: number) => ({ w: SIGN_CELL.w * SIGN_CELL.cols, h: Math.ceil((n + 1) / SIGN_CELL.cols) * SIGN_CELL.h });

export type Lang = 'he' | 'en';
export interface Junction { x: number; y: number; streets: { name: string; text: string; dx: number; dy: number; w: number }[] }

/** Junctions where two or more named streets meet (shared OSM node), merged within 25 m, at most 3 blades each.
 * Only nodes inside this tile, so a junction on the border is built once. */
export function junctions(t: TileData, lang: Lang): Junction[] {
  const [x0, y0, x1, y1] = t.bounds;
  const at = new Map<number, Junction>();
  for (const r of t.roads) {
    if (!r.name || !r.nodes || r.ring) continue; // no street signs outside the play area
    const text = lang === 'en' ? r.name_en ?? r.name : r.name;
    r.nodes.forEach((id, i) => {
      const p = r.pts[i], q = r.pts[i + 1] ?? r.pts[i - 1];
      if (id == null || !q) return;
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      let j = at.get(id);
      if (!j) at.set(id, (j = { x: p[0], y: p[1], streets: [] }));
      if (!j.streets.some((s) => s.name === r.name)) j.streets.push({ name: r.name!, text, dx: (q[0] - p[0]) / len, dy: (q[1] - p[1]) / len, w: r.w });
    });
  }
  const out: Junction[] = [];
  for (const j of at.values()) {
    if (j.streets.length < 2 || j.x < x0 || j.x >= x1 || j.y < y0 || j.y >= y1) continue;
    const near = out.find((o) => (o.x - j.x) ** 2 + (o.y - j.y) ** 2 < 25 * 25);
    if (!near) { out.push(j); continue; }
    for (const s of j.streets) if (!near.streets.some((n) => n.name === s.name)) near.streets.push(s);
  }
  for (const j of out) j.streets = j.streets.slice(0, 3);
  return out;
}

export interface SignText { text: string; street: boolean }

/** POI boards (on the nearest wall when inside a building, otherwise on a post facing the nearest road)
 * and street-name poles at junctions, all in one atlas so a tile draws its signs in one call. */
export function signs(t: TileData, hAt: Height, pois: Poi[], streets: Junction[] = []) {
  const texts: SignText[] = pois.map((p) => ({ text: p.name!, street: false }));
  const cellOf = new Map<string, number>();
  for (const j of streets) for (const s of j.streets) if (!cellOf.has(s.text)) { cellOf.set(s.text, texts.length + 1); texts.push({ text: s.text, street: true }); }
  const atlas = atlasSize(texts.length);
  const pos: number[] = [], uv: number[] = [];
  const push = (p: V3, u: number, v: number) => { pos.push(p[0], p[2], -p[1]); uv.push(u / atlas.w, v / atlas.h); };
  const solid = (p: V3) => push(p, 8, 8);
  const quadSolid = (a: V3, b: V3, c: V3, d: V3) => { for (const p of [a, b, c, a, c, d]) solid(p); };
  const post = (x: number, y: number, g: number, z: number, r: number) => {
    const px = (dx: number, dy: number, zz: number): V3 => [x + dx, y + dy, zz];
    quadSolid(px(-r, -r, g), px(r, -r, g), px(r, -r, z), px(-r, -r, z));
    quadSolid(px(r, -r, g), px(r, r, g), px(r, r, z), px(r, -r, z));
    quadSolid(px(r, r, g), px(-r, r, g), px(-r, r, z), px(r, r, z));
    quadSolid(px(-r, r, g), px(-r, -r, g), px(-r, -r, z), px(-r, r, z));
    quadSolid(px(-r, -r, z), px(r, -r, z), px(r, r, z), px(-r, r, z));
  };
  /** Board centred at (x, y, z); (rx, ry) is the reader's right on the front. Back shows the text mirrored-correct or plain. */
  const board = (x: number, y: number, z: number, rx: number, ry: number, hw: number, hh: number, cell: number, backText: boolean) => {
    const c = signCell(cell);
    const u0 = c.x + 2, u1 = c.x + SIGN_CELL.w - 2, vt = c.y + 2, vb = c.y + SIGN_CELL.h - 2;
    const BL: V3 = [x - rx * hw, y - ry * hw, z - hh], BR: V3 = [x + rx * hw, y + ry * hw, z - hh];
    const TR: V3 = [x + rx * hw, y + ry * hw, z + hh], TL: V3 = [x - rx * hw, y - ry * hw, z + hh];
    push(BL, u0, vb); push(BR, u1, vb); push(TR, u1, vt);
    push(BL, u0, vb); push(TR, u1, vt); push(TL, u0, vt);
    if (!backText) { for (const p of [BL, TR, BR, BL, TL, TR]) solid(p); return; }
    // Seen from behind, BR is on the reader's left.
    push(BR, u0, vb); push(BL, u1, vb); push(TL, u1, vt);
    push(BR, u0, vb); push(TL, u1, vt); push(TR, u0, vt);
  };
  pois.forEach((poi, i) => {
    const home = t.buildings.find((b) => pointInRing(poi.x, poi.y, b.ring));
    let x = poi.x, y = poi.y, nx = 0, ny = -1, z: number;
    if (home) {
      const ring = ccw(home.ring, true);
      let best = { d2: Infinity, x: 0, y: 0, nx: 0, ny: 0 };
      ring.forEach((p, k) => {
        const q = ring[(k + 1) % ring.length], c = closestOnSegment(poi.x, poi.y, p, q);
        const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
        if (c.d2 < best.d2) best = { ...c, nx: (q[1] - p[1]) / len, ny: -(q[0] - p[0]) / len };
      });
      ({ nx, ny } = best);
      x = best.x + nx * 0.08; y = best.y + ny * 0.08;
      z = hAt(best.x, best.y) + Math.min(3.2, home.h * 0.55);
    } else {
      let best = { d2: Infinity, x: poi.x, y: poi.y - 1 };
      for (const r of t.roads) for (let k = 0; k < r.pts.length - 1; k++) {
        const c = closestOnSegment(poi.x, poi.y, r.pts[k], r.pts[k + 1]);
        if (c.d2 < best.d2) best = c;
      }
      const len = Math.hypot(best.x - poi.x, best.y - poi.y) || 1;
      nx = (best.x - poi.x) / len; ny = (best.y - poi.y) / len;
      const g = hAt(x, y);
      z = g + 2.6;
      post(x, y, g, z, 0.06);
      x += nx * 0.1; y += ny * 0.1;
    }
    board(x, y, z, -ny, nx, 1.3, 0.33, i + 1, false);
  });
  for (const j of streets) {
    // Pole on the corner between the first two streets, clear of both carriageways.
    const [a, b] = j.streets;
    let bx = a.dx + b.dx, by = a.dy + b.dy;
    const bl = Math.hypot(bx, by);
    if (bl < 0.2) { bx = -a.dy; by = a.dx; } else { bx /= bl; by /= bl; }
    const off = (Math.max(...j.streets.map((s) => s.w)) / 2 + 1) * 1.45;
    const x = j.x + bx * off, y = j.y + by * off, g = hAt(x, y);
    const top = g + 2.5 + j.streets.length * 0.46;
    post(x, y, g, top, 0.05);
    j.streets.forEach((s, k) => {
      // Each blade runs along its own street and sticks out from the pole.
      const z = g + 2.5 + k * 0.46 + 0.21;
      board(x + s.dx * 1, y + s.dy * 1, z, s.dx, s.dy, 1, 0.2, cellOf.get(s.text)!, true); // cartoon-sized: 2 m x 0.4 m
    });
  }
  return { pos: new Float32Array(pos), uv: new Float32Array(uv), atlas, texts };
}

/** Labels for the big map: one per named street piece (on its longest segment), house numbers and POI names. */
export function mapLabels(t: TileData, lang: Lang): MapLabel[] {
  const out: MapLabel[] = [];
  for (const r of t.roads) {
    if (!r.name || r.ring || r.pts.length < 2) continue;
    let best = 0, len = 0;
    for (let i = 0; i < r.pts.length - 1; i++) {
      const l = Math.hypot(r.pts[i + 1][0] - r.pts[i][0], r.pts[i + 1][1] - r.pts[i][1]);
      if (l > len) { len = l; best = i; }
    }
    if (len < 15) continue;
    const [a, b] = [r.pts[best], r.pts[best + 1]];
    out.push({ kind: 'street', x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, text: lang === 'en' ? r.name_en ?? r.name : r.name, angle: Math.atan2(b[1] - a[1], b[0] - a[0]) });
  }
  for (const b of t.buildings) {
    const num = b.addr?.match(/\d+\S*$/)?.[0];
    if (num) { const [x, y] = centroid(b.ring); out.push({ kind: 'house', x, y, text: num }); }
  }
  for (const p of t.pois) if (p.name && !p.ring && !/^(public_transport|highway):/.test(p.kind)) out.push({ kind: 'poi', x: p.x, y: p.y, text: lang === 'en' ? p.name_en ?? p.name : p.name });
  return out;
}

/** Ids that must never be crime or fight targets: named buildings, named POIs and the buildings holding them. */
export function protectedIds(t: TileData): string[] {
  const ids = new Set<string>();
  for (const b of t.buildings) if (b.name) ids.add(b.id);
  for (const p of t.pois) {
    if (!p.name && !p.protected) continue;
    ids.add(p.id);
    const home = t.buildings.find((b) => pointInRing(p.x, p.y, b.ring));
    if (home) ids.add(home.id);
  }
  return [...ids];
}

/** Nearest point on a car road inside the play area to (x, y) within this tile, or null. Ring roads are decor. */
export function nearestRoad(t: TileData, x: number, y: number) {
  let best: { d2: number; x: number; y: number } | null = null;
  for (const r of t.roads) {
    if (!CAR_ROADS.has(r.kind) || r.ring) continue;
    for (let k = 0; k < r.pts.length - 1; k++) {
      const c = closestOnSegment(x, y, r.pts[k], r.pts[k + 1]);
      if (!best || c.d2 < best.d2) best = c;
    }
  }
  return best;
}
