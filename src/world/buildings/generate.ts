// Building generator (docs/plans/generator.md): each building from its exact footprint, the tile record and the
// optional compact spec. Two outputs per tile: `mass` (walls with shader-painted windows, roofs, parapets, pilotis,
// also the physics collider) and `detail` (window sills and shutter boxes, doors, balconies, AC units,
// roof equipment, plot walls, fences, gates, hedges), drawn only near the player; it collides too. Pure: runs in the worker and in node tests.
import { ShapeUtils, Vector2 } from 'three';
import { centroid, orientedBox, pointInRing, rgb, rng, signedArea } from '../geom.ts';
import type { Building, Plot, Poi, XY } from '../types.ts';
import { BSoup, type Paint, type RGB, type V3, type Win } from './bsoup.ts';
import { type Facade, type Resolved, facades, resolve, streetNormal } from './spec.ts';

export type Height = (x: number, y: number) => number;
/** Texture layer per material name (public/models/manifest.json). */
export type Layers = Record<string, number>;
export const DEFAULT_LAYERS: Layers = { flat: 0, metal: 0, glass: 0, plaster: 1, plaster_cool: 1, stone: 2, concrete: 3, clay_tile: 4, bitumen: 5, asphalt: 6, paving: 7, brick: 8 };

const WINDOW_BAY = 3.2;
/** Window band inside a floor; shared with the shader in material.ts. */
export const sillOf = (shop: boolean) => (shop ? 0.3 : 0.9);
export const topOf = (fh: number, shop: boolean) => (shop ? fh - 0.4 : Math.min(fh - 0.45, 2.3));

const shade = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];
const ccw = (r: XY[], want: boolean): XY[] => ((signedArea(r) > 0) === want ? r : r.slice().reverse());
const len = (p: XY, q: XY) => Math.hypot(q[0] - p[0], q[1] - p[1]);
const outward = (p: XY, q: XY): XY => { const L = len(p, q) || 1; return [(q[1] - p[1]) / L, -(q[0] - p[0]) / L]; };

/** Miter offset of a CCW ring (d > 0 outward), miter capped so sharp corners don't spike. */
export function offsetRing(r: XY[], d: number): XY[] {
  const n = r.length;
  return r.map((p, i) => {
    const a = r[(i - 1 + n) % n], b = r[(i + 1) % n];
    const n1 = outward(a, p), n2 = outward(p, b);
    let mx = n1[0] + n2[0], my = n1[1] + n2[1];
    const ml = Math.hypot(mx, my) || 1; mx /= ml; my /= ml;
    const k = d / Math.max(0.35, mx * n1[0] + my * n1[1]);
    return [p[0] + mx * k, p[1] + my * k];
  });
}

