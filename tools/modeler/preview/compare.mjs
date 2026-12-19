import sharp from 'sharp';
const [out, h, ...imgs] = process.argv.slice(2); const H = +h;
const bufs = await Promise.all(imgs.map((f) => sharp(f).resize({ height: H }).toBuffer({ resolveWithObject: true })));
const W = bufs.reduce((s, b) => s + b.info.width + 8, -8);
let x = 0; const comp = bufs.map((b) => { const c = { input: b.data, left: x, top: 0 }; x += b.info.width + 8; return c; });
await sharp({ create: { width: W, height: H, channels: 3, background: '#ffffff' } }).composite(comp).jpeg({ quality: 85 }).toFile(out); console.log(out, W, H);
