// Resolve one building from its tile record plus the optional compact spec (data/scripts/merge_specs.py) into the
// numbers the generator needs. Rule defaults follow data/config/building_spec.schema.json; the spec wins where it
// has a value, and its heights win only when the part is `trusted` (photo, fact, owner or OSM).
import { centroid, rng, signedArea } from '../geom.ts';
import type { Building, Poi, XY } from '../types.ts';
import { pointInRing } from '../geom.ts';

export type Kind = 'house' | 'villa' | 'terrace' | 'apartment_block' | 'public' | 'shop' | 'industrial' | 'religious' | 'school' | 'utility' | 'shed' | 'other';
export type RoofForm = 'flat' | 'hipped' | 'gabled' | 'shed' | 'pyramid' | 'dome';
export type Facade = 'street' | 'back' | 'left' | 'right';
export type Compass = 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW';
/** A facade key in a spec: relative to the street, a compass point, or all sides. */
export type FacadeKey = Facade | Compass | 'all';
export interface Arcade { facade?: FacadeKey; count?: number; span_m?: number; height_m?: number; form?: 'round' | 'pointed' | 'flat' | 'posts'; depth_m?: number; pier_width_m?: number; column_shape?: string; colour?: string; present?: boolean }
export interface Awning { facade?: FacadeKey; width_m?: number; depth_m?: number; height_m?: number; drop_m?: number; colour?: string; material?: string; floor?: number }
export interface Entrance { facade?: FacadeKey; offset_m?: number; door?: { width_m?: number; height_m?: number; type?: string; colour?: string };
  steps?: { count?: number; rise_m?: number; width_m?: number; handrails?: boolean; material?: string }; ramp?: { length_m?: number; width_m?: number; railing?: boolean } }
export interface FloorWindows { floor: number; pattern?: string; per_floor?: Record<string, number>; glass_ratio?: number; shutters?: boolean; bars?: boolean; glazed?: boolean }

/** Compact spec as merged into the tile (values only). Loosely typed: every field optional. */
export interface CompactSpec {
  status?: string; kind?: string;
  /** Buildings of one school or institute: they share a wall colour and material. */
  campus?: string;
  main_facade?: { edge?: number };
  awnings?: Awning[]; entrances?: Entrance[];
  parts?: { id?: string; area?: unknown; floors?: number; arcade?: Arcade; awnings?: Awning[]; floor_height_m?: number; base_m?: number; trusted?: boolean;
    on_part?: string; inset_m?: number;
    pilotis?: { present?: boolean; height_m?: number };
    roof?: { form?: string; height_m?: number; pitch_deg?: number; colour?: string; material?: string; overhang_m?: number; parapet?: { present?: boolean; height_m?: number; colour?: string } };
    walls?: { colour?: string; material?: string };
    windows?: { pattern?: string; per_floor?: Record<string, number>; glass_ratio?: number; shutters?: boolean; bars?: boolean } }[];
  walls?: { colour?: string; material?: string; accent_colour?: string };
  windows?: { pattern?: string; per_floor?: Record<string, number>; shutters?: boolean; glass_ratio?: number; frame_colour?: string;
    floors?: FloorWindows[]; glass_ratio_by_facade?: Record<string, number>; bars?: boolean };
  balconies?: { facade?: string; floors?: number[]; count_per_floor?: number; width_m?: number; depth_m?: number; railing?: string; colour?: string }[];
  roof_equipment?: { solar_heaters?: number; water_tanks?: number };
  ac_units?: number;
}

export interface Resolved {
  kind: Kind;
  floors: number; floorH: number;
  /** Plinth (raised ground floor) and open ground floor on columns, metres. */
  base: number; pilotis: number;
  /** Walls top above the centroid ground (the roof slab or eave). */
  wallTop: number;
  roof: { form: RoofForm; height: number; colour: string; material: string; overhang: number; parapet: number };
  wall: { colour: string; material: string };
  windows: { pattern: 'grid' | 'sparse' | 'ribbon' | 'none'; perFacade: Partial<Record<FacadeKey, number>>; shutters: boolean; width: number;
    widthByFacade: Partial<Record<FacadeKey, number>>; floors: FloorWindows[]; bars: boolean };
  arcade: Arcade | null; awnings: Awning[]; entrances: Entrance[];
  balconies: { facades: Facade[]; floors: number[]; depth: number; width: number; railing: string; colour: string; every: number }[];
  solar: number; tanks: number; ac: number;
  shopGround: boolean;
}

const WALLS = ['#f3ede0', '#efe6d4', '#f7f4ec', '#e9dcc3', '#ddd0b6', '#efe3d8', '#e4e0d6'];
const HOME = new Set(['yes', 'house', 'detached', 'apartments', 'residential', 'semidetached_house', 'terrace']);