/** Split a near-rectilinear footprint into at most 6 rectangles in its own axis frame (for pitched roofs). */
export function rectangles(ring: XY[]): { c: XY; u: XY; a: number; b: number }[] | null {
  const ob = orientedBox(ring), u = ob.u, v: XY = [-u[1], u[0]];
  const loc = ring.map((p): XY => [p[0] * u[0] + p[1] * u[1], p[0] * v[0] + p[1] * v[1]]);
  for (let i = 0; i < loc.length; i++) {
    const p = loc[i], q = loc[(i + 1) % loc.length], dx = Math.abs(q[0] - p[0]), dy = Math.abs(q[1] - p[1]), L = Math.hypot(dx, dy);
    if (L > 0.8 && Math.min(dx, dy) / L > 0.18) return null; // not axis-aligned within ~10 degrees
  }
  const cluster = (vals: number[]) => {
    const s = [...vals].sort((x, y) => x - y), out: number[][] = [];
    for (const x of s) { const last = out[out.length - 1]; if (last && x - last[last.length - 1] < 0.6) last.push(x); else out.push([x]); }
    return out.map((g) => g.reduce((a, b) => a + b, 0) / g.length);
  };
  const xs = cluster(loc.map((p) => p[0])), ys = cluster(loc.map((p) => p[1]));
  if (xs.length > 9 || ys.length > 9 || xs.length < 2 || ys.length < 2) return null;
  const inside = (i: number, j: number) => pointInRing((xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2, loc);
  const used = new Set<string>(), out: { c: XY; u: XY; a: number; b: number }[] = [];
  for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < xs.length - 1; i++) {
    if (used.has(`${i},${j}`) || !inside(i, j)) continue;
    let i2 = i; while (i2 + 1 < xs.length - 1 && inside(i2 + 1, j) && !used.has(`${i2 + 1},${j}`)) i2++;
    let j2 = j;
    while (j2 + 1 < ys.length - 1) { let ok = true; for (let k = i; k <= i2; k++) if (!inside(k, j2 + 1) || used.has(`${k},${j2 + 1}`)) ok = false; if (!ok) break; j2++; }
    for (let jj = j; jj <= j2; jj++) for (let k = i; k <= i2; k++) used.add(`${k},${jj}`);
    const cu = (xs[i] + xs[i2 + 1]) / 2, cv = (ys[j] + ys[j2 + 1]) / 2, a = (xs[i2 + 1] - xs[i]) / 2, b = (ys[j2 + 1] - ys[j]) / 2;
    const c: XY = [cu * u[0] + cv * v[0], cu * u[1] + cv * v[1]];
    out.push(a >= b ? { c, u, a, b } : { c, u: v, a: b, b: a });
    if (out.length > 6) return null;
  }
  return out.length ? out : null;
}

export interface GenContext { layers?: Layers; pois?: Poi[]; plot?: Plot; detail?: BSoup | null }

