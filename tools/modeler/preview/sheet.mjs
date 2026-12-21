// node preview/sheet.mjs out.jpg cols width img...: contact sheet of previews (each scaled to width).
import sharp from 'sharp';
const [out, cols, w, ...f] = process.argv.slice(2), W = +w, C = +cols, H = Math.round(W * 0.56);
const c = await Promise.all(f.map(async (p, i) => ({ input: await sharp(p).resize(W, H, { fit: 'contain', background: '#fff' }).toBuffer(), left: (i % C) * W, top: Math.floor(i / C) * H })));
await sharp({ create: { width: W * C, height: H * Math.ceil(f.length / C), channels: 3, background: '#fff' } }).composite(c).jpeg({ quality: 88 }).toFile(out);
