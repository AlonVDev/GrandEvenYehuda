// Textures painted by script: SVG drawn by code, rasterised with sharp (librsvg), output WebP.
import sharp from 'sharp';
import { rng } from './mesh.mjs';

const hex = (c) => '#' + c.map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);

/** A leaf cluster in a square cell of size S: twigs from the lower centre, small elliptic leaves along them.
 *  leaf: { len, wid } in px; colours: { top, under, twig } RGB arrays; shade multiplies everything (AO variants). */
export function leafClusterSVG(S, seed, { len = 26, wid = 12, top = [47, 92, 40], under = [92, 128, 70], twig = [96, 88, 72], shade = 1, twigs = 9, leavesPerTwig = 34, light = [0, 0], bloom = 0, flower = [134, 108, 196] } = {}) {
  const r = rng(seed); let out = '';
  const sh = (c) => hex(c.map((x) => x * shade));
  for (let t = 0; t < twigs; t++) {
    // twig: a gently curved line from near the centre outwards
    const a0 = r.range(0, Math.PI * 2), L = r.range(0.28, 0.46) * S;
    const x0 = S / 2 + r.gauss() * S * 0.05, y0 = S / 2 + r.gauss() * S * 0.05;
    const bend = r.range(-0.6, 0.6);
    const pt = (u) => { const a = a0 + bend * u; return [x0 + Math.cos(a) * L * u, y0 + Math.sin(a) * L * u]; };
    const [x1, y1] = pt(0.5), [x2, y2] = pt(1);
    out += `<path d="M${x0.toFixed(1)},${y0.toFixed(1)} Q${x1.toFixed(1)},${y1.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}" stroke="${sh(twig)}" stroke-width="${(2.2 * S / 512).toFixed(2)}" fill="none" stroke-linecap="round"/>`;
    const fl = t >= twigs - bloom; // the last twigs carry flowers instead of leaves (drawn on top)
    for (let k = 0; k < leavesPerTwig; k++) {
      const u = 0.15 + 0.85 * (k / leavesPerTwig) + r.range(-0.03, 0.03);
      const [px, py] = pt(u);
      const side = k % 2 ? 1 : -1, ang = (a0 + bend * u) * 180 / Math.PI + side * r.range(25, 70) + r.gauss() * 12;
      const s = r.range(0.75, 1.15) * (0.75 + 0.35 * u) * S / 512;
      const l = len * s, w = wid * s * r.range(0.85, 1.1);
      // seen from above or below: mix of top and underside colours, plus per-leaf variation
      const under_ = r() < 0.22, tint = r.range(-0.12, 0.12);
      let c = fl ? flower : under_ ? under : top; c = c.map((x) => x * (1 + tint));
      // light from the upper-left of the card: brighter leaves there
      const lx = (px / S - 0.5) * light[0] + (0.5 - py / S) * light[1]; c = c.map((x) => x * (1 + 0.25 * lx));
      const cx = px + Math.cos(ang * Math.PI / 180) * l * 0.55, cy = py + Math.sin(ang * Math.PI / 180) * l * 0.55;
      out += `<g transform="translate(${cx.toFixed(1)},${cy.toFixed(1)}) rotate(${ang.toFixed(1)})">` +
        `<path d="M${(-l / 2).toFixed(1)},0 C${(-l / 4).toFixed(1)},${(-w * 0.62).toFixed(1)} ${(l * 0.3).toFixed(1)},${(-w * 0.6).toFixed(1)} ${(l / 2).toFixed(1)},0 C${(l * 0.3).toFixed(1)},${(w * 0.6).toFixed(1)} ${(-l / 4).toFixed(1)},${(w * 0.62).toFixed(1)} ${(-l / 2).toFixed(1)},0Z" fill="${sh(c)}"/>` +
        (under_ ? '' : `<path d="M${(-l * 0.3).toFixed(1)},${(-w * 0.12).toFixed(1)} Q0,${(-w * 0.32).toFixed(1)} ${(l * 0.3).toFixed(1)},${(-w * 0.1).toFixed(1)}" stroke="${sh(mix(c, [210, 225, 190], 0.35))}" stroke-width="${(1.4 * s).toFixed(2)}" fill="none" opacity="0.7"/>`) +
        `<line x1="${(-l * 0.45).toFixed(1)}" y1="0" x2="${(l * 0.42).toFixed(1)}" y2="0" stroke="${sh(mix(c, [20, 40, 15], 0.4))}" stroke-width="${(0.9 * s).toFixed(2)}" opacity="0.6"/></g>`;
    }
  }
  return out;
}

