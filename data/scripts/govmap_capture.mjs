// Gentle GovMap aerial capture through the official API on our dev page (owner approval 2026-12-21, docs/decisions.md). Dev tool; tiles stay in raw/govmap/ (gitignored).
// EVERY request to *.govmap.gov.il (page scripts, catalog calls, tiles, wasted zoom levels) goes through one queue: one at a time, >= 1.5 s after the previous answer, counted
// against a hard cap per run (default 1500); the run stops at the first error status or an answer over 10 s. Static assets and tiles are cached on disk and never refetched.
// Usage: node govmap_capture.mjs probe            (find the background id and zoom level; capped at 250)
//        node govmap_capture.mjs run [maxRequests] (needs raw/govmap/targets.json from govmap_targets.py)
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { uptime } from 'node:os';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const MODE = process.argv[2] || 'probe';
const RAW = new URL('../raw/govmap/', import.meta.url).pathname;
const CAP = Math.min(1500, +(process.argv[3] || (MODE === 'probe' ? 250 : 1500)));
const GAP = 1500, SLOW = 10000, NX = 5, VIEW = NX * 256 - 8, RUN_MS = +(process.env.RUN_MIN || 70) * 60000;
const PAGE = 'https://alonvdev.github.io/GrandEvenYehuda/dev/govmap.html';
mkdirSync(RAW + 'cache', { recursive: true }); mkdirSync(RAW + 'ortho', { recursive: true });
const idxPath = RAW + 'cache/index.json';
const cacheIdx = existsSync(idxPath) ? JSON.parse(readFileSync(idxPath, 'utf8')) : {};
const sha = (s) => createHash('sha1').update(s).digest('hex').slice(0, 16);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TILE = /basemaps\.govmap\.gov\.il\/tms\/(\w+)\/(\d+)\/(\d+)\/(\d+)\.jpg/;
const tilePath = (l, z, x, y) => `${RAW}ortho/${l}/${z}/${x}/${y}.jpg`;
const STATIC = /\/assets\/|\.(js|css|woff2?|ttf|png|jpg|jpeg|svg|gif)(\?|$)/;
// Both runs that stopped on a "slow answer" (2026-12-22) began within a minute of the cloud machine waking up: let its network settle first.
if (uptime() < 180) { console.log('machine just woke up: waiting before the first request'); await sleep((180 - uptime()) * 1000); }
const t0 = Date.now(); let nNet = 0, nHit = 0, nTiles = 0, stop = null, lastEnd = 0, lastReq = Date.now();
const seenTiles = []; const perKind = {};
const govmap = (u) => /(^|\.)govmap\.gov\.il$/.test(new URL(u).hostname);
const browser = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: VIEW + 40, height: VIEW + 80 }, deviceScaleFactor: 1 });
await ctx.addInitScript((v) => { const add = () => { const s = document.createElement('style'); s.textContent = `#map{width:${v}px!important;height:${v}px!important}`; (document.head || document.documentElement).appendChild(s); }; if (window === window.top) { if (document.documentElement) add(); else document.addEventListener('DOMContentLoaded', add); } }, VIEW);
let chain = Promise.resolve(); const waiting = new Map();
const settle = (req) => { const r = waiting.get(req); if (r) { waiting.delete(req); r(); } };
ctx.on('requestfinished', settle);
ctx.on('requestfailed', (req) => { if (waiting.has(req) && !stop && !/ABORTED/.test(req.failure()?.errorText || '')) stop = `request failed: ${req.url().replace(/(token=)[^&]+/gi, '$1hidden').slice(0, 140)} ${req.failure()?.errorText}`; settle(req); });
ctx.on('response', async (res) => {
  const req = res.request(), url = req.url(); if (!govmap(url) || !req._net) return;
  const shown = url.replace(/(token=)[^&]+/gi, '$1hidden'); // the page address carries our API token: never log it
  const st = res.status(), ct = res.headers()['content-type'] || '';
  appendFileSync(RAW + 'capture_log.jsonl', JSON.stringify({ t: new Date().toISOString(), st, url: shown.slice(0, 200) }) + '\n');
  if (st >= 400 && !(st === 401 && /\/api\/(users-management|personal-workspace)\//.test(url))) stop ||= `HTTP ${st} ${shown.slice(0, 160)}`;
  if (st !== 200) return;
  const m = url.match(TILE);
  if (!m && !STATIC.test(url)) return;          // live API answers are never cached
  const body = await res.body().catch(() => null); if (!body) return;
  if (m) { if (!ct.startsWith('image/')) return; const p = tilePath(m[1], m[2], m[3], m[4]); mkdirSync(p.slice(0, p.lastIndexOf('/')), { recursive: true }); writeFileSync(p, body); nTiles++; }
  else { const f = sha(url) + '.bin'; writeFileSync(RAW + 'cache/' + f, body); cacheIdx[url] = { file: f, status: st, ct, bytes: body.length }; }
});
await ctx.route('**/*', (route) => {
  const req = route.request(), url = req.url();
  if (url.startsWith('data:') || url.startsWith('blob:')) return route.continue();
  if (!govmap(url)) { const h = new URL(url).hostname; return h.endsWith('github.io') || h === 'code.jquery.com' ? route.continue() : route.abort(); }
  const m = url.match(TILE);
  if (m) { seenTiles.push(`${m[1]}/${m[2]}/${m[3]}/${m[4]}`); const p = tilePath(m[1], m[2], m[3], m[4]); if (existsSync(p)) { nHit++; return route.fulfill({ status: 200, headers: { 'content-type': 'image/jpeg', 'access-control-allow-origin': '*' }, body: readFileSync(p) }); } }
  const c = cacheIdx[url];
  if (c && !m && STATIC.test(url) && existsSync(RAW + 'cache/' + c.file)) { nHit++; return route.fulfill({ status: c.status, headers: { 'content-type': c.ct, 'access-control-allow-origin': '*' }, body: readFileSync(RAW + 'cache/' + c.file) }); }
  chain = chain.then(async () => {
    if (stop || nNet >= CAP) return route.abort().catch(() => {});
    const wait = GAP - (Date.now() - lastEnd); if (wait > 0) await sleep(wait);
    nNet++; req._net = true; lastReq = Date.now();
    const k = m ? `tile z${m[2]} ${m[1]}` : /basemaps/.test(url) ? 'other basemap' : STATIC.test(url) ? 'asset' : 'api'; perKind[k] = (perKind[k] || 0) + 1;
    const p = new Promise((r) => waiting.set(req, r));
    await route.continue().catch(() => settle(req));
    const r = await Promise.race([p, sleep(SLOW).then(() => 'slow')]);
    if (r === 'slow') stop ||= `slow answer (over ${SLOW / 1000} s): ${url.replace(/(token=)[^&]+/gi, '$1hidden').slice(0, 160)}`;
    lastEnd = Date.now();
  });
  return chain;
});
const page = await ctx.newPage();
const quiet = async (ms = 6000, max = 240000) => { const s = Date.now(); await sleep(2500); while (!stop && nNet < CAP && Date.now() - s < max && (waiting.size || Date.now() - Math.max(lastEnd, lastReq) < ms)) await sleep(500); };
const call = (name, ...args) => page.evaluate(async ([n, a]) => { try { await Promise.race([window.gm.call(n, ...a), new Promise((r) => setTimeout(r, 8000))]); return 'ok'; } catch (e) { return String(e.message || e); } }, [name, args]);
const save = () => writeFileSync(idxPath, JSON.stringify(cacheIdx));
try {
  await page.goto(PAGE, { waitUntil: 'load', timeout: 600000 });
  await page.waitForFunction(() => window.gm, null, { timeout: 60000 });
  await page.evaluate(() => window.gm.ready());
  await quiet(8000, 600000); save();
  if (MODE === 'probe') {
    const [X, Y] = [189738.5, 686275.7];
    const step = async (label, fn) => { const a = seenTiles.length, b = nNet; const r = await fn(); await quiet(); const zs = {}; for (const t of seenTiles.slice(a)) { const [l, z] = t.split('/'); zs[`${l} z${z}`] = (zs[`${l} z${z}`] || 0) + 1; } console.log(label, r, 'net', nNet - b, JSON.stringify(zs), stop || ''); };
    console.log('loaded: net', nNet, 'cached', nHit, JSON.stringify(perKind));
    for (const s of (process.env.STEPS || 'bg:45;xy:10').split(';')) {
      if (stop) break; const [op, v] = s.split(':');
      if (op === 'bg') await step('setBackground ' + v, () => call('setBackground', +v));
      else if (op === 'xy') await step('zoomToXY level ' + v, () => call('zoomToXY', { x: X, y: Y, level: +v, marker: false }));
      else if (op === 'in') await step('zoomIn', () => call('zoomIn'));
      else if (op === 'wheel') await step('wheel', async () => { await page.mouse.move(VIEW / 2, VIEW / 2); await page.mouse.wheel(0, -100); return 'ok'; });
      else if (op === 'pan') await step('zoomToXY pan ' + v, () => call('zoomToXY', { x: X + +v, y: Y, level: +(process.env.LEVEL || 10), marker: false }));
    }
    await page.screenshot({ path: RAW + 'view_probe.png' });
  }
  if (MODE === 'run') { const { run } = await import('./govmap_capture_run.mjs'); await run({ page, call, quiet, save, seenTiles, tilePath, NX, cap: CAP, stopped: () => stop || (nNet >= CAP ? 'request cap' : Date.now() - t0 > RUN_MS ? 'time limit' : null), setStop: (s) => { stop ||= s; }, stats: () => ({ nNet, nHit, nTiles, perKind, seconds: Math.round((Date.now() - t0) / 1000) }) }); }
} catch (e) { stop ||= 'script error: ' + e.message; }
save();
console.log(JSON.stringify({ requests: nNet, cached: nHit, tiles: nTiles, seconds: Math.round((Date.now() - t0) / 1000), stop, perKind }));
await browser.close();