function kindOf(b: Building, area: number): Kind {
  const rule = b.height_rule ?? '', t = b.type;
  if (t === 'school' || t === 'kindergarten' || t === 'college') return 'school';
  if (t === 'synagogue' || t === 'religious') return 'religious';
  if (t === 'retail' || t === 'commercial') return 'shop';
  if (t === 'industrial' || t === 'warehouse') return 'industrial';
  if (/^(tiny|outbuilding)/.test(rule) || area < 25 || t === 'shed' || t === 'garage' || t === 'roof') return 'shed';
  if (/block|apartments/.test(rule) || t === 'apartments') return 'apartment_block';
  if (/^villa/.test(rule)) return 'villa';
  if (/^house/.test(rule) || t === 'house' || t === 'detached') return 'house';
  if (/^(big_public|by_type)/.test(rule) || t === 'sports_hall' || t === 'public' || t === 'civic') return 'public';
  if (/wide_low/.test(rule)) return 'industrial';
  return HOME.has(t) ? 'house' : 'other';
}

/** `area` = footprint m2; `pois` = POIs of the tile (a named shop inside gives a shop front on the ground floor). */
export function resolve(b: Building & { spec?: CompactSpec }, area: number, pois: Poi[] = [], partIndex = 0): Resolved {
  const sp = b.spec ?? {}, part = sp.parts?.[partIndex] ?? {}, rand = rng(`gen${b.id}${partIndex || ''}`);
  const kind = (sp.kind as Kind) ?? kindOf(b, area);
  const shopGround = kind === 'shop' || pois.some((p) => p.name && !/^(public_transport|highway):/.test(p.kind) && pointInRing(p.x, p.y, b.ring));
  // Heights: the record's h is floors x 3.1 m + 1 m roof allowance (improve_heights.py).
  const h = Math.max(2.5, b.h);
  let base = part.base_m ?? (kind === 'shed' || kind === 'industrial' ? 0.1 : 0.4);
  let floors = part.floors ?? b.levels ?? (h > 4.5 ? Math.max(1, Math.round((h - 1) / 3.1)) : 1);
  let floorH = part.trusted && part.floor_height_m ? part.floor_height_m : Math.max(2.4, (h - 1 - base) / floors);
  if (!part.trusted && floorH > 4.6 && kind !== 'public' && kind !== 'industrial' && kind !== 'religious') { floors = Math.max(1, Math.round((h - 1 - base) / 3.1)); floorH = (h - 1 - base) / floors; }
  if (part.trusted && part.floor_height_m == null) floorH = 3.1;
  let pilotis = 0;
  if (part.pilotis?.present ?? (kind === 'apartment_block' && floors >= 4 && /district_block/.test(b.height_rule ?? '') && rand() < 0.5)) {
    pilotis = part.pilotis?.height_m ?? floorH;
    if (part.pilotis?.present == null || !part.trusted) floors = Math.max(1, floors - 1);
    base = 0;
  }
  const wallTop = base + pilotis + floors * floorH;

  const r = part.roof ?? {};
  const formRaw = r.form ?? b.roof;
  const form: RoofForm = formRaw === 'dome' ? 'dome' : formRaw === 'cylinder_flat' ? 'flat' : formRaw === 'hipped' || formRaw === 'gabled' || formRaw === 'shed' || formRaw === 'pyramid' ? formRaw : formRaw === 'pyramidal' ? 'pyramid' : formRaw === 'skillion' ? 'shed' : 'flat';
  const pitched = form !== 'flat';
  const material = r.material ?? b.roof_material ?? (pitched ? 'clay_tile' : 'bitumen');
  const roof = {
    form, material,
    height: r.height_m ?? 0, // 0 = from pitch and width (generator)
    colour: r.colour ?? b.roof_color ?? (pitched ? '#b4553c' : '#b3b0a8'),
    overhang: r.overhang_m ?? (pitched ? 0.5 : 0.08),
    parapet: pitched ? 0 : r.parapet?.present === false ? 0 : r.parapet?.height_m ?? (kind === 'shed' || kind === 'industrial' ? 0.3 : kind === 'house' || kind === 'villa' ? 0.7 : 1.0),
  };
  // A campus without a wall in any spec (merge_specs.py shares those) picks one from its name, the same for all.
  const campus = sp.campus ? { colour: WALLS[Math.floor(rng(`campus${sp.campus}`)() * WALLS.length)], material: 'plaster' } : null;
  const wall = {
    colour: part.walls?.colour ?? sp.walls?.colour ?? campus?.colour ?? b.color ?? WALLS[Math.floor(rand() * WALLS.length)],
    material: part.walls?.material ?? sp.walls?.material ?? campus?.material ?? b.wall_material ?? 'plaster',
  };
  const w = { ...(sp.windows ?? {}), ...(part.windows ?? {}) };
  const pattern = (w.pattern as Resolved['windows']['pattern']) ?? (kind === 'shed' ? 'none' : kind === 'industrial' ? 'sparse' : 'grid');
  const windows = {
    pattern, perFacade: (w.per_floor ?? {}) as Partial<Record<Facade, number>>,
    shutters: w.shutters ?? (kind === 'house' || kind === 'villa' || kind === 'apartment_block' || kind === 'terrace'),
    width: Math.min(0.85, Math.max(0.25, (w.glass_ratio ?? (kind === 'public' || kind === 'school' ? 0.25 : 0.18)) * 3)),
    widthByFacade: Object.fromEntries(Object.entries(sp.windows?.glass_ratio_by_facade ?? {}).map(([k, v]) => [k, Math.min(0.85, Math.max(0.15, v * 3))])),
    floors: sp.windows?.floors ?? [], bars: w.bars ?? false,
  };
  const arcade = part.arcade && part.arcade.present !== false ? part.arcade : null;
  const awnings = [...(sp.awnings ?? []), ...(part.awnings ?? [])], entrances = partIndex === 0 ? sp.entrances ?? [] : [];
  // Rule details (owner decision D4): balconies on blocks and some villas, AC units on blocks.
  const balconies: Resolved['balconies'] = sp.balconies?.map((x) => ({
    facades: [(x.facade as Facade) ?? 'street'], floors: x.floors ?? range(1, floors), depth: x.depth_m ?? 1.4, width: x.width_m ?? 0,
    railing: x.railing ?? 'solid', colour: x.colour ?? wall.colour, every: x.count_per_floor ? 0 : 2,
  })) ?? (kind === 'apartment_block' && floors >= 2 ? [{ facades: ['street', 'back'] as Facade[], floors: range(1, floors), depth: 1.5, width: 0, railing: rand() < 0.5 ? 'solid' : 'bars', colour: wall.colour, every: 2 }]
    : kind === 'villa' && floors >= 2 && rand() < 0.5 ? [{ facades: ['street'] as Facade[], floors: [1], depth: 1.3, width: 3.2, railing: 'bars', colour: wall.colour, every: 99 }] : []);
  const flats = kind === 'apartment_block' ? floors * 2 : 1;
  const homey = kind === 'house' || kind === 'villa' || kind === 'apartment_block' || kind === 'terrace';
  const solar = sp.roof_equipment?.solar_heaters ?? b.solar_heaters ?? (homey && !pitched ? flats : 0);
  const tanks = sp.roof_equipment?.water_tanks ?? (kind === 'apartment_block' && !pitched ? Math.ceil(flats / 2) : 0);
  const ac = sp.ac_units ?? (kind === 'apartment_block' ? flats : kind === 'shop' || kind === 'public' ? 2 : homey ? 1 : 0);
  return { kind, floors, floorH, base, pilotis, wallTop, roof, wall, windows, balconies, solar, tanks, ac, shopGround, arcade, awnings, entrances };
}

