// GovMap official API through the hidden dev page (token built in, domain-checked). Dev tool: caches every answer in raw/govmap/api/ and fetches nothing twice.
// Usage as a module: import { open, cached } from './govmap_api.mjs'. CLI: node govmap_api.mjs probe
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = new URL('../raw/govmap/api/', import.meta.url).pathname; mkdirSync(ROOT, { recursive: true });
export const PAGE = process.env.GM_PAGE || 'https://alonvdev.github.io/GrandEvenYehuda/dev/govmap.html';
export async function open() {
  const browser = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined });
  const page = await (await browser.newContext()).newPage(); const logs = [];
  page.on('console', (m) => logs.push(m.text())); page.on('pageerror', (e) => logs.push('pageerror ' + e.message));
  await page.goto(PAGE, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.gm, null, { timeout: 30000 });
  const ok = await page.evaluate(async () => { try { await window.gm.ready(); return true; } catch (e) { return String(e); } });
  return { browser, page, logs, ok };
}
const key = (name, args) => createHash('sha1').update(name + JSON.stringify(args)).digest('hex').slice(0, 20);
/** call a gm.* function (or gm.call(name, ...)) in the page; the answer is cached on disk by name and arguments */
export async function cached(page, name, args = []) {
  const f = ROOT + key(name, args) + '.json';
  if (existsSync(f)) return JSON.parse(readFileSync(f, 'utf8')).answer;
  // the string "@TOKEN" in args is replaced inside the page by our API token (read from the page's own bundle; never returned, logged or cached)
  const answer = await page.evaluate(async ([n, a]) => {
    try {
      if (!window.__tok) { const src = [...document.scripts].map((x) => x.src).find((x) => x.includes('govmap') && x.includes('assets')); window.__tok = (await (await fetch(src)).text()).match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/)[0]; }
      const args = JSON.parse(JSON.stringify(a), (k, v) => v === '@TOKEN' ? window.__tok : v);
      return { ok: await Promise.race([window.gm.call(n.replace(/^call:/, ''), ...args), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout 25 s')), 25000))]) };
    } catch (e) { return { err: String(e && e.message || e).replace(window.__tok || '#', '***') }; }
  }, [name, args]);
  if (answer.err) return answer;
  writeFileSync(f, JSON.stringify({ name, args, answer })); return answer;
}
if (process.argv[2] === 'probe') {
  const { browser, page, logs, ok } = await open(); console.log('ready:', ok, logs.slice(0, 5));
  console.log(await page.evaluate(() => Object.keys(window.govmap || {}).sort().join(' ')));
  await browser.close();
}
