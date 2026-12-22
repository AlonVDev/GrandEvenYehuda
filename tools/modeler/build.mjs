// Build Grand Even Yehuda's own models into public/models/ and merge their entries into manifest.json.
// Usage: node build.mjs [trees] [props] [garden] [landmarks]   (no argument = all)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { atlas, leafClumpSVG, leafClusterSVG, barkSVG, pinnateSVG, fanSVG, fanLeafSVG, palmTrunkSVG } from './lib/tex.mjs';
import { writeGLB } from './lib/glb.mjs';
import * as BL from './trees/broadleaf.mjs';
import * as CP from './trees/conifer_palm.mjs';
import * as ST from './props/street.mjs';
import * as SP from './props/sports.mjs';
import * as PW from './props/power.mjs';
import { palette } from './lib/tex.mjs';
import * as LP from './landmarks/parts.mjs';
import { LANDMARKS } from './landmarks/placements.mjs';
import { garden } from './garden.mjs';
import sharp from 'sharp';

const ROOT = new URL('../../public/models/', import.meta.url).pathname;
const MANIFEST = ROOT + 'manifest.json';
const want = process.argv.slice(2); const doing = (k) => !want.length || want.includes(k);
const LODS = ['near', 'phone', 'far'], TEX = { near: 1024, phone: 512, far: 256 };
const CREDIT = 'Grand Even Yehuda (own model, built by script)';
const report = [];

const cellOf = (cx, cy) => ({ u0: cx / 2 + 0.004, v0: cy / 2 + 0.004, u1: (cx + 1) / 2 - 0.004, v1: (cy + 1) / 2 - 0.004 });
const CELLS = { leaf: [cellOf(0, 0), cellOf(1, 0), cellOf(0, 1)], bark: cellOf(1, 1), trunk: cellOf(1, 1), dead: cellOf(0, 1) };
const S = 1024, H = S / 2;
const quad4 = (a, b, c, d) => [{ x: 0, y: 0, w: H, h: H, svg: a }, { x: H, y: 0, w: H, h: H, svg: b }, { x: 0, y: H, w: H, h: H, svg: c }, { x: H, y: H, w: H, h: H, svg: d }];

/** Leaf clump atlas: lit / mid / shade variants of one leaf type + bark. */
const leafAtlas = (o, bark, seed) => atlas(S, quad4(
  leafClumpSVG(H, seed, { ...o, shade: 1.0, light: [0.4, 0.6] }), leafClumpSVG(H, seed + 1, { ...o, shade: 0.9, light: [0.3, 0.4] }),
  leafClumpSVG(H, seed + 2, { ...o, shade: 0.74, light: [0, 0] }), barkSVG(H, seed, bark)), { fill: o.top, outSizes: [1024, 512, 256] });

/** Leaf spray atlas (ragged twigs, for open crowns): lit / mid / shade + bark. */
const sprayAtlas = (o, bark, seed, quality) => atlas(S, quad4(leafClusterSVG(H, seed, { ...o, light: [0.4, 0.6] }), leafClusterSVG(H, seed + 1, { ...o, shade: 0.9 }), leafClusterSVG(H, seed + 2, { ...o, shade: 0.78 }), barkSVG(H, seed, bark)), { fill: o.top, outSizes: [1024, 512, 256], quality });