const range = (a: number, b: number) => Array.from({ length: Math.max(0, b - a) }, (_, i) => a + i);

/** Facade name of each edge of a CCW ring, from the street edge's outward normal (left/right as seen from the street). */
export function facades(ring: XY[], street: XY | null): Facade[] {
  return ring.map((p, i) => {
    const q = ring[(i + 1) % ring.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const n: XY = [(q[1] - p[1]) / L, -(q[0] - p[0]) / L];
    if (!street) return 'street';
    const d = n[0] * street[0] + n[1] * street[1];
    if (d > 0.7) return 'street';
    if (d < -0.7) return 'back';
    // A viewer on the street looks along -street; their right hand points along (-street.y, street.x).
    return n[0] * -street[1] + n[1] * street[0] > 0 ? 'right' : 'left';
  });
}

/** Compass point an outward normal faces (data frame: +y north). */
export function compassOf(n: XY): Compass {
  const a = (Math.atan2(n[0], n[1]) * 180) / Math.PI; // 0 = north, 90 = east
  return (['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as Compass[])[((Math.round(a / 45) % 8) + 8) % 8];
}

/** Outward normal of the main facade (spec main_facade, else the record's street edge), or null. */
export function streetNormal(b: Building & { street_edge?: { i: number } | null; spec?: CompactSpec }): XY | null {
  const e = b.spec?.main_facade?.edge != null ? { i: b.spec.main_facade.edge } : b.street_edge;
  if (!e || e.i == null) return null;
  const r = b.ring, p = r[e.i], q = r[(e.i + 1) % r.length];
  if (!p || !q) return null;
  const L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, s = signedArea(r) > 0 ? 1 : -1;
  return [(s * (q[1] - p[1])) / L, (-s * (q[0] - p[0])) / L];
}

export const area = (r: XY[]) => Math.abs(signedArea(r));
export { centroid };
