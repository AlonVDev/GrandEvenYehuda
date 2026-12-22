// Garden textures painted by script: a tileable hedge surface (public/models/ground/<size>/hedge.jpg, tinted per hedge
// by the game) and a sheet with two twigs, leaves and flower bracts (public/models/garden/twigs.webp). Own work, seeded.
import { mkdirSync } from 'node:fs';
import sharp from 'sharp';
import { rng } from './lib/mesh.mjs';

const hex = (c) => '#' + c.map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('');
const leaf = (x, y, a, l, w, fill, vein) => `<g transform="translate(${x.toFixed(1)},${y.toFixed(1)}) rotate(${a.toFixed(0)})"><path d="M0,0 C${(l * 0.25).toFixed(1)},${(-w * 0.7).toFixed(1)} ${(l * 0.7).toFixed(1)},${(-w * 0.55).toFixed(1)} ${l.toFixed(1)},0 C${(l * 0.7).toFixed(1)},${(w * 0.55).toFixed(1)} ${(l * 0.25).toFixed(1)},${(w * 0.7).toFixed(1)} 0,0Z" fill="${fill}"/><path d="M${(l * 0.08).toFixed(1)},0 L${(l * 0.9).toFixed(1)},0" stroke="${vein}" stroke-width="${(w * 0.09).toFixed(2)}"/></g>`;

/** Leaves from deep and dark to lit ones on top, repeated across the borders so the picture tiles. */
function hedgeSVG(S, seed) {
  const r = rng(seed); let out = `<rect width="${S}" height="${S}" fill="#1b2414"/>`;
  const N = 2100;
  for (let k = 0; k < N; k++) {
    const d = k / N, x = r() * S, y = r() * S, l = S * r.range(0.042, 0.07), w = l * r.range(0.45, 0.6), a = r() * 360;
    const lit = (0.3 + 0.7 * d ** 1.3) * r.range(0.78, 1.18), warm = r() < 0.06 ? 1.25 : 1;
    const f = hex([98 * lit * warm, 132 * lit, 66 * lit]), v = hex([128 * lit, 158 * lit, 96 * lit]);
    for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) if (x + dx > -l && x + dx < S + l && y + dy > -l && y + dy < S + l) out += leaf(x + dx, y + dy, a, l, w, f, v);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}">${out}</svg>`;
}

/** A twig growing up from the bottom middle, in near-neutral greys (the game tints it). */
function twigSVG(S, seed, flower) {
  const r = rng(seed); let out = '';
  for (let t = 0; t < 7; t++) {
    const a = (t / 6 - 0.5) * 1.7 + r.gauss() * 0.08, L = S * r.range(0.62, 0.86) * (1 - 0.25 * Math.abs(a)), n = 13;
    const pt = (u) => [S / 2 + Math.sin(a * (0.5 + 0.5 * u)) * L * u, S * 0.98 - Math.cos(a * (0.5 + 0.5 * u)) * L * u];
    const [x1, y1] = pt(0.5), [x2, y2] = pt(1);
    out += `<path d="M${S / 2},${S} Q${x1.toFixed(1)},${y1.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}" stroke="#7d7564" stroke-width="${S / 90}" fill="none"/>`;
    for (let k = 0; k < n; k++) {
      const u = 0.12 + 0.88 * k / (n - 1), [x, y] = pt(u), side = k % 2 ? 1 : -1, lit = (0.6 + 0.4 * u) * r.range(0.85, 1.12);
      const ang = a * 57.3 - 90 + side * r.range(30, 75), l = S * r.range(0.13, 0.19) * (flower ? 0.9 : 1), w = l * (flower ? 0.85 : 0.52);
      out += leaf(x, y, ang, l, w, hex(flower ? [235 * lit, 225 * lit, 230 * lit] : [205 * lit, 225 * lit, 185 * lit]), hex([160 * lit, 165 * lit, 150 * lit]));
    }
  }
  return out;
}

export async function garden(root, man) {
  const big = await sharp(Buffer.from(hedgeSVG(1024, 5))).png().toBuffer();
  for (const s of [256, 512]) await sharp(big).resize(s, s).jpeg({ quality: 80 }).toFile(`${root}ground/${s}/hedge.jpg`);
  mkdirSync(root + 'garden', { recursive: true });
  const S = 256, svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${2 * S}" height="${S}">${twigSVG(S, 3, false)}<g transform="translate(${S},0)">${twigSVG(S, 4, true)}</g></svg>`;
  const { data, info } = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] < 8) { data[i] = 150; data[i + 1] = 158; data[i + 2] = 140; data[i + 3] = 0; }
  await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).webp({ quality: 78, alphaQuality: 90, exact: true }).toFile(root + 'garden/twigs.webp');
  man.ground.textures.hedge = { color: 'hedge.jpg', source: 'own (tools/modeler/garden.mjs)' };
}
