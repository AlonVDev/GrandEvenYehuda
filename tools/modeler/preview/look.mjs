// look.mjs <x,y> <swaps a=b[,..]|-> <out-prefix> <shot>...   shot = name:prop|tree:index:dist:azDeg:up[:lookUp]  (nearest instance)
// Adds a camera override to the served main.ts in the browser only; the repo is not touched.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright');
const [at, swaps, pre, ...shots] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 960, height: 540 } }); p.setDefaultTimeout(90000);
const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' || /tree model|prop |landmark/i.test(m.text())) errs.push(m.text()); });
await p.route('**/src/main.ts*', async (r) => { const res = await r.fetch(); let t = await res.text(); const n = t.length;
  t = t.replace(/renderer\.render\(scene, camera\)/, '(window.__w = world, window.__p = player, window.__c && (camera.position.set(...window.__c[0]), camera.lookAt(...window.__c[1]), camera.updateMatrixWorld()), renderer.render(scene, camera))'); if (t.length === n) errs.push('no camera hook'); await r.fulfill({ response: res, body: t }); });
if (swaps !== '-') await p.route('**/manifest.json*', async (r) => { const res = await r.fetch(), j = await res.json(); for (const s of swaps.split(',')) { const [a, c] = s.split('='); const sec = j.trees[c] ? 'trees' : 'props'; j[sec][a] = j[sec][c]; } await r.fulfill({ response: res, json: j }); });
await p.goto('http://localhost:5199/?at=' + at);
await p.waitForFunction(() => { const x = document.querySelector('[data-act="play"]'); return x && !x.disabled; }, null, { timeout: 120000 });
await p.click('[data-act="play"]'); await p.waitForTimeout(5000);
for (const s of shots) {
  const [name, kind, idx, dist, az, up, lu = ''] = s.split(':');
  const f = await p.evaluate(([kind, idx, dist, az, up, at, lu]) => {
    const st = kind === 'prop' ? 6 : 7, [px, py] = at.split(',').map(Number), off = kind === 'prop' ? 1 : 0; let best = null, bd = 1e9, n = 0;
    for (const a of kind === 'prop' ? window.__w.propArrays() : window.__w.treeArrays()) for (let i = 0; i < a.length; i += st) { if ((kind === 'prop' ? a[i] : a[i + 6]) !== idx) continue; n++; const d = Math.hypot(a[i + off] - px, -a[i + off + 2] - py); if (d < bd) { bd = d; best = [a[i + off], a[i + off + 1], a[i + off + 2], a[i + (kind === 'prop' ? 4 : 5)], a[i + (kind === 'prop' ? 5 : 4)]]; } }
    if (!best) return null; const [x, y, z, yaw, h] = best, t = (kind === 'prop' ? yaw : 0) + az * Math.PI / 180;
    window.__c = [[x + Math.sin(t) * dist, y + up, z + Math.cos(t) * dist], [x, y + (lu ? +lu : Math.min(h, 8) * 0.5), z]]; return { n, d: Math.round(bd), x: Math.round(x), y: Math.round(-z), h: +h.toFixed(2) };
  }, [kind, +idx, +dist, +az, +up, at, lu]);
  await p.waitForTimeout(4000); await p.screenshot({ path: pre + name + '.png' }); console.log(name, JSON.stringify(f));
}
console.log(errs.slice(0, 6)); await b.close();