const TREES = {
  ficus: { species: 'Ficus microcarpa (Chinese banyan)', basedOn: 'GovMap 2026 aerial (dense round crowns, council car park), council photo 1 (Commons 2021): low split grey trunk, dense dome pruned flat below', variants: [3, 21],
    tex: () => leafAtlas({ n: 300, len: 40, wid: 18, top: [58, 104, 44], under: [104, 134, 78] }, { base: [132, 128, 116], dark: [92, 88, 80], light: [170, 166, 152] }, 11),
    make: (lod, cells, seed) => BL.build(BL.skeleton(BL.SPECIES.ficus, seed), lod, cells, seed + 4) },
  olive: { species: 'Olea europaea (olive)', basedOn: 'common Israeli street/garden olive: gnarled leaning trunk, open irregular crown, silvery narrow leaves; crown sizes from the canopy data', variants: [5, 17],
    tex: () => sprayAtlas({ len: 40, wid: 10, twigs: 17, leavesPerTwig: 34, top: [104, 120, 84], under: [162, 170, 146] }, { base: [104, 98, 86], dark: [62, 58, 50], light: [140, 134, 120] }, 31),
    make: (lod, cells, seed) => BL.build(BL.skeleton(BL.SPECIES.olive, seed), lod, cells, seed + 4) },
  sour_orange: { species: 'Citrus aurantium (sour orange)', basedOn: 'street and garden citrus of the old centre (museum photo: orange tree behind the wall): dense round low crown, dark glossy leaves, fruit', variants: [7],
    tex: () => leafAtlas({ n: 320, len: 36, wid: 17, top: [44, 84, 34], under: [90, 118, 62], fruit: 10 }, { base: [110, 104, 88], dark: [74, 70, 58], light: [140, 136, 120] }, 41),
    make: (lod, cells, seed) => BL.build(BL.skeleton(BL.SPECIES.citrus, seed), lod, cells, seed + 4) },
  jacaranda: { species: 'Jacaranda mimosifolia', basedOn: 'generic street jacaranda, no local photo: vase of wide limbs, light feathery crown, part in violet bloom', variants: [9],
    tex: () => sprayAtlas({ len: 19, wid: 7, twigs: 24, leavesPerTwig: 60, bloom: 6, top: [92, 128, 62], under: [122, 150, 88] }, { base: [122, 112, 98], dark: [78, 70, 60], light: [156, 146, 130] }, 81, 62),
    make: (lod, cells, seed) => BL.build(BL.skeleton(BL.SPECIES.jacaranda, seed), lod, cells, seed + 4) },
  pine: { species: 'Pinus halepensis (Aleppo pine)', basedOn: 'generic Aleppo pine; pine trunk seen behind the synagogue (photo 1): leaning bare trunk, high irregular crown of needle tufts', variants: [12],
    tex: () => sprayAtlas({ len: 46, wid: 3.6, twigs: 22, leavesPerTwig: 75, top: [86, 118, 62], under: [116, 142, 82] }, { base: [118, 92, 74], dark: [66, 50, 42], light: [158, 128, 106] }, 91, 62),
    make: (lod, cells, seed) => BL.build(BL.skeleton(BL.SPECIES.pine, seed), lod, cells, seed + 4) },
  eucalyptus: { species: 'Eucalyptus camaldulensis (river red gum)', basedOn: 'generic Israeli roadside eucalyptus, no local photo: tall pale mottled trunk, high open crown of hanging narrow leaves', variants: [15],
    tex: () => sprayAtlas({ len: 58, wid: 10, twigs: 17, leavesPerTwig: 30, top: [98, 118, 82], under: [128, 142, 108] }, { base: [186, 176, 158], dark: [138, 124, 106], light: [218, 210, 194] }, 101, 62),
    make: (lod, cells, seed) => BL.build(BL.skeleton(BL.SPECIES.eucalyptus, seed), lod, cells, seed + 4) },
  cypress: { species: 'Cupressus sempervirens (Mediterranean cypress)', basedOn: 'council photo 1 and KartaView road photos: narrow dark columnar "flame" shape', variants: [5],
    tex: () => atlas(S, quad4(leafClumpSVG(H, 51, { n: 1500, len: 30, wid: 11, fill: 0.48, top: [44, 72, 38], under: [62, 90, 50], shade: 1, taper: 0.55 }), leafClumpSVG(H, 52, { n: 1500, len: 30, wid: 11, fill: 0.48, top: [44, 72, 38], under: [62, 90, 50], shade: 0.86, taper: 0.55 }),
      leafClumpSVG(H, 53, { n: 1500, len: 30, wid: 11, fill: 0.48, top: [40, 64, 34], under: [52, 78, 44], shade: 0.7, taper: 0.55 }), barkSVG(H, 54, { base: [100, 84, 68], dark: [64, 52, 42], light: [130, 112, 92] })), { fill: [44, 70, 38], outSizes: [1024, 512, 256] }),
    make: (lod, cells, seed) => CP.cypress(lod, cells, seed) },
  washingtonia: { species: 'Washingtonia robusta (Mexican fan palm)', basedOn: 'council photo 1 (fan palms behind the annex) and town photos: tall slim grey ringed trunk, round head of fan leaves, short skirt of dry leaves', variants: [9],
    tex: () => atlas(S, quad4(fanLeafSVG(H, 61), fanLeafSVG(H, 62, { shade: 0.8 }), fanSVG(H, 63, { col: [160, 138, 106], dead: true }), palmTrunkSVG(H, 64, 'washingtonia')), { fill: [82, 118, 52], outSizes: [1024, 512, 256] }),
    make: (lod, cells, seed) => CP.washingtonia(lod, cells, seed) },
  canary_palm: { species: 'Phoenix canariensis (Canary Island date palm)', basedOn: 'common avenue palm in Israeli towns: thick trunk with diamond leaf bases, round crown of arching pinnate fronds', variants: [13],
    tex: () => atlas(S, quad4(pinnateSVG(H, 71, {}), pinnateSVG(H, 72, { shade: 0.78 }), pinnateSVG(H, 73, { col: [140, 118, 72], dead: true }), palmTrunkSVG(H, 74, 'canary')), { fill: [74, 112, 46], outSizes: [1024, 512, 256] }),
    make: (lod, cells, seed) => CP.canary(lod, cells, seed) },
};

