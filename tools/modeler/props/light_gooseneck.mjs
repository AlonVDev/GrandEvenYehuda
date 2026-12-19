// Dark-green single-arm curved street light ("gooseneck"), as seen on the Hadassim main road and other
// Even Yehuda streets (data/photos/street_features.json: "dark green curved pole, single curved arm over the
// road"; KartaView 2622791529 and others, 2025). Tapered round pole on a flanged base with a collar, the top
// bends over in one smooth curve and ends in a downward bell shade with a shallow glass bowl.
// Pole axis at the origin, arm toward +X (the game reads `front` from the arm). Height ~7 m (scaled by data h).
import { Mesh, v3 } from '../lib/mesh.mjs';

export const COLOURS = ['#2f4a3a', '#24382c', '#e9e2c8', '#3a3f3c', '#fff4d6']; // paint, paint dark, glass, base metal, lamp
export const LIGHT = { poleH: 6.2, baseR: 0.085, topR: 0.055, reach: 1.35, rise: 0.55 };

export const LODS = {
  near: { sides: 12, curve: 14, shade: 16 },
  phone: { sides: 8, curve: 9, shade: 10 },
  far: { sides: 5, curve: 5, shade: 6 },
};

export function build(lod, cell, P = LIGHT) {
  const m = new Mesh();
  const S = lod.sides;
  // base: flange plate + decorative collar (the photos show a slightly wider foot)
  m.lathe([[0.0, 0], [0.2, 0], [0.2, 0.04], [0.13, 0.08], [0.115, 0.09], [0.115, 0.55], [0.13, 0.6], [0.1, 0.66], [P.baseR, 0.7]], Math.max(6, S), cell(0));
  // pole, tapered
  const n = 6, pts = [], rad = [];
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push([0, 0.7 + (P.poleH - 0.7) * t, 0]); rad.push(P.baseR + (P.topR - P.baseR) * t); }
  // arm: from the pole top, a smooth quarter-curve up and over to +X, ending pointing slightly down
  const c0 = [0, P.poleH, 0], c1 = [0, P.poleH + P.rise * 1.2, 0], c2 = [P.reach * 0.55, P.poleH + P.rise * 1.15, 0], c3 = [P.reach, P.poleH + P.rise * 0.55, 0];
  const bez = (t) => { const u = 1 - t; return v3.add(v3.add(v3.mul(c0, u * u * u), v3.mul(c1, 3 * u * u * t)), v3.add(v3.mul(c2, 3 * u * t * t), v3.mul(c3, t * t * t))); };
  for (let i = 1; i <= lod.curve; i++) { const t = i / lod.curve; pts.push(bez(t)); rad.push(P.topR - (P.topR - 0.035) * t); }
  m.tube(pts, rad, S, cell(0), { period: 100 });
  // small ring collars (a detail seen on the poles) on the near model only
  if (lod.sides >= 10) for (const y of [2.6, P.poleH - 0.1]) m.lathe([[P.baseR * 0.9, y - 0.03], [P.baseR + 0.015, y - 0.015], [P.baseR + 0.015, y + 0.015], [P.baseR * 0.9, y + 0.03]], S, cell(1));
  // shade: hangs below the arm end; bell shape, dark green outside
  const hx = c3[0] + 0.05, hy = c3[1] - 0.02;
  m.lathe([[0.03, 0.12], [0.05, 0.1], [0.12, 0.06], [0.22, -0.02], [0.27, -0.1], [0.28, -0.13]], lod.shade, cell(0), [hx, hy, 0], { flip: true });
  // glass bowl under the shade (lamp colour, glows at night via the game's lamp head)
  m.lathe([[0.27, -0.13], [0.23, -0.17], [0.14, -0.2], [0.0, -0.21]], lod.shade, cell(2), [hx, hy, 0], { flip: true });
  return { mesh: m, head: [hx, hy - 0.18, 0] };
}