/** Generate one building into `mass` (and `ctx.detail`). Returns the resolved description (for tests and stats). */
export function generate(b: Building, hAt: Height, mass: BSoup, ctx: GenContext = {}): Resolved {
  const L = { ...DEFAULT_LAYERS, ...(ctx.layers ?? {}) }, detail = ctx.detail ?? null;
  const ring = ccw(b.ring, true), holes = (b.holes ?? []).map((h) => ccw(h, false));
  const area = Math.abs(signedArea(ring));
  const R = resolve(b, area, ctx.pois);
  const [cx, cy] = centroid(ring);
  const g = hAt(cx, cy), gmin = Math.min(...ring.map((p) => hAt(p[0], p[1]))) - 0.3;
  const rand = rng(`det${b.id}`);
  const wallCol = rgb(R.wall.colour), wallLayer = L[R.wall.material] ?? L.plaster;
  const fac = facades(ring, streetNormal(b));
  const top = g + R.wallTop, parapetTop = top + R.roof.parapet;
  const floor0 = R.base + R.pilotis; // floor 0 above the centroid ground

  // Bays per edge: the same numbers drive the shader windows and the detail sills.
  const bays = ring.map((p, i) => {
    const q = ring[(i + 1) % ring.length], l = len(p, q);
    if (R.windows.pattern === 'none' || l < 2.4) return { n: 0, bay: 0 };
    const want = R.windows.perFacade[fac[i]];
    const n = want != null ? Math.round(want * Math.min(1, l / longestOf(ring, fac, fac[i]))) : Math.max(1, Math.round(l / (R.windows.pattern === 'sparse' ? 7 : R.windows.pattern === 'ribbon' ? 1.6 : WINDOW_BAY)));
    return n > 0 ? { n, bay: l / n } : { n: 0, bay: 0 };
  });
  const shop = R.shopGround && !R.pilotis;

  // --- walls (exact footprint), plinth, pilotis ---
  const plinthPaint: Paint = { col: shade(wallCol, 0.82), layer: wallLayer };
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length], { bay } = bays[i];
    const win: Win = [R.floorH, bay, R.floors, floor0, R.windows.width, shop ? 1 : 0];
    if (R.pilotis) {
      mass.wall(p, q, top - R.floors * R.floorH, parapetTop, g, { col: wallCol, layer: wallLayer, win });
    } else {
      if (R.base > 0.05) mass.wall(p, q, gmin, g + R.base, g, plinthPaint);
      mass.wall(p, q, R.base > 0.05 ? g + R.base : gmin, parapetTop, g, { col: wallCol, layer: wallLayer, win });
    }
  });
  for (const h of holes) h.forEach((p, i) => mass.wall(p, h[(i + 1) % h.length], gmin, parapetTop, g, { col: wallCol, layer: wallLayer }));
  if (R.pilotis) pilotis(mass, ring, g, gmin, g + R.pilotis, wallCol, wallLayer, L);

  // --- roof ---
  const roofCol = rgb(R.roof.colour), roofLayer = L[R.roof.material] ?? L.concrete;
  if (R.roof.form === 'flat' || holes.length) {
    flatRoof(mass, ring, holes, top, R.roof.parapet, wallCol, wallLayer, roofCol, roofLayer, L);
  } else pitchedRoof(mass, b, ring, top, R, wallCol, wallLayer, roofCol, roofLayer);

  // --- plot walls, fences, gates, hedges (data plot outlines, owner decision D3) ---
  if (!detail) return R;
  // Plot walls are near-player detail: about 2/3 of a tile's triangles would otherwise be garden walls far away.
  // A plot barely larger than the footprint (thin plot) has no garden to wall in.
  if (ctx.plot && Math.abs(signedArea(ctx.plot.ring)) > area + 12) plotWalls(detail, ctx.plot, hAt, R, wallCol, L, rand);
  // --- detail: sills, shutter boxes, door, balconies, AC units, roof equipment ---
  const frame: Paint = { col: rgb('#e9e6df'), layer: L.flat };
  const shutter: Paint = { col: rgb('#d8d4cc'), layer: L.flat };
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length], { n, bay } = bays[i];
    if (!n) return;
    const l = len(p, q), u: XY = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], o = outward(p, q);
    for (let f = 0; f < R.floors; f++) {
      const isShop = shop && f === 0, fz = g + floor0 + f * R.floorH, ww = bay * (isShop ? 0.85 : R.windows.width);
      const sill = fz + sillOf(isShop), wtop = fz + topOf(R.floorH, isShop);
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) * bay, x = p[0] + u[0] * t, y = p[1] + u[1] * t;
        if (!isShop) detail.ledge(x, y, u, ww / 2 + 0.06, 0.1, sill - 0.06, sill, frame);
        if (R.windows.shutters && !isShop) detail.ledge(x, y, u, ww / 2 + 0.03, 0.14, wtop, wtop + 0.2, shutter);
      }
    }
  });
  door(detail, ring, fac, bays, g + R.base, R, shop, L);
  balconies(detail, ring, fac, bays, g + floor0, R, L);
  acUnits(detail, ring, fac, bays, g + floor0, R, L, rand);
  if (R.roof.form === 'flat' && !holes.length) roofEquipment(detail, ring, top, R, L, rand);
  return R;
}

const longestOf = (ring: XY[], fac: Facade[], f: Facade) => Math.max(1, ...ring.map((p, i) => (fac[i] === f ? len(p, ring[(i + 1) % ring.length]) : 0)));

function capRing(s: BSoup, ring: XY[], holes: XY[][], z: number, p: Paint, up = true) {
  const v = (r: XY[]) => r.map((q) => new Vector2(q[0], q[1]));
  const all = [ring, ...holes].flat();
  for (const [a, b, c] of ShapeUtils.triangulateShape(v(ring), holes.map(v))) s.flat([all[a][0], all[a][1], z], [all[b][0], all[b][1], z], [all[c][0], all[c][1], z], p, up);
}

