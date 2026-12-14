// Canvas baking in the worker: per-tile ground texture and sign atlas.
import { CAR_ROADS, SIGN_CELL, signCell } from './mesher.ts';
import type { SignText } from './mesher.ts';
import type { Skyline, TileData, XY } from './types.ts';

const PX = 2; // pixels per meter: 512 px per 256 m tile
export const AREA_COLOR: Record<string, string> = {
  farmland: '#c8b97c', residential: '#c9c4a2', commercial: '#c8c0b0', industrial: '#b6b0a5', education: '#cfc4a4',
  religious: '#cfc4a4', military: '#aaa780', railway: '#a59b8c', construction: '#bba077', cemetery: '#9fae7f',
  grass: '#93bd5d', park: '#82b451', nature: '#93a862', scrub: '#a1a763', forest: '#6a9645', sports: '#82b451',
  pitch: '#5fa24a', playground: '#d8b88a', parking: '#8d8c88', square: '#d6cfbf', sand: '#e1d3a0', rock: '#a9a49b',
  pool: '#5ec4e6', water: '#4f97c9',
};
// Paint order: broad land use first, then nature, then small detailed areas on top.
const ORDER = ['farmland', 'residential', 'commercial', 'industrial', 'education', 'religious', 'military', 'railway', 'construction',
  'cemetery', 'grass', 'nature', 'scrub', 'forest', 'park', 'sports', 'pitch', 'playground', 'parking', 'square', 'sand', 'rock', 'pool', 'water'];
export const BASE_GROUND = '#c6b98e';
const LINE_COLOR: Record<string, string> = {
  sidewalk: '#d2cdc2', footway: '#d8d2c4', pedestrian: '#d8d2c4', steps: '#bdb8ae', cycleway: '#b8705e',
  path: '#c2a77a', track: '#b59a6c', construction: '#b59a6c',
};

export function bakeGround(t: TileData): ImageBitmap {
  const size = 256 * PX, [x0, , , y1] = t.bounds;
  const cv = new OffscreenCanvas(size, size), g = cv.getContext('2d')!;
  const path = (pts: XY[], close: boolean) => {
    pts.forEach(([x, y], i) => (i ? g.lineTo : g.moveTo).call(g, (x - x0) * PX, (y1 - y) * PX));
    if (close) g.closePath();
  };
  g.fillStyle = BASE_GROUND; g.fillRect(0, 0, size, size);
  const areas = t.areas.filter((a) => AREA_COLOR[a.kind]).sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
  for (const a of areas) {
    g.beginPath(); path(a.ring, true); for (const h of a.holes ?? []) path(h, true);
    g.fillStyle = AREA_COLOR[a.kind]; g.fill('evenodd');
  }
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const r of [...t.sidewalks, ...t.roads.filter((r) => !CAR_ROADS.has(r.kind))]) {
    g.beginPath(); path(r.pts, false);
    g.strokeStyle = LINE_COLOR[r.kind] ?? '#c2a77a'; g.lineWidth = Math.max(1, r.w) * PX; g.stroke();
  }
  // Car roads are meshes; this underlay fills junction gaps and any spot where the terrain pokes through.
  g.strokeStyle = '#4f5054';
  for (const r of t.roads.filter((r) => CAR_ROADS.has(r.kind))) { g.beginPath(); path(r.pts, false); g.lineWidth = r.w * PX; g.stroke(); }
  return cv.transferToImageBitmap();
}

export function bakeSigns(texts: SignText[], atlas: { w: number; h: number }): ImageBitmap {
  const cv = new OffscreenCanvas(atlas.w, atlas.h), g = cv.getContext('2d')!;
  g.fillStyle = '#2d3f5c'; g.fillRect(0, 0, 16, 16); // cell 0 corner: solid colour for posts and backs
  texts.forEach(({ text, street }, i) => {
    const c = signCell(i + 1);
    // POI boards: blue with white text. Street blades: white with blue text and border.
    g.fillStyle = street ? '#f7f7f2' : '#1f4e8c'; g.fillRect(c.x, c.y, SIGN_CELL.w, SIGN_CELL.h);
    g.strokeStyle = street ? '#1f4e8c' : '#f4f1e8'; g.lineWidth = street ? 6 : 3; g.strokeRect(c.x + 4, c.y + 4, SIGN_CELL.w - 8, SIGN_CELL.h - 8);
    g.direction = /[\u0590-\u05FF]/.test(text) ? 'rtl' : 'ltr';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = street ? '#1f4e8c' : '#ffffff';
    let size = 34;
    do { g.font = `bold ${size}px "Arial Hebrew", Arial, system-ui, sans-serif`; } while (g.measureText(text).width > SIGN_CELL.w - 20 && --size > 12);
    g.fillText(text, c.x + SIGN_CELL.w / 2, c.y + SIGN_CELL.h / 2 + 2, SIGN_CELL.w - 20);
  });
  return cv.transferToImageBitmap();
}