async function trees(man) {
  mkdirSync(ROOT + 'trees', { recursive: true });
  man.trees = man.trees && typeof man.trees === 'object' ? man.trees : {};
  for (const [key, T] of Object.entries(TREES)) {
    const tex = await T.tex();
    const vars = [];
    for (const [vi, seed] of T.variants.entries()) {
      const lods = {}; let hM = 0, rM = 0;
      for (const lod of LODS) {
        const m = T.make(lod, CELLS, seed), bb = m.bbox();
        const name = `${key}${vi ? '_' + String.fromCharCode(97 + vi) : ''}_${lod}`;
        const r = await writeGLB(`${ROOT}trees/${name}.glb`, m, { name, texture: tex[TEX[lod]].webp, alpha: 'MASK', cutoff: 0.45, doubleSided: true, roughness: 1, matte: true });
        lods[lod] = { file: `trees/${name}.glb`, tris: r.tris, kb: Math.round(r.kb) };
        hM = bb.mx[1]; rM = Math.max(bb.mx[0] - bb.mn[0], bb.mx[2] - bb.mn[2]) / 2;
        report.push({ model: name, tris: r.tris, kb: r.kb });
      }
      vars.push({ lods, modelHeightM: +hM.toFixed(2), crownRadiusM: +rM.toFixed(2) });
    }
    const [a, ...rest] = vars;
    man.trees[key] = { species: T.species, lods: a.lods, modelHeightM: a.modelHeightM, crownRadiusM: a.crownRadiusM, scaleToDefault: 1,
      ...(rest.length ? { variants: rest } : {}), credit: CREDIT, source: 'tools/modeler/build.mjs', licence: 'own', basedOn: T.basedOn };
  }
  man.trees._note = 'Own models (tools/modeler). near = desktop LOD0, phone = phone LOD0, far = mid band and the impostor source. One mesh, one material (WebP atlas, alpha MASK 0.45, double-sided), trunk foot at the origin. variants[] (optional): more shapes of the same species, same LOD keys; use by a hash of the position.';
}

async function props(man) {
  mkdirSync(ROOT + 'props', { recursive: true });
  const pal = await palette(ST.KEYS.map((k) => ST.PALETTE[k]), 80);
  const C = (name) => pal.cell(ST.KEYS.indexOf(name));
  man.props = man.props && typeof man.props === 'object' ? man.props : {};
  for (const [key, P] of Object.entries({ ...ST.PROPS, ...SP.PROPS, ...PW.PROPS })) {
    const lods = {}; let heads = [], wires, h = 0;
    for (const lod of LODS) {
      const { mesh, heads: hd, wires: wr } = P.make(lod, C), bb = mesh.bbox();
      const r = await writeGLB(`${ROOT}props/${key}_${lod}.glb`, mesh, { name: `${key}_${lod}`, texture: pal.webp, roughness: 0.6, metalness: 0.3, doubleSided: true });
      lods[lod] = { file: `props/${key}_${lod}.glb`, tris: r.tris, kb: Math.round(r.kb * 10) / 10 };
      heads = hd.map((p) => p.map((x) => +x.toFixed(3))); h = +bb.mx[1].toFixed(2); wires = wr;
      report.push({ model: `${key}_${lod}`, tris: r.tris, kb: r.kb });
    }
    man.props[key] = { label: P.label, lods, scaleToMeters: 1, targetHeightM: h, front: P.front, ...(P.lengthM ? { lengthM: P.lengthM } : {}), ...(P.footprintM ? { footprintM: P.footprintM } : {}), ...(heads.length ? { heads } : {}), ...(wires ? { wires } : {}), credit: CREDIT, source: `tools/modeler/props/${SP.PROPS[key] ? 'sports' : PW.PROPS[key] ? 'power' : 'street'}.mjs`, basedOn: P.basedOn };
  }
  man.props._note = 'Own models (tools/modeler), metres, base at the origin, one mesh, one material (palette atlas). front: "x+" = lamp arm along +X (heads = lamp positions in model metres), "z+" = front side toward +Z. street_light_gooseneck is new: the map\'s lights[] style picks it (old centre, residential streets) over street_light_single (main roads). wires (power poles): cable attachment points in model metres, the line runs along X; join equal indices of neighbouring poles. lengthM: section length along X, tile end to end.';
}

