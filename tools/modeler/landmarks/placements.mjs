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

// Council (w1083211542): front part, south facade = (753.7,128.2) -> (763.1,124.4); outward = south-south-west.
const cf = facade([753.7, 128.2], [763.1, 124.4], true);
const ce = facade([763.1, 124.4], [768.3, 137.4], true);  // east wall of the front block
// Synagogue (w1083704087): arcade NNE face (794.5,228.8) -> (780.6,237.5).
const sf = facade([794.5, 228.8], [780.6, 237.5], true);
// Guard house (w1087141032): main cube, street (south) face (136.2,386.9) -> (142.7,387.4); west wall (135.7,393.4) -> (136.2,386.9).
const gs = facade([136.2, 386.9], [142.7, 387.4], true);
const gw = facade([135.7, 393.4], [136.2, 386.9], true);

export const LANDMARKS = {
  w1083211542: {
    label: 'Even Yehuda local council', basedOn: 'Commons council photos 1-3 (2021): two flagpoles on the roof edge above the entrance (Israeli and council flags), a tall flagpole in the front bed, a disc on the roof box, slim masts, wooden pergola east of the entrance; spec w1083211542',
    items: [
      { part: 'flagpole_roof_il', x: cf.at(0.6, -0.5)[0], y: cf.at(0.6, -0.5)[1], yawDeg: cf.yaw, on: 'roof', roofPart: 'front' },
      { part: 'flagpole_roof_council', x: cf.at(9.5, -0.5)[0], y: cf.at(9.5, -0.5)[1], yawDeg: cf.yaw, on: 'roof', roofPart: 'front' },
      { part: 'flagpole_ground_il', x: cf.at(0.8, 3.0)[0], y: cf.at(0.8, 3.0)[1], yawDeg: cf.yaw, on: 'ground' },
      { part: 'crest_disc', x: 761.3, y: 132.4, yawDeg: cf.yaw, on: 'roof', roofPart: 'roof_box' },
      ...[0.3, 0.55, 0.8].map((t) => { const p = ce.at(t * 14, -0.4); return { part: 'antenna', x: p[0], y: p[1], yawDeg: ce.yaw, on: 'roof', roofPart: 'front' }; }),
      { part: 'pergola_wood', x: cf.at(12.5, 1.0)[0], y: cf.at(12.5, 1.0)[1], yawDeg: cf.yaw, on: 'ground' },
    ],
  },
  w1083704087: {
    label: 'Main synagogue', basedOn: 'Commons synagogue photo 1 (2021): tall wire Hanukkah menorah left (east) of the arcade, white slatted pergola in the forecourt; spec w1083704087',
    items: [
      { part: 'menorah', x: sf.at(-2.5, -2.0)[0], y: sf.at(-2.5, -2.0)[1], yawDeg: sf.yaw, on: 'ground' },
      { part: 'pergola_slatted', x: sf.at(-1.0, 4.0)[0], y: sf.at(-1.0, 4.0)[1], yawDeg: sf.yaw, on: 'ground' },
    ],
  },
  w1087141032: {
    label: 'Guard house (Beit HaShomer)', basedOn: 'Commons guard house photos 1-5 (2021): eave of battens and fibre-cement sheets hanging on the left (west) side, sagging chain-link fence along the pavement; spec w1087141032',
    items: [
      { part: 'eave_battens', x: gw.at(3.25, 0)[0], y: gw.at(3.25, 0)[1], yawDeg: gw.yaw, on: 'roof', roofPart: 'main' },
      ...[-1, 0, 1, 2, 3].map((k) => { const p = gs.at(3.25 + k * 2.5, 3.0); return { part: 'chain_link', x: p[0], y: p[1], yawDeg: gs.yaw, on: 'ground' }; }),
    ],
  },
};