function flatRoof(s: BSoup, ring: XY[], holes: XY[][], top: number, parapet: number, wallCol: RGB, wallLayer: number, roofCol: RGB, roofLayer: number, L: Layers) {
  capRing(s, ring, holes, top, { col: roofCol, layer: roofLayer });
  if (parapet <= 0) return;
  const inner = offsetRing(ring, -0.22), zt = top + parapet;
  const coping: Paint = { col: rgb('#d9d6cf'), layer: L.concrete };
  const outerCap = offsetRing(ring, 0.04);
  for (let i = 0; i < ring.length; i++) {
    const j = (i + 1) % ring.length;
    // inner face of the parapet (faces the roof), then the coping on top, slightly proud of the wall.
    s.wall(inner[j], inner[i], top, zt, top, { col: shade(wallCol, 0.92), layer: wallLayer });
    s.quad([outerCap[i][0], outerCap[i][1], zt + 0.06], [outerCap[j][0], outerCap[j][1], zt + 0.06], [inner[j][0], inner[j][1], zt + 0.06], [inner[i][0], inner[i][1], zt + 0.06],
      outerCap[i], outerCap[j], inner[j], inner[i], coping);
    s.wall(outerCap[i], outerCap[j], zt - 0.02, zt + 0.06, zt, coping);
  }
}

function pitchedRoof(s: BSoup, b: Building, ring: XY[], eave: number, R: Resolved, wallCol: RGB, wallLayer: number, roofCol: RGB, roofLayer: number) {
  const area = Math.abs(signedArea(ring)), ob = orientedBox(ring);
  const roof: Paint = { col: roofCol, layer: roofLayer }, gableP: Paint = { col: wallCol, layer: wallLayer };
  const fascia: Paint = { col: rgb('#efece6'), layer: 0 }, soffit: Paint = { col: shade(wallCol, 0.85), layer: wallLayer };
  const height = (half: number) => R.roof.height || Math.min(3.5, Math.max(1, Math.tan((28 * Math.PI) / 180) * half));
  // Ceiling at the eave closes any gap where roof pieces meet.
  capRing(s, ring, [], eave - 0.02, soffit);
  let rects = rectangles(ring);
  if (!rects && area / (4 * ob.a * ob.b) > 0.8) rects = [{ c: ob.c, u: ob.u, a: ob.a, b: ob.b }];
  if (rects) {
    for (const r of rects) rectRoof(s, r, eave, height(r.b), R.roof.overhang, R.roof.form, roof, gableP, fascia, soffit);
    return;
  }
  const hull = convexArea(ring);
  if (area / hull > 0.95) { pyramid(s, ring, eave, height(Math.sqrt(area) / 2), R.roof.overhang, roof, fascia, soffit); return; }
  // Odd concave shape: flat with a parapet, in flat-roof colours (the tile colour would read as a red slab).
  flatRoof(s, ring, [], eave, 0.6, wallCol, wallLayer, rgb('#b3b0a8'), DEFAULT_LAYERS.bitumen, DEFAULT_LAYERS);
  void b;
}

