// Broadleaf trees (ficus, olive, citrus): space colonisation in a crown envelope, pipe-model radii, tubes for the
// wood and alpha-tested leaf-clump cards (atlas cells: lit, mid, shade leaves + bark). Normals of the cards point
// out from the crown centre, so the crown shades as one soft volume. Seeded: same seed, same tree.
import { Mesh, rng, v3 } from '../lib/mesh.mjs';

/** Species shapes (metres; the game rescales width and height to the data, so only proportions matter). */
export const SPECIES = {
  // Ficus microcarpa: short thick grey trunk splitting low into 3-4 limbs, dense broad dome, pruned flat below.
  ficus: { height: 9.0, crownR: 4.6, crownBottom: 2.4, trunkH: 1.7, trunkR: 0.27, limbs: 4, limbSpread: 0.75, attr: 900, holes: 0.0, lean: 0.06, gnarl: 0, cards: { near: 950, phone: 460, far: 130 }, cardSize: 1.3, flat: 0.58 },
  // Olea europaea: gnarled leaning trunk, low open irregular crown with gaps, silvery leaves.
  olive: { height: 5.6, crownR: 3.1, crownBottom: 1.3, trunkH: 0.9, trunkR: 0.22, limbs: 3, limbSpread: 0.9, attr: 420, holes: 0.5, lean: 0.2, gnarl: 0.14, cards: { near: 780, phone: 300, far: 95 }, cardSize: 1.0, flat: 0.62, clumps: 38, clumpR: 0.27, twoSided: true },
  // Citrus (sour orange, the town's street and garden citrus): short trunk, dense round low crown to near the ground.
  citrus: { height: 4.2, crownR: 2.3, crownBottom: 0.7, trunkH: 0.55, trunkR: 0.11, limbs: 3, limbSpread: 0.6, attr: 600, holes: 0.0, lean: 0.05, gnarl: 0.03, cards: { near: 850, phone: 360, far: 100 }, cardSize: 0.9, flat: 0.75 },
  // Jacaranda mimosifolia: short trunk forking wide into a vase, light open umbrella crown.
  jacaranda: { height: 8.5, crownR: 4.4, crownBottom: 3.0, trunkH: 1.8, trunkR: 0.2, limbs: 3, limbSpread: 0.85, attr: 480, holes: 0.3, lean: 0.08, gnarl: 0.05, cards: { near: 800, phone: 310, far: 95 }, cardSize: 1.35, flat: 0.6, clumps: 40, clumpR: 0.4, twoSided: true },
  // Pinus halepensis (Aleppo pine): leaning bare trunk, high irregular crown of separate needle tufts.
  pine: { height: 11, crownR: 3.6, crownBottom: 4.6, trunkH: 4.0, trunkR: 0.22, limbs: 3, limbSpread: 0.7, attr: 420, holes: 0.4, lean: 0.14, gnarl: 0.06, cards: { near: 800, phone: 310, far: 95 }, cardSize: 1.25, flat: 0.62, clumps: 34, clumpR: 0.38, twoSided: true },
  // Eucalyptus camaldulensis (river red gum): tall, pale mottled trunk, high open crown of hanging leaf masses.
  eucalyptus: { height: 17, crownR: 4.8, crownBottom: 6.0, trunkH: 4.6, trunkR: 0.36, limbs: 3, limbSpread: 0.45, attr: 480, holes: 0.4, lean: 0.07, gnarl: 0.05, cards: { near: 850, phone: 330, far: 100 }, cardSize: 1.9, flat: 0.6, clumps: 36, clumpR: 0.6, twoSided: true },
};

