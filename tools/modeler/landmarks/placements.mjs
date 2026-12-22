// Placements of landmark parts per building (data frame: x east, y north, metres). yawDeg: the game sets
// rotation.y = yawDeg (degrees), so yaw 0 = model +X east, +Z south; a part's +Z faces data direction (yawDeg - 90).
// on: "ground" (terrain at x,y) or "roof" (top of the generator's roof of `roofPart` at x,y; parapet excluded).
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k];
const dir = (a, b) => { const d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d); return [d[0] / l, d[1] / l]; };
const ang = (d) => Math.atan2(d[1], d[0]) * 180 / Math.PI;
const r1 = (p) => p.map((x) => Math.round(x * 10) / 10);

/** Edge a -> b of a facade, `out` = unit normal pointing away from the building. Positions along/out of it. */
function facade(a, b, inward) {
  const e = dir(a, b), out = inward ? [e[1], -e[0]] : [-e[1], e[0]];
  return { at: (s, o) => r1(add(add(a, e, s), out, o)), yaw: Math.round(ang(e)) };
}

// Corners below are read on the 2026 aerial (same numbers as the rings in data/specs/<id>.json, "frame": "aerial_true"); G = the picture's own offset (data/scripts/basemap.py PAR).
const G = ([x, y]) => [x + 0.25, y + 0.24];
// Council (w1083211542): front part, south facade; east wall of the front block; crest on the south edge of the roof box.
const cf = facade(G([752.6, 125.6]), G([761.2, 121.7]), true);
const ce = facade(G([761.2, 121.7]), G([764.0, 126.6]), true);
const cb = facade(G([759.0, 138.3]), G([763.5, 136.2]), true);
// Synagogue (w1083704087): outer face of the arcade, on the south-west side.
const sf = facade(G([772.4, 224.6]), G([783.9, 215.9]), true);
// Guard house (w9000000001; w1087141032 is another house): balcony face (south-east, along the road) and south-west wall.
const gs = facade(G([153.1, 392.9]), G([155.8, 398.3]), true);
const gw = facade(G([147.7, 395.6]), G([153.1, 392.9]), true);

export const LANDMARKS = {
  w1083211542: {
    label: 'Even Yehuda local council', basedOn: 'Commons council photos 1-3 (2021): two flagpoles on the roof edge above the entrance (Israeli and council flags), a tall flagpole in the front bed, a disc on the roof box, slim masts, wooden pergola east of the entrance; spec w1083211542',
    items: [
      { part: 'flagpole_roof_il', x: cf.at(0.6, -0.5)[0], y: cf.at(0.6, -0.5)[1], yawDeg: cf.yaw, on: 'roof', roofPart: 'front' },
      { part: 'flagpole_roof_council', x: cf.at(9.5, -0.5)[0], y: cf.at(9.5, -0.5)[1], yawDeg: cf.yaw, on: 'roof', roofPart: 'front' },
      { part: 'flagpole_ground_il', x: cf.at(2.0, 1.4)[0], y: cf.at(2.0, 1.4)[1], yawDeg: cf.yaw, on: 'ground' },
      { part: 'crest_disc', x: cb.at(2.5, -0.4)[0], y: cb.at(2.5, -0.4)[1], yawDeg: cb.yaw, on: 'roof', roofPart: 'roof_box' },
      ...[0.3, 0.55, 0.8].map((t) => { const p = ce.at(t * 5.6, -0.4); return { part: 'antenna', x: p[0], y: p[1], yawDeg: ce.yaw, on: 'roof', roofPart: 'front' }; }),
      { part: 'pergola_wood', x: cf.at(12.5, 1.0)[0], y: cf.at(12.5, 1.0)[1], yawDeg: cf.yaw, on: 'ground' },
    ],
  },
  w1083704087: {
    label: 'Main synagogue', basedOn: 'Commons synagogue photo 1 (2021): tall wire Hanukkah menorah left of the arcade (seen from in front), white slatted pergola in the forecourt; spec w1083704087',
    items: [
      { part: 'menorah', x: sf.at(-2.5, -2.0)[0], y: sf.at(-2.5, -2.0)[1], yawDeg: sf.yaw, on: 'ground' },
      { part: 'pergola_slatted', x: sf.at(-1.0, 4.0)[0], y: sf.at(-1.0, 4.0)[1], yawDeg: sf.yaw, on: 'ground' },
    ],
  },
  w9000000001: {
    label: 'Guard house (Beit HaShomer)', basedOn: 'Commons guard house photos 1-5 (2021): eave of battens and fibre-cement sheets hanging on the left side (seen from the road), sagging chain-link fence along the pavement; spec w9000000001',
    items: [
      { part: 'eave_battens', x: gw.at(3, 0)[0], y: gw.at(3, 0)[1], yawDeg: gw.yaw, on: 'roof', roofPart: 'main' },
      ...[-1, 0, 1, 2, 3].map((k) => { const p = gs.at(3 + k * 2.5, 0.5); return { part: 'chain_link', x: p[0], y: p[1], yawDeg: gs.yaw, on: 'ground' }; }),
    ],
  },
};