function rectRoof(s: BSoup, r: { c: XY; u: XY; a: number; b: number }, eave: number, h: number, o: number, form: string, roof: Paint, gable: Paint, fascia: Paint, soffit: Paint) {
  const { c, u } = r, v: XY = [-u[1], u[0]];
  const a = r.a + o, b = r.b + o, ez = eave - o * (h / Math.max(0.5, r.b)); // the overhang continues the slope down
  const P = (su: number, sv: number, z: number): V3 => [c[0] + u[0] * su + v[0] * sv, c[1] + u[1] * su + v[1] * sv, z];
  const top = eave + h;
  const k = Math.hypot(1, h / Math.max(0.5, r.b)); // slope stretch for uv
  const uvOf = (q: V3, dir: XY): XY => [q[0] * dir[1] - q[1] * dir[0], (q[0] * dir[0] + q[1] * dir[1]) * k];
  const P1 = P(-a, -b, ez), P2 = P(a, -b, ez), P3 = P(a, b, ez), P4 = P(-a, b, ez);
  if (form === 'shed') {
    const Q3 = P(a, b, top), Q4 = P(-a, b, top);
    s.quad(P1, P2, Q3, Q4, uvOf(P1, v), uvOf(P2, v), uvOf(Q3, v), uvOf(Q4, v), roof);
    s.tri(P2, P3, Q3, [0, 0], [2 * b, 0], [2 * b, h], gable); s.tri(P4, P1, Q4, [0, 0], [2 * b, 0], [0, h], gable);
    s.wall([P4[0], P4[1]], [P3[0], P3[1]], ez, top, ez, gable);
  } else {
    const ridge = form === 'gabled' ? a : Math.max(a - b, 0);
    const R1 = P(-ridge, 0, top), R2 = P(ridge, 0, top);
    const vm: XY = [-v[0], -v[1]];
    s.quad(P1, P2, R2, R1, uvOf(P1, v), uvOf(P2, v), uvOf(R2, v), uvOf(R1, v), roof);
    s.quad(P3, P4, R1, R2, uvOf(P3, vm), uvOf(P4, vm), uvOf(R1, vm), uvOf(R2, vm), roof);
    if (form === 'gabled') {
      s.tri(P2, P3, R2, [0, 0], [2 * b, 0], [b, h], gable); s.tri(P4, P1, R1, [0, 0], [2 * b, 0], [b, h], gable);
    } else {
      const um: XY = [-u[0], -u[1]];
      s.tri(P2, P3, R2, uvOf(P2, u), uvOf(P3, u), uvOf(R2, u), roof); s.tri(P4, P1, R1, uvOf(P4, um), uvOf(P1, um), uvOf(R1, um), roof);
    }
  }
  // Fascia board round the eave and the soffit under the overhang.
  const ring: XY[] = [[P1[0], P1[1]], [P2[0], P2[1]], [P3[0], P3[1]], [P4[0], P4[1]]];
  for (let i = 0; i < 4; i++) s.wall(ring[i], ring[(i + 1) % 4], ez - 0.18, ez, ez, fascia);
  s.flat([P1[0], P1[1], ez - 0.18], [P2[0], P2[1], ez - 0.18], [P3[0], P3[1], ez - 0.18], soffit, false);
  s.flat([P1[0], P1[1], ez - 0.18], [P3[0], P3[1], ez - 0.18], [P4[0], P4[1], ez - 0.18], soffit, false);
}

function pyramid(s: BSoup, ring: XY[], eave: number, h: number, o: number, roof: Paint, fascia: Paint, soffit: Paint) {
  const out = offsetRing(ring, o), [cx, cy] = centroid(ring), apex: V3 = [cx, cy, eave + h];
  for (let i = 0; i < out.length; i++) {
    const p = out[i], q = out[(i + 1) % out.length], n = outward(p, q);
    const uvOf = (x: number, y: number): XY => [x * -n[1] + y * n[0], -(x * n[0] + y * n[1]) * 1.15];
    s.tri([p[0], p[1], eave], [q[0], q[1], eave], apex, uvOf(p[0], p[1]), uvOf(q[0], q[1]), uvOf(cx, cy), roof);
    s.wall(p, q, eave - 0.18, eave, eave, fascia);
  }
  capRing(s, out, [], eave - 0.18, soffit, false);
}

function convexArea(r: XY[]) {
  const pts = [...r].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: XY, a: XY, b: XY) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: XY[] = [], upper: XY[] = [];
  for (const p of pts) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop(); lower.push(p); }
  for (const p of pts.reverse()) { while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop(); upper.push(p); }
  return Math.abs(signedArea([...lower.slice(0, -1), ...upper.slice(0, -1)])) || 1;
}

function pilotis(s: BSoup, ring: XY[], g: number, gmin: number, slab: number, wallCol: RGB, wallLayer: number, L: Layers) {
  const col: Paint = { col: shade(wallCol, 0.95), layer: L.concrete };
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length], l = len(p, q), u: XY = [(q[0] - p[0]) / (l || 1), (q[1] - p[1]) / (l || 1)], o = outward(p, q);
    const n = Math.max(1, Math.round(l / 6));
    for (let k = 0; k < n; k++) {
      const t = (k / n) * l, x = p[0] + u[0] * t - o[0] * 0.25, y = p[1] + u[1] * t - o[1] * 0.25;
      s.box(x, y, u, 0.2, 0.2, gmin, slab, col);
    }
  }
  // Closed core (stairs, lobby) at 40% size, if it stays inside the footprint.
  const [cx, cy] = centroid(ring), core = ring.map((p): XY => [cx + (p[0] - cx) * 0.4, cy + (p[1] - cy) * 0.4]);
  if (core.every((p) => pointInRing(p[0], p[1], ring))) core.forEach((p, i) => s.wall(p, core[(i + 1) % core.length], gmin, slab, g, { col: wallCol, layer: wallLayer }));
  capRing(s, ring, [], slab, { col: shade(wallCol, 0.8), layer: L.concrete }, false); // slab underside
}

