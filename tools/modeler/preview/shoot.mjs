// node preview/shoot.mjs out.png "query" [out2 query2 ...]: renders view.html (files as /models/<path>) in headless Chrome (SwiftShader WebGL) and saves a PNG.
import { createRequire } from 'node:module';
import http from 'node:http'; import { readFileSync, existsSync } from 'node:fs'; import { extname, join } from 'node:path';
const { chromium } = createRequire(import.meta.url)('/opt/node-tools/node_modules/playwright');
const TOOL = new URL('../', import.meta.url).pathname, MODELS = new URL('../../../public/models/', import.meta.url).pathname;
const map = (u) => u.startsWith('/tool/') ? join(TOOL, u.slice(6)) : u.startsWith('/models/') ? join(MODELS, u.slice(8)) : null;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.glb': 'model/gltf-binary', '.png': 'image/png', '.webp': 'image/webp' };
const srv = http.createServer((q, s) => { const p = map(decodeURIComponent(q.url.split('?')[0])); if (!p || !existsSync(p)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream' }); s.end(readFileSync(p)); }).listen(0);
const port = srv.address().port;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 700 } });
page.on('console', (m) => console.log('[page]', m.text())); page.on('pageerror', (e) => console.log('[err]', e.message));
const jobs = process.argv.slice(2);
for (let i = 0; i < jobs.length; i += 2) {
  const [out, query] = [jobs[i], jobs[i + 1]];
  const w = +(new URLSearchParams(query).get('w') || 1200), h = +(new URLSearchParams(query).get('h') || 700);
  await page.setViewportSize({ width: w, height: h });
  await page.goto(`http://localhost:${port}/tool/preview/view.html?${query}`);
  await page.waitForFunction(() => window.done === true, null, { timeout: 120000 });
  await page.screenshot({ path: out }); console.log('saved', out);
}
await browser.close(); srv.close();