/** Smooth grey ficus-like bark with blotches (feTurbulence). */
export function barkSVG(S, seed, { base = [128, 124, 112], dark = [92, 88, 80], light = [165, 160, 148] } = {}) {
  return `<defs><filter id="b${seed}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.012 0.05" numOctaves="4" seed="${seed}" stitchTiles="stitch"/>` +
    `<feColorMatrix type="matrix" values="0 0 0 0 ${(light[0] - dark[0]) / 255 * 0 + dark[0] / 255}  0 0 0 0 ${dark[1] / 255}  0 0 0 0 ${dark[2] / 255}  1.6 0 0 0 -0.45"/></filter>` +
    `<filter id="c${seed}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.04 0.006" numOctaves="3" seed="${seed + 7}" stitchTiles="stitch"/>` +
    `<feColorMatrix type="matrix" values="0 0 0 0 ${light[0] / 255}  0 0 0 0 ${light[1] / 255}  0 0 0 0 ${light[2] / 255}  1.4 0 0 0 -0.55"/></filter></defs>` +
    `<rect width="${S}" height="${S}" fill="${hex(base)}"/><rect width="${S}" height="${S}" filter="url(#b${seed})"/><rect width="${S}" height="${S}" filter="url(#c${seed})"/>`;
}

/** Compose cells into one atlas. cells: [{x, y, w, h, svg (inner), opaque?}] in px of the full-size atlas.
 *  Transparent texels get the average leaf colour (no dark fringes when mipmapped). Returns {webp, png}. */
export async function atlas(size, cells, { fill = [52, 88, 44], outSizes = [size], quality = 82 } = {}) {
  const body = cells.map((c) => `<svg x="${c.x}" y="${c.y}" width="${c.w}" height="${c.h}" viewBox="0 0 ${c.vw ?? c.w} ${c.vh ?? c.h}">${c.svg}</svg>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">${body}</svg>`;
  const { data, info } = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] < 8) { data[i] = fill[0]; data[i + 1] = fill[1]; data[i + 2] = fill[2]; data[i + 3] = 0; }
  const out = {};
  for (const s of outSizes) {
    const img = sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).resize(s, s, { kernel: 'lanczos3' });
    out[s] = { webp: await img.clone().webp({ quality, alphaQuality: quality + 8, effort: 6 }).toBuffer(), png: await img.clone().png().toBuffer() };
  }
  return out;
}

/** A tiny flat-colour palette atlas (props): n x n cells of solid colours. Returns {webp, cell(i)}. */
export async function palette(colours, size = 64) {
  const n = Math.ceil(Math.sqrt(colours.length)), c = size / n;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">` + colours.map((col, i) => `<rect x="${(i % n) * c}" y="${Math.floor(i / n) * c}" width="${c}" height="${c}" fill="${col}"/>`).join('') + '</svg>';
  const webp = await sharp(Buffer.from(svg)).webp({ lossless: true }).toBuffer();
  const png = await sharp(Buffer.from(svg)).png().toBuffer();
  const cell = (i) => { const x = (i % n) / n, y = Math.floor(i / n) / n, e = 0.3 / n; return { u0: x + e, v0: y + e, u1: x + 1 / n - e, v1: y + 1 / n - e }; };
  return { webp, png, cell };
}