export function skeleton(P, seed = 1) {
  const r = rng(seed);
  const cy = P.crownBottom + (P.height - P.crownBottom) * 0.45, ry = (P.height - P.crownBottom) * P.flat, rx = P.crownR;
  // irregular envelope: a few random lobes push the surface in or out
  const lobes = Array.from({ length: 6 }, () => [v3.norm([r.gauss(), r.gauss() * 0.5, r.gauss()]), r.range(-0.25, 0.25)]);
  const shape = (p) => { const d = v3.norm([p[0], (p[1] - cy) * rx / ry, p[2]]); return 1 + lobes.reduce((s, [n, k]) => s + k * Math.max(0, v3.dot(d, n)) ** 2, 0); };
  const att = [];
  // holes: empty blobs in the crown (olive)
  const holes = Array.from({ length: Math.round(P.holes * 10) }, () => [[r.range(-1, 1) * rx * 0.7, cy + r.range(-0.6, 0.8) * ry, r.range(-1, 1) * rx * 0.7], r.range(0.6, 1.1) * rx * 0.35]);
  while (att.length < P.attr) {
    const p = [r.range(-1, 1) * rx, cy + r.range(-1, 1) * ry, r.range(-1, 1) * rx];
    const q = Math.hypot(p[0] / rx, (p[1] - cy) / ry, p[2] / rx);
    if (q > shape(p) || p[1] < P.crownBottom + 0.2) continue;
    if (holes.some(([c, hr]) => v3.len(v3.sub(p, c)) < hr)) continue;
    att.push(p);
  }
  const nodes = [{ p: [0, 0, 0], parent: -1, children: [] }];
  const add = (parent, p) => { const i = nodes.length; nodes.push({ p, parent, children: [] }); nodes[parent].children.push(i); return i; };
  const seg = Math.max(0.22, P.height * 0.036), infl = rx * 0.6, kill = seg * 1.6;
  // trunk with lean and (olive) gnarl
  let dir = v3.norm([r.gauss() * P.lean, 1, r.gauss() * P.lean]), cur = 0;
  for (let y = seg; y <= P.trunkH; y += seg) { dir = v3.norm(v3.add(dir, [r.gauss() * P.gnarl, 0, r.gauss() * P.gnarl])); cur = add(cur, v3.add(nodes[cur].p, v3.mul(dir, seg))); }
  // low split into limbs, each a few segments outward and up
  const top = cur, a0 = r() * Math.PI * 2;
  for (let k = 0; k < P.limbs; k++) {
    const a = a0 + (k / P.limbs) * Math.PI * 2 + r.gauss() * 0.3;
    let d = v3.norm([Math.cos(a) * P.limbSpread, 1, Math.sin(a) * P.limbSpread]), c = top;
    for (let s = 0; s < 3; s++) { d = v3.norm(v3.add(d, [r.gauss() * P.gnarl, 0.05, r.gauss() * P.gnarl])); c = add(c, v3.add(nodes[c].p, v3.mul(d, seg))); }
  }
  const alive = att.map(() => true);
  for (let it = 0; it < 150; it++) {
    const dirs = new Map(); let any = false;
    for (let a = 0; a < att.length; a++) {
      if (!alive[a]) continue;
      let best = -1, bd = infl;
      for (let n = 0; n < nodes.length; n++) { const d = v3.len(v3.sub(att[a], nodes[n].p)); if (d < bd) { bd = d; best = n; } }
      if (best < 0) continue;
      if (bd < kill) { alive[a] = false; continue; }
      any = true;
      const d = v3.norm(v3.sub(att[a], nodes[best].p));
      dirs.set(best, dirs.has(best) ? v3.add(dirs.get(best), d) : d);
    }
    if (!any) break;
    for (const [n, d] of dirs) {
      const dd = v3.norm(v3.add(v3.norm(d), [r.gauss() * 0.12, 0.06, r.gauss() * 0.12]));
      const p = v3.add(nodes[n].p, v3.mul(dd, seg));
      if (nodes.some((m) => v3.len(v3.sub(m.p, p)) < seg * 0.3)) continue;
      add(n, p);
    }
  }
  const tipR = 0.012 * P.trunkR / 0.27 + 0.004, ex = 2.4;
  for (const i of [...nodes.keys()].reverse()) { const c = nodes[i].children; nodes[i].r = c.length ? Math.pow(c.reduce((s, k) => s + nodes[k].r ** ex, 0), 1 / ex) : tipR; }
  const k = P.trunkR / nodes[0].r; for (const n of nodes) n.r = Math.max(n.r * k, 0.006);
  nodes[0].r *= 1.35; if (nodes[1]) nodes[1].r *= 1.12;
  return { nodes, envelope: { cy, ry, rx }, P };
}

function paths(nodes) {
  const out = [];
  const walk = (start, from) => {
    const path = from >= 0 ? [from, start] : [start]; let cur = start;
    for (;;) {
      const c = nodes[cur].children; if (!c.length) break;
      const s = [...c].sort((a, b) => nodes[b].r - nodes[a].r);
      for (const o of s.slice(1)) walk(o, cur);
      cur = s[0]; path.push(cur);
    }
    out.push(path);
  };
  walk(0, -1);
  return out;
}

export const LODS = {
  near: { minR: 0.042, sides: (r) => (r > 0.14 ? 9 : r > 0.06 ? 6 : r > 0.03 ? 4 : 3), step: 1, cardScale: 1 },
  phone: { minR: 0.05, sides: (r) => (r > 0.14 ? 7 : r > 0.07 ? 5 : 3), step: 2, cardScale: 1.4 },
  far: { minR: 0.1, sides: (r) => (r > 0.14 ? 5 : 3), step: 3, cardScale: 2.3 },
};