/** Landmark atlas (512): Israeli flag, council flag, palette, chain-link mesh. Flag images: tools/modeler/assets/. */
async function landmarkAtlas() {
  const A = new URL('./assets/', import.meta.url).pathname, Q = 256;
  const il = await sharp(A + 'flag_israel.svg').resize(Q, Q, { fit: 'fill' }).png().toBuffer();
  const council = await sharp(A + 'flag_even_yehuda.png').resize(Q, Q, { fit: 'fill' }).png().toBuffer();
  const pal = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${Q}" height="${Q}">` + LP.PAL.map((c, i) => `<rect x="${(i % 4) * Q / 4}" y="${Math.floor(i / 4) * Q / 4}" width="${Q / 4}" height="${Q / 4}" fill="${c}"/>`).join('') + '</svg>');
  let chain = ''; for (let i = -16; i <= 32; i++) { const x = i * 16; chain += `<line x1="${x}" y1="0" x2="${x + Q}" y2="${Q}" stroke="#a9aeb0" stroke-width="2.2"/><line x1="${x + Q}" y1="0" x2="${x}" y2="${Q}" stroke="#a9aeb0" stroke-width="2.2"/>`; }
  const ch = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${Q}" height="${Q}">${chain}</svg>`);
  const img = await sharp({ create: { width: 2 * Q, height: 2 * Q, channels: 4, background: { r: 160, g: 165, b: 168, alpha: 0 } } })
    .composite([{ input: il, left: 0, top: 0 }, { input: council, left: Q, top: 0 }, { input: await sharp(pal).png().toBuffer(), left: 0, top: Q }, { input: await sharp(ch).png().toBuffer(), left: Q, top: Q }]).png().toBuffer();
  return { webp: await sharp(img).webp({ quality: 88, alphaQuality: 95 }).toBuffer(), png: img };
}

const PARTS = {
  flagpole_roof_il: { make: (L) => LP.flagpole(L, 0, 3.2), label: 'Roof flagpole, 3.2 m, Israeli flag' },
  flagpole_roof_council: { make: (L) => LP.flagpole(L, 1, 3.2), label: 'Roof flagpole, 3.2 m, Even Yehuda council flag' },
  flagpole_ground_il: { make: (L) => LP.flagpole(L, 0, 8), label: 'Ground flagpole, 8 m, Israeli flag' },
  crest_disc: { make: (L) => LP.crestDisc(L), label: 'Plain crest disc on a stand, 1.2 m' },
  antenna: { make: (L) => LP.antenna(L), label: 'Slim roof antenna mast, 4 m' },
  pergola_wood: { make: (L) => LP.pergolaWood(L), label: 'Wooden pergola 3 x 3 m' },
  pergola_slatted: { make: (L) => LP.pergolaSlatted(L), label: 'White slatted metal pergola 5 x 3 m' },
  menorah: { make: (L) => LP.menorah(L), label: 'Hanukkah menorah statue, 5.5 m (bulbs = heads, lit at night)' },
  eave_battens: { make: (L) => LP.eave(L), label: 'Hanging eave of battens and fibre-cement sheets, 6.5 m' },
  chain_link: { make: (L) => LP.chainLink(L), label: 'Sagging chain-link fence section, 2.5 m', alpha: true },
};
async function landmarks(man) {
  mkdirSync(ROOT + 'landmarks', { recursive: true });
  const tex = await landmarkAtlas();
  man.landmarkParts = {};
  for (const [key, P] of Object.entries(PARTS)) {
    const lods = {}; let heads = [];
    for (const lod of ['near', 'phone']) {
      const out = P.make(LP.LOD[lod]), mesh = out.mesh ?? out; heads = out.heads ?? [];
      const r = await writeGLB(`${ROOT}landmarks/${key}_${lod}.glb`, mesh, { name: `${key}_${lod}`, texture: tex.webp, roughness: 0.7, metalness: 0.2, doubleSided: true, ...(P.alpha ? { alpha: 'MASK', cutoff: 0.5 } : {}) });
      lods[lod] = { file: `landmarks/${key}_${lod}.glb`, tris: r.tris, kb: Math.round(r.kb * 10) / 10 };
      report.push({ model: `${key}_${lod}`, tris: r.tris, kb: r.kb });
    }
    man.landmarkParts[key] = { label: P.label, lods, ...(heads.length ? { heads: heads.map((h) => h.map((x) => +x.toFixed(2))) } : {}), credit: CREDIT, source: 'tools/modeler/landmarks/parts.mjs' };
  }
  man.landmarks = { _note: 'Extra parts per building id, beyond what the building generator makes. items[]: part (key of landmarkParts), x, y (data frame m), yawDeg (three.js rotation.y in degrees: yaw 0 = part +X east, +Z south), on: ground (terrain at x,y) | roof (top of the generated roof slab of roofPart at x,y, parapet not included). Only near/phone LODs: draw within the near band. Flags: see credits.', ...LANDMARKS };
}

const man = JSON.parse(readFileSync(MANIFEST, 'utf8'));
if (doing('trees')) await trees(man);
if (doing('props')) await props(man);
if (doing('garden')) await garden(ROOT, man);
if (doing('landmarks')) await landmarks(man);
writeFileSync(MANIFEST, JSON.stringify(man, null, 1) + '\n');
console.table(report);