/** Dense rounded leaf clump (ficus, citrus, olive with other params): leaves scattered in an irregular disc,
 *  drawn back to front (first ones darker: self-shadowing inside the clump), oriented roughly outward. */
export function leafClumpSVG(S, seed, { n = 260, len = 40, wid = 18, top = [47, 92, 40], under = [92, 128, 70], twig = [96, 88, 72], shade = 1, lobes = 5, fill = 0.46, light = [0.3, 0.5], underShare = 0.15, taper = 0.62, fruit = 0 } = {}) {
  const r = rng(seed); let out = '';
  const lobe = Array.from({ length: lobes }, () => [r.range(0, Math.PI * 2), r.range(0.1, 0.25)]);
  const edge = (a) => fill * S * (1 - 0.18 + lobe.reduce((s, [p, k]) => s + k * 0.5 * (1 + Math.cos(a - p)), 0) / lobes);
  const sh = (c, k) => hex(c.map((x) => x * shade * k));
  // a few visible twigs
  for (let t = 0; t < 7; t++) { const a = r.range(0, Math.PI * 2), R = edge(a) * r.range(0.5, 0.9); out += `<path d="M${S / 2},${S / 2} Q${(S / 2 + Math.cos(a + 0.3) * R * 0.5).toFixed(1)},${(S / 2 + Math.sin(a + 0.3) * R * 0.5).toFixed(1)} ${(S / 2 + Math.cos(a) * R).toFixed(1)},${(S / 2 + Math.sin(a) * R).toFixed(1)}" stroke="${sh(twig, 0.8)}" stroke-width="${(3 * S / 512).toFixed(1)}" fill="none"/>`; }
  for (let k = 0; k < n; k++) {
    const a = r.range(0, Math.PI * 2), d = Math.sqrt(r()) * edge(a);
    const px = S / 2 + Math.cos(a) * d, py = S / 2 + Math.sin(a) * d;
    const depth = k / n; // later = on top
    const ang = a * 180 / Math.PI + r.gauss() * 50;
    const s = r.range(0.8, 1.15) * S / 512, l = len * s, w = wid * s;
    const und = r() < underShare; let c = (und ? under : top).map((x) => x * (1 + r.range(-0.1, 0.1)));
    const lx = (px / S - 0.5) * light[0] + (0.5 - py / S) * light[1];
    const k2 = (0.62 + 0.38 * depth) * (1 + 0.3 * lx);
    const ta = taper;
    out += `<g transform="translate(${px.toFixed(1)},${py.toFixed(1)}) rotate(${ang.toFixed(1)})">` +
      `<path d="M0,0 C${(l * 0.2).toFixed(1)},${(-w * ta).toFixed(1)} ${(l * 0.75).toFixed(1)},${(-w * 0.55).toFixed(1)} ${l.toFixed(1)},0 C${(l * 0.75).toFixed(1)},${(w * 0.55).toFixed(1)} ${(l * 0.2).toFixed(1)},${(w * ta).toFixed(1)} 0,0Z" fill="${sh(c, k2)}"/>` +
      (und ? '' : `<path d="M${(l * 0.2).toFixed(1)},${(-w * 0.15).toFixed(1)} Q${(l * 0.5).toFixed(1)},${(-w * 0.33).toFixed(1)} ${(l * 0.85).toFixed(1)},${(-w * 0.08).toFixed(1)}" stroke="${sh(mix(c, [225, 235, 205], 0.45), k2)}" stroke-width="${(1.6 * s).toFixed(2)}" fill="none" opacity="${(0.35 + 0.5 * depth).toFixed(2)}"/>`) +
      `<line x1="${(l * 0.05).toFixed(1)}" y1="0" x2="${(l * 0.9).toFixed(1)}" y2="0" stroke="${sh(mix(c, [20, 40, 15], 0.45), k2)}" stroke-width="${(1.0 * s).toFixed(2)}" opacity="0.55"/></g>`;
    if (fruit && r() < fruit / n) { const fr = r.range(9, 13) * S / 512; out += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${fr.toFixed(1)}" fill="${sh([226, 128, 30], k2)}"/><circle cx="${(px - fr * 0.3).toFixed(1)}" cy="${(py - fr * 0.3).toFixed(1)}" r="${(fr * 0.35).toFixed(1)}" fill="${sh([250, 190, 90], k2)}" opacity="0.6"/>`; }
  }
  return out;
}

/** Pinnate palm frond (Canary date palm): rachis down the middle of the cell (base at the top, tip at the bottom),
 *  stiff leaflets on both sides angled toward the tip, shorter near the base and the tip. */
export function pinnateSVG(S, seed, { col = [74, 112, 46], rachis = [150, 140, 80], shade = 1, n = 70, dead = false } = {}) {
  const r = rng(seed), sh = (c, k = 1) => hex(c.map((x) => x * shade * k)); let out = '';
  out += `<path d="M${S / 2},0 L${S / 2},${S}" stroke="${sh(rachis)}" stroke-width="${(6 * S / 512).toFixed(1)}"/>`;
  for (let i = 0; i < n; i++) {
    const t = 0.06 + 0.92 * (i / n), y = t * S, L = S * 0.48 * Math.sin(Math.PI * Math.min(1, t * 1.05)) ** 0.6 * r.range(0.85, 1.05);
    for (const side of [-1, 1]) {
      const ang = (side * (40 + r.gauss() * 6)) * Math.PI / 180, droop = dead ? r.range(0.2, 0.5) : r.range(0, 0.12);
      const x2 = S / 2 + side * Math.sin(Math.abs(ang)) * L, y2 = y + Math.cos(ang) * L * (0.55 + droop);
      const c = col.map((x) => x * r.range(0.85, 1.12) * (side > 0 ? 1 : 0.9));
      out += `<path d="M${S / 2},${y.toFixed(1)} Q${((S / 2 + x2) / 2).toFixed(1)},${(y + (y2 - y) * 0.3).toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}" stroke="${sh(c)}" stroke-width="${(r.range(5, 7) * S / 512).toFixed(1)}" stroke-linecap="round" fill="none"/>`;
    }
  }
  return out;
}

/** Fan palm leaf (Washingtonia): segments radiating down from the petiole tip at the top centre, split tips, threads. */
export function fanSVG(S, seed, { col = [82, 118, 52], shade = 1, n = 46, dead = false } = {}) {
  const r = rng(seed), sh = (c, k = 1) => hex(c.map((x) => x * shade * k)); let out = '';
  const cx = S / 2, cy = S * 0.06;
  for (let i = 0; i < n; i++) {
    const a = (90 + (i / (n - 1) - 0.5) * 112) * Math.PI / 180, L = S * r.range(0.8, 0.92) * (dead ? r.range(0.7, 1) : 1);
    const w = S * 0.018, x2 = cx + Math.cos(a) * L, y2 = cy + Math.sin(a) * L * (dead ? 1 : 0.9);
    const nx = -Math.sin(a), ny = Math.cos(a);
    const c = col.map((x) => x * r.range(0.86, 1.12) * (i % 2 ? 1 : 0.88));
    const split = L * 0.78, xs = cx + Math.cos(a) * split, ys = cy + Math.sin(a) * split;
    out += `<path d="M${cx},${cy} L${(xs + nx * w).toFixed(1)},${(ys + ny * w).toFixed(1)} L${(x2 + nx * w * 0.8).toFixed(1)},${(y2 + ny * w * 0.8).toFixed(1)} L${xs.toFixed(1)},${ys.toFixed(1)} L${(x2 - nx * w * 0.8).toFixed(1)},${(y2 - ny * w * 0.8).toFixed(1)} L${(xs - nx * w).toFixed(1)},${(ys - ny * w).toFixed(1)}Z" fill="${sh(c)}"/>`;
    out += `<line x1="${cx}" y1="${cy}" x2="${xs.toFixed(1)}" y2="${ys.toFixed(1)}" stroke="${sh(c, 0.75)}" stroke-width="${(1.2 * S / 512).toFixed(1)}"/>`;
  }
  out += `<circle cx="${cx}" cy="${cy}" r="${(S * 0.03).toFixed(1)}" fill="${sh(col, 0.7)}"/>`;
  return out;
}

/** A whole fan leaf seen from above: hub at 30 % of the height, segments joined for half their length, then split with loose tips. */
export function fanLeafSVG(S, seed, { col = [98, 132, 62], shade = 1, n = 40 } = {}) {
  const r = rng(seed), sh = (c, k = 1) => hex(c.map((x) => x * shade * k)), cx = S / 2, cy = S * 0.3, step = 230 / (n - 1); let out = '', ribs = '';
  for (let i = 0; i < n; i++) {
    const deg = 90 + (i / (n - 1) - 0.5) * 230, off = Math.abs(deg - 90) / 115, L = S * (0.65 - 0.25 * off) * r.range(0.92, 1.02), split = L * 0.5;
    const at = (d, l) => { const a = d * Math.PI / 180; return `${(cx + Math.cos(a) * l).toFixed(1)},${(cy + Math.sin(a) * l).toFixed(1)}`; };
    const c = col.map((x) => x * r.range(0.9, 1.12) * (i % 2 ? 1.04 : 0.84)), h = step * 0.56, tip = deg + r.gauss() * 1.2;
    out += `<path d="M${cx},${cy} L${at(deg - h, split)} L${at(tip - h * 0.45, L * 0.8)} L${at(tip, L)} L${at(tip + h * 0.45, L * 0.8)} L${at(deg + h, split)}Z" fill="${sh(c)}"/>`;
    ribs += `<path d="M${cx},${cy} L${at(deg, split * 1.15)}" stroke="${sh(c, 1.22)}" stroke-width="${(1.3 * S / 512).toFixed(1)}" opacity="0.7"/>`;
  }
  return out + ribs + `<circle cx="${cx}" cy="${cy}" r="${(S * 0.022).toFixed(1)}" fill="${sh([150, 150, 84])}"/>`;
}

/** Palm trunk: washingtonia (grey with horizontal rings) or canary (diamond leaf-base pattern). */
export function palmTrunkSVG(S, seed, kind) {
  const r = rng(seed); let out = '';
  if (kind === 'canary') {
    out += `<rect width="${S}" height="${S}" fill="#7a5a3a"/>`;
    const nx = 6, ny = 8, w = S / nx, h = S / ny;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const x = i * w + (j % 2 ? w / 2 : 0), y = j * h, k = r.range(0.85, 1.15);
      out += `<path d="M${x},${y - h * 0.55} L${x + w * 0.5},${y} L${x},${y + h * 0.55} L${x - w * 0.5},${y}Z" fill="${hex([148 * k, 112 * k, 74 * k])}" stroke="#4a3522" stroke-width="${(3 * S / 512).toFixed(1)}"/>`;
    }
  } else {
    out += `<rect width="${S}" height="${S}" fill="#8c8270"/>`;
    for (let j = 0; j < 40; j++) { const y = (j + r.range(-0.2, 0.2)) * S / 40; out += `<rect x="0" y="${y.toFixed(1)}" width="${S}" height="${(S / 140).toFixed(1)}" fill="${hex([96, 86, 72].map((x) => x * r.range(0.8, 1.1)))}" opacity="0.8"/>`; }
    out += `<rect width="${S}" height="${S}" filter="url(#pt${seed})" opacity="0.5"/><defs><filter id="pt${seed}"><feTurbulence type="fractalNoise" baseFrequency="0.05 0.008" numOctaves="3" seed="${seed}"/><feColorMatrix type="matrix" values="0 0 0 0 0.35 0 0 0 0 0.32 0 0 0 0 0.28 1.5 0 0 0 -0.5"/></filter></defs>`;
  }
  return out;
}