function door(s: BSoup, ring: XY[], fac: Facade[], bays: { n: number; bay: number }[], z0: number, R: Resolved, shop: boolean, L: Layers) {
  if (R.kind === 'shed' || R.pilotis) return;
  let best = -1, bl = 0;
  ring.forEach((p, i) => { const l = len(p, ring[(i + 1) % ring.length]); if (fac[i] === 'street' && l > bl) { bl = l; best = i; } });
  if (best < 0 || bl < 2) return;
  const p = ring[best], q = ring[(best + 1) % ring.length], l = bl, u: XY = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], o = outward(p, q);
  const { n, bay } = bays[best], t = n >= 2 ? bay * Math.floor(n / 2) : l * 0.25;
  const x = p[0] + u[0] * t + o[0] * 0.03, y = p[1] + u[1] * t + o[1] * 0.03;
  s.box(x, y, u, 0.55, 0.03, z0, z0 + 2.15, { col: rgb(shop ? '#3b4a55' : '#5a4636'), layer: L.flat });
  if (R.kind === 'apartment_block' || R.kind === 'public' || R.kind === 'school' || shop) {
    s.box(x + o[0] * 0.45, y + o[1] * 0.45, u, 0.9, 0.45, z0 + 2.5, z0 + 2.65, { col: rgb('#d9d6cf'), layer: L.concrete }, true);
  }
}

function balconies(s: BSoup, ring: XY[], fac: Facade[], bays: { n: number; bay: number }[], z0: number, R: Resolved, L: Layers) {
  for (const bal of R.balconies) {
    const rail: Paint = bal.railing === 'bars' ? { col: rgb('#3a3d40'), layer: L.flat } : bal.railing === 'glass' ? { col: rgb('#9fb4c0'), layer: L.flat } : { col: rgb(bal.colour), layer: L.plaster };
    const slab: Paint = { col: rgb('#dedad2'), layer: L.concrete };
    ring.forEach((p, i) => {
      const { n, bay } = bays[i];
      if (!bal.facades.includes(fac[i]) || !n || len(p, ring[(i + 1) % ring.length]) < 3) return;
      const q = ring[(i + 1) % ring.length], l = len(p, q), u: XY = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], o = outward(p, q);
      const w = bal.width || Math.min(bay * 0.9, 3.6), d = bal.depth;
      const ks = bal.every >= 99 ? [Math.floor(n / 2)] : Array.from({ length: n }, (_, k) => k).filter((k) => k % (bal.every || 1) === (n > 1 ? 1 : 0));
      for (const f of bal.floors) {
        if (f < 1 || f >= R.floors) continue;
        const fz = z0 + f * R.floorH;
        for (const k of ks) {
          const t = (k + 0.5) * bay, x = p[0] + u[0] * t + o[0] * (d / 2), y = p[1] + u[1] * t + o[1] * (d / 2);
          s.box(x, y, u, w / 2, d / 2, fz - 0.18, fz, slab, true);
          const fx = x + o[0] * (d / 2 - 0.05), fy = y + o[1] * (d / 2 - 0.05);
          s.box(fx, fy, u, w / 2, 0.05, fz, fz + 1.05, rail);
          for (const sgn of [-1, 1]) s.box(x + u[0] * sgn * (w / 2 - 0.05), y + u[1] * sgn * (w / 2 - 0.05), o, d / 2, 0.05, fz, fz + 1.05, rail);
        }
      }
    });
  }
}