/** Mini-map picture of one tile: `size` px (256 = 1 m per pixel), north up. Land use, roads, buildings, trees. */
export function bakeMap(t: TileData, size = 256): ImageBitmap {
  const [x0, , , y1] = t.bounds, cv = new OffscreenCanvas(size, size), g = cv.getContext('2d')!;
  g.scale(size / 256, size / 256); // drawing below is in meters
  const path = (pts: XY[], close: boolean) => {
    pts.forEach(([x, y], i) => (i ? g.lineTo : g.moveTo).call(g, x - x0, y1 - y));
    if (close) g.closePath();
  };
  g.fillStyle = '#e8e2cf'; g.fillRect(0, 0, 256, 256);
  for (const a of t.areas.filter((a) => AREA_COLOR[a.kind]).sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind))) {
    g.beginPath(); path(a.ring, true); for (const h of a.holes ?? []) path(h, true);
    g.fillStyle = AREA_COLOR[a.kind]; g.globalAlpha = a.kind === 'residential' || a.kind === 'farmland' ? 0.35 : 0.7; g.fill('evenodd');
  }
  g.globalAlpha = 1;
  g.fillStyle = '#5f9a45';
  const v2 = (a?: [number, number, number][], b?: [number, number][]) => a ?? (b ?? []).map(([x, y]) => [x, y, 2] as const);
  for (const [x, y, r] of [...v2(t.trees_v2, t.trees), ...v2(t.ring_trees_v2, t.ring_trees)]) { g.beginPath(); g.arc(x - x0, y1 - y, Math.max(1, r * 0.8), 0, 6.3); g.fill(); }
  g.fillStyle = '#9c8f80'; g.strokeStyle = '#7d7064'; g.lineWidth = 0.6;
  for (const b of t.buildings) { g.beginPath(); path(b.ring, true); for (const h of b.holes ?? []) path(h, true); g.fill('evenodd'); g.stroke(); }
  g.lineCap = 'round'; g.lineJoin = 'round';
  const car = t.roads.filter((r) => CAR_ROADS.has(r.kind) && !r.tunnel);
  for (const [color, extra] of [['#8a8a8a', 2], ['#ffffff', 0]] as const) {
    g.strokeStyle = color;
    for (const r of car) { g.beginPath(); path(r.pts, false); g.lineWidth = Math.max(3, r.w) + extra; g.stroke(); }
  }
  g.strokeStyle = '#b59a6c'; g.lineWidth = 1.5; g.setLineDash([3, 2]);
  for (const r of t.roads.filter((r) => !CAR_ROADS.has(r.kind))) { g.beginPath(); path(r.pts, false); g.stroke(); }
  return cv.transferToImageBitmap();
}

export const OVERVIEW_MPP = 8;
/** Whole-town overview for the big map from skyline.json (buildings only), 8 m per pixel, north up. */
export function bakeOverview(sky: Skyline, minIx: number, minIy: number, maxIx: number, maxIy: number): ImageBitmap {
  const x0 = minIx * 256, y1 = (maxIy + 1) * 256, k = 1 / OVERVIEW_MPP;
  const cv = new OffscreenCanvas(((maxIx - minIx + 1) * 256) * k, ((maxIy - minIy + 1) * 256) * k), g = cv.getContext('2d')!;
  for (const t of sky.tiles) {
    g.fillStyle = t.col ?? '#e8e2cf';
    g.fillRect((t.ix * 256 - x0) * k, (y1 - (t.iy + 1) * 256) * k, 256 * k, 256 * k);
  }
  g.fillStyle = '#9c8f80';
  for (const b of sky.buildings) {
    g.beginPath();
    b.ring.forEach(([x, y], i) => (i ? g.lineTo : g.moveTo).call(g, (x - x0) * k, (y1 - y) * k));
    g.fill();
  }
  return cv.transferToImageBitmap();
}
