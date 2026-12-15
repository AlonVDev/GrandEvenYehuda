// Polite GovMap viewer capture (Survey of Israel permit, see CLAUDE.md "Permits"). Dev tool; raw output stays in data/raw/govmap/ (gitignored).
// Opens the public viewer at an ITM centre with a background (b=42 aerial 2023) and lets the page's own requests through ONE AT A TIME,
// with >= GAP ms between them; responses are cached by URL (a rerun is served from cache, nothing is fetched twice); image tile responses are also saved in tiles/.
// Stops at once on any error status or an answer slower than SLOW ms. Usage: node govmap_view.mjs <itmX> <itmY> [z=10] [b=42] [label=pilot]
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [X, Y, Z = '10', B = '42', LABEL = 'pilot'] = process.argv.slice(2);
const ROOT = new URL('../raw/govmap/', import.meta.url).pathname;
const GAP = 1500, SLOW = 10000, MAXREQ = 400, QUIET = 12000, CAP_MS = 12 * 60 * 1000;
mkdirSync(ROOT + 'cache', { recursive: true }); mkdirSync(ROOT + 'tiles', { recursive: true });
const idxPath = ROOT + 'cache/index.json';
const cacheIdx = existsSync(idxPath) ? JSON.parse(readFileSync(idxPath, 'utf8')) : {};
const sha = (s) => createHash('sha1').update(s).digest('hex').slice(0, 16);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = []; let nNet = 0, nCache = 0, stop = null, last = Date.now(), lastEnd = 0; const t0 = Date.now();
const expected401 = []; const skipped = []; const hosts = {}; const tileRecs = [];
const browser = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: +(process.env.VW || 1000), height: +(process.env.VH || 800) }, deviceScaleFactor: 1, userAgent: 'GrandEvenYehudaMapBuilder/0.1 (private game; permitted by Survey of Israel) Chrome' });
const page = await ctx.newPage();
let chain = Promise.resolve(); let inflight = null;
const done = new Map(); // request -> resolve
page.on('requestfinished', async (req) => { const r = done.get(req); if (r) { lastEnd = Date.now(); r(); } });
page.on('requestfailed', (req) => { const r = done.get(req); if (r) { lastEnd = Date.now(); r(); } if (!stop && new URL(req.url()).host.endsWith('govmap.gov.il') && !req.failure()?.errorText?.includes('ABORTED')) stop = 'request failed: ' + req.url().slice(0, 120) + ' ' + req.failure()?.errorText; });
page.on('response', async (res) => {
  try {
    const req = res.request(), url = req.url(), st = res.status(), ct = res.headers()['content-type'] || '';
    if (st === 401 && /\/api\/(users-management|personal-workspace)\//.test(url)) expected401.push(url.slice(0, 100)); // anonymous viewer: not logged in, not an overload sign
    else if (st >= 400 && !stop) stop = `HTTP ${st} ${url.slice(0, 140)}`;
    if (cacheIdx[url] || !req._gm) return; // only responses of requests we let through
    const body = await res.body().catch(() => null); if (!body) return;
    const f = sha(url) + '.bin'; writeFileSync(ROOT + 'cache/' + f, body);
    cacheIdx[url] = { file: f, status: st, ct, bytes: body.length };
    if (ct.startsWith('image/') && body.length > 500) { const n = `${sha(url)}.${ct.includes('png') ? 'png' : 'jpg'}`; writeFileSync(ROOT + 'tiles/' + n, body); tileRecs.push({ url, file: n, ct, bytes: body.length }); }
  } catch (e) { /* ignore */ }
});
await page.route('**/*', (route) => {
  const req = route.request(), url = req.url();
  if (url.startsWith('data:') || url.startsWith('blob:')) return route.continue();
  if (!new URL(url).host.endsWith('govmap.gov.il')) { skipped.push(new URL(url).host); return route.abort(); } // analytics, fonts: not needed, not GovMap
  const c = cacheIdx[url];
  if (c && existsSync(ROOT + 'cache/' + c.file)) { nCache++; return route.fulfill({ status: c.status, headers: { 'content-type': c.ct, 'access-control-allow-origin': '*' }, body: readFileSync(ROOT + 'cache/' + c.file) }); }
  chain = chain.then(async () => {
    if (stop) return route.abort();
    if (nNet >= MAXREQ) { stop = 'request cap reached'; return route.abort(); }
    const wait = GAP - (Date.now() - lastEnd); if (wait > 0) await sleep(wait);
    nNet++; req._gm = true; const h = new URL(url).host; hosts[h] = (hosts[h] || 0) + 1; last = Date.now();
    const p = new Promise((r) => done.set(req, r)); const t = Date.now();
    log.push({ n: nNet, t: Math.round((t - t0) / 1000), url: url.slice(0, 200), type: req.resourceType() });
    await route.continue();
    const timer = sleep(SLOW).then(() => 'slow'); const r = await Promise.race([p, timer]);
    if (r === 'slow' && !stop) stop = `slow answer (>${SLOW / 1000} s): ${url.slice(0, 140)}`;
    lastEnd = Date.now();
  });
  return chain;
});
const url = `https://www.govmap.gov.il/?c=${X},${Y}&z=${Z}&b=${B}`;
console.error('open', url);
page.goto(url, { waitUntil: 'commit', timeout: 60000 }).catch((e) => { stop ||= 'goto: ' + e.message; });
while (!stop && Date.now() - t0 < CAP_MS) { await sleep(1000); if (Date.now() - last > (nNet > 0 ? QUIET : 25000) && Date.now() - lastEnd > (nNet > 0 ? QUIET : 25000)) break; }
const WHEEL = +(process.env.WHEEL || 0); // zoom-in notches after the first load, one at a time, each waiting for the queue to go quiet
for (let i = 0; i < WHEEL && !stop; i++) {
  await page.mouse.move(+(process.env.VW || 1000) / 2, +(process.env.VH || 800) / 2); await page.mouse.wheel(0, -100);
  const w0 = nNet; await sleep(4000); while (!stop && (Date.now() - lastEnd < 6000 || Date.now() - last < 6000) && Date.now() - t0 < CAP_MS) await sleep(1000);
  console.error('wheel', i + 1, 'requests so far', nNet);
}
// PANS="dx,dy;dx,dy": move the view centre by (dx, dy) screen pixels (drag the map the other way), one pan at a time, waiting for the queue to go quiet after each.
for (const pan of (process.env.PANS || '').split(';').filter(Boolean)) {
  if (stop) break; const [dx, dy] = pan.split(',').map(Number); const cx = (+(process.env.VW || 1000)) / 2, cy = (+(process.env.VH || 800)) / 2;
  await page.mouse.move(cx + dx / 2, cy + dy / 2); await page.mouse.down(); await page.mouse.move(cx - dx / 2, cy - dy / 2, { steps: 12 }); await sleep(700); await page.mouse.up(); // pause before release: no inertia glide
  await sleep(3000); while (!stop && (Date.now() - lastEnd < 5000 || Date.now() - last < 5000) && Date.now() - t0 < CAP_MS) await sleep(1000);
  console.error('pan', pan, 'requests so far', nNet);
}
if (process.env.RW && !stop) { // resize the window once zoomed: the viewer then loads only the extra tiles at the current zoom
  await page.setViewportSize({ width: +process.env.RW, height: +process.env.RH }); await sleep(4000);
  while (!stop && (Date.now() - lastEnd < 6000 || Date.now() - last < 6000) && Date.now() - t0 < CAP_MS) await sleep(1000);
}
await sleep(3000);
await page.screenshot({ path: ROOT + `view_${LABEL}.png` }).catch(() => {});
writeFileSync(idxPath, JSON.stringify(cacheIdx));
writeFileSync(ROOT + `run_${LABEL}.json`, JSON.stringify({ url, started: new Date(t0).toISOString(), seconds: Math.round((Date.now() - t0) / 1000), networkRequests: nNet, fromCache: nCache, stop, hosts, skippedThirdParty: skipped, expected401, tiles: tileRecs.length, log }, null, 1));
console.error(JSON.stringify({ networkRequests: nNet, fromCache: nCache, seconds: Math.round((Date.now() - t0) / 1000), stop, hosts, tiles: tileRecs.length }));
await browser.close();