function acUnits(s: BSoup, ring: XY[], fac: Facade[], bays: { n: number; bay: number }[], z0: number, R: Resolved, L: Layers, rand: () => number) {
  const spots: { i: number; k: number; f: number }[] = [];
  ring.forEach((_, i) => { if (fac[i] !== 'street' && bays[i].n) for (let f = 0; f < R.floors; f++) for (let k = 0; k < bays[i].n; k++) spots.push({ i, k, f }); });
  const box: Paint = { col: rgb('#e8e8e4'), layer: L.flat }, grille: Paint = { col: rgb('#8f9294'), layer: L.flat };
  for (let m = 0; m < R.ac && spots.length; m++) {
    const { i, k, f } = spots.splice(Math.floor(rand() * spots.length), 1)[0];
    const p = ring[i], q = ring[(i + 1) % ring.length], l = len(p, q), u: XY = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], o = outward(p, q);
    const t = (k + 0.5) * bays[i].bay + bays[i].bay * 0.32, z = z0 + f * R.floorH + 0.2;
    const x = p[0] + u[0] * t + o[0] * 0.17, y = p[1] + u[1] * t + o[1] * 0.17;
    s.box(x, y, u, 0.4, 0.15, z, z + 0.55, box, true);
    s.box(x + o[0] * 0.15, y + o[1] * 0.15, u, 0.2, 0.01, z + 0.1, z + 0.45, grille);
  }
}