/** cells: { leaf: [lit, mid, shade], bark }. */
export function build(sk, lodName, cells, seed = 7) {
  const lod = LODS[lodName], { nodes, envelope, P } = sk, r = rng(seed), m = new Mesh();
  const minR = lod.minR * Math.max(0.5, P.trunkR / 0.27);
  for (const path of paths(nodes)) {
    let pts = path.filter((i, k) => k === 0 || k === path.length - 1 || k % lod.step === 0 || nodes[i].r > 0.12);
    pts = pts.filter((i, k) => k === 0 || nodes[i].r >= minR);
    if (pts.length < 2) continue;
    const rad = pts.map((i, k) => (k === 0 && path[0] !== 0 ? Math.min(nodes[i].r, nodes[pts[1]].r * 1.05) : nodes[i].r));
    m.tube(pts.map((i) => nodes[i].p), rad, lod.sides(Math.max(...rad.slice(1))), cells.bark, { period: 1.6, cap: nodes[pts[pts.length - 1]].r > minR * 1.5 });
  }
  const tips = nodes.filter((n) => n.r < 0.05 * Math.max(0.5, P.trunkR / 0.27) + 0.01 && n.p[1] > P.crownBottom * 0.8);
  const C = [0, envelope.cy, 0], count = P.cards[lodName];
  // open crowns (olive): the leaves sit in separate clumps at branch ends, with gaps where limbs show. The clump
  // centres come from their own seed, so every LOD keeps the same outline.
  const rc = rng(seed + 99), clumps = [], ends = nodes.filter((n) => !n.children.length && n.p[1] > P.crownBottom * 0.8), i0 = m.idx.length;
  for (let t = 0; P.clumps && t < 600 && clumps.length < P.clumps; t++) {
    const c = ends[Math.floor(rc() * ends.length)].p;
    if (clumps.every((o) => v3.len(v3.sub(o.p, c)) > envelope.rx * 0.2)) clumps.push({ p: c, r: P.clumpR * rc.range(0.75, 1.35) });
  }
  for (let k = 0; k < count; k++) {
    let p;
    if (clumps.length) { const c = clumps[k % clumps.length]; p = v3.add(c.p, [r.gauss() * c.r, r.gauss() * c.r * 0.7, r.gauss() * c.r]); }
    else if (r() < 0.6) for (let t = 0; t < 20 && !p; t++) {
      const th = r() * Math.PI * 2, ph = Math.acos(r.range(-0.55, 1)), q = r.range(0.72, 1.0);
      const c = [Math.sin(ph) * Math.cos(th) * envelope.rx * q, envelope.cy + Math.cos(ph) * envelope.ry * q, Math.sin(ph) * Math.sin(th) * envelope.rx * q];
      if (tips.some((t2) => v3.len(v3.sub(t2.p, c)) < envelope.rx * 0.2)) p = c;
    }
    if (!p) { const n = tips[Math.floor(r() * tips.length)]; p = v3.add(n.p, [r.gauss() * 0.25, r.gauss() * 0.2, r.gauss() * 0.25]); }
    const out = v3.sub(p, C), q = Math.hypot(out[0] / envelope.rx, out[1] / envelope.ry, out[2] / envelope.rx);
    const up = (p[1] - (envelope.cy - envelope.ry)) / (2 * envelope.ry);
    const cell = q < 0.55 || up < 0.22 ? cells.leaf[2] : up > 0.55 && q > 0.7 ? cells.leaf[0] : cells.leaf[1];
    const nrm = v3.norm([out[0] / envelope.rx, out[1] / envelope.ry * 0.9 + 0.35, out[2] / envelope.rx]);
    const tilt = v3.norm(v3.add([nrm[0], nrm[1] * 0.45, nrm[2]], [r.gauss() * 0.3, r.gauss() * 0.25, r.gauss() * 0.3]));
    const a = v3.norm(v3.cross(tilt, Math.abs(tilt[1]) < 0.95 ? [0, 1, 0] : [1, 0, 0])), b = v3.cross(tilt, a);
    const roll = r() * Math.PI * 2, ca = Math.cos(roll), sa = Math.sin(roll);
    const s = P.cardSize * lod.cardScale * r.range(0.8, 1.2) / 2;
    m.card(p, v3.add(v3.mul(a, ca), v3.mul(b, sa)), v3.add(v3.mul(a, -sa), v3.mul(b, ca)), s, s, cell, nrm);
  }
  if (P.twoSided) m.backSide(i0);
  return m;
}