function roofEquipment(s: BSoup, ring: XY[], top: number, R: Resolved, L: Layers, rand: () => number) {
  const ob = orientedBox(ring), u = ob.u, v: XY = [-u[1], u[0]], inner = offsetRing(ring, -1.0);
  const spots: XY[] = [];
  for (let a = -ob.a; a <= ob.a; a += 2.3) for (let b = -ob.b; b <= ob.b; b += 2.6) {
    const x = ob.c[0] + u[0] * a + v[0] * b, y = ob.c[1] + u[1] * a + v[1] * b;
    if ([[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([du, dv]) => pointInRing(x + u[0] * du + v[0] * dv * 1.1, y + u[1] * du + v[1] * dv * 1.1, inner))) spots.push([x, y]);
  }
  const panel: Paint = { col: rgb('#2b3a4a'), layer: L.flat }, white: Paint = { col: rgb('#f2f2ee'), layer: L.flat }, black: Paint = { col: rgb('#2a2a2a'), layer: L.flat };
  // Panels face south: collector tilted ~30 degrees, tank above its top edge.
  const S: XY = [0, -1], E: XY = [1, 0];
  for (let m = 0; m < R.solar && spots.length; m++) {
    const [x, y] = spots.splice(Math.floor(rand() * Math.min(spots.length, 4)), 1)[0];
    const z = top + 0.15;
    const a: V3 = [x - 0.6, y - 0.9, z], b: V3 = [x + 0.6, y - 0.9, z], c: V3 = [x + 0.6, y + 0.55, z + 0.9], d: V3 = [x - 0.6, y + 0.55, z + 0.9];
    s.quad(a, b, c, d, [0, 0], [1, 0], [1, 1], [0, 1], panel);
    s.quad(b, a, d, c, [0, 0], [1, 0], [1, 1], [0, 1], white); // back of the collector
    s.box(x, y + 0.85, E, 0.65, 0.25, z + 0.75, z + 1.25, white, true); // storage tank
    void S;
  }
  for (let m = 0; m < R.tanks && spots.length; m++) {
    const [x, y] = spots.splice(Math.floor(rand() * spots.length), 1)[0];
    s.box(x, y, u, 0.55, 0.55, top, top + 0.3, { col: rgb('#c9c6bf'), layer: L.concrete });
    s.cylinder(x, y, 0.5, top + 0.3, top + 1.8, rand() < 0.6 ? black : white);
  }
}

function plotWalls(s: BSoup, plot: Plot, hAt: Height, R: Resolved, wallCol: RGB, L: Layers, rand: () => number) {
  if (R.kind === 'shed' || R.kind === 'industrial') return;
  const ccwRing = ccw(plot.ring, true), flip = ccwRing !== plot.ring;
  const rawTags = flip ? [...plot.edges].reverse().map((_, i, arr) => arr[(i + 1) % arr.length]) : plot.edges;
  const { ring, tags } = simplifyTagged(ccwRing, rawTags);
  // Rule types (D4): homes get a plastered wall, half of them with a metal fence on top; blocks a low wall and hedge.
  const home = R.kind === 'house' || R.kind === 'villa' || R.kind === 'terrace';
  const streetH = home ? 1.0 : R.kind === 'apartment_block' ? 0.6 : 0.5, fence = home && rand() < 0.5;
  const wallP: Paint = { col: shade(wallCol, 0.97), layer: L.plaster }, cap: Paint = { col: rgb('#d9d6cf'), layer: L.concrete };
  const metal: Paint = { col: rgb('#2f4a3a'), layer: L.flat }, hedge: Paint = { col: rgb('#2e6b34'), layer: L.flat };
  // The gate: in the longest street edge, facing the building.
  let gi = -1, gl = 0;
  ring.forEach((p, i) => { const l = len(p, ring[(i + 1) % ring.length]); if (tags[i] === 'street' && l > gl) { gl = l; gi = i; } });
  ring.forEach((p, i) => {
    const tag = tags[i];
    if (tag === 'back') return;
    const q = ring[(i + 1) % ring.length], l = len(p, q);
    if (l < 0.5) return;
    const u: XY = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], inw: XY = [-u[1], u[0]];
    const h = tag === 'street' ? streetH : home ? 1.6 : 0;
    if (!h) return;
    // A side edge is shared with the neighbour's plot: only the plot on its west (or south) side builds it.
    if (tag === 'side' && (Math.abs(inw[0]) > 0.05 ? inw[0] < 0 : inw[1] < 0)) return;
    const off = tag === 'side' ? 0.12 : 0.1;
    const gaps: [number, number][] = [];
    if (i === gi && l > 3) { gaps.push([l / 2 - 0.6, l / 2 + 0.6]); if (home && l > 12) gaps.push([l * 0.2 - 1.8, l * 0.2 + 1.8]); }
    const segs: [number, number][] = [];
    let t0 = 0;
    for (const [a, b] of gaps.sort((x, y) => x[0] - y[0])) { if (a > t0) segs.push([t0, a]); t0 = b; }
    if (t0 < l) segs.push([t0, l]);
    for (const [a, b] of segs) {
      const A: XY = [p[0] + u[0] * a + inw[0] * off, p[1] + u[1] * a + inw[1] * off], B: XY = [p[0] + u[0] * b + inw[0] * off, p[1] + u[1] * b + inw[1] * off];
      wallSeg(s, A, B, inw, 0.1, h, hAt, wallP, cap);
      if (tag === 'street' && fence) wallSeg(s, A, B, inw, 0.02, h + 0.5, hAt, metal, metal, h);
      if (tag === 'street' && (R.kind === 'apartment_block' || (home && rand() < 0.5))) {
        const C: XY = [A[0] + inw[0] * 0.6, A[1] + inw[1] * 0.6], D: XY = [B[0] + inw[0] * 0.6, B[1] + inw[1] * 0.6];
        wallSeg(s, C, D, inw, 0.3, home ? 1.5 : 1.1, hAt, hedge, hedge);
      }
    }
    for (const [a, b] of gaps) { // gates: dark metal, a little lower than the wall top
      const m = (a + b) / 2, x = p[0] + u[0] * m + inw[0] * off, y = p[1] + u[1] * m + inw[1] * off, z = hAt(x, y);
      s.box(x, y, u, (b - a) / 2 - 0.05, 0.03, z + 0.05, z + Math.max(1.2, h + 0.3), metal);
      for (const t of [a, b]) { const px = p[0] + u[0] * t + inw[0] * off, py = p[1] + u[1] * t + inw[1] * off; s.box(px, py, u, 0.2, 0.2, z - 0.3, z + Math.max(1.4, h + 0.4), wallP); }
    }
  });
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
