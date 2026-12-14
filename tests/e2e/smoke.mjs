// Smoke tests for Grand Even Yehuda. Plain Node + the pre-installed `playwright` package (no test runner).
// Usage: node tests/e2e/smoke.mjs <baseUrl> <label> [shotsDir]
//   e.g. node tests/e2e/smoke.mjs http://localhost:4173/GrandEvenYehuda/ after docs/qa/shots
// Writes <shotsDir>/<label>-*.jpg and prints a JSON report to stdout (also saved next to the shots as <label>.json).
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'); // CommonJS require honours NODE_PATH (global install)
import { mkdirSync, writeFileSync } from 'node:fs';

const [baseUrl = 'http://localhost:4173/GrandEvenYehuda/', label = 'run', shots = 'docs/qa/shots'] = process.argv.slice(2);
mkdirSync(shots, { recursive: true });
const GL_ARGS = process.env.GL_ARGS ? process.env.GL_ARGS.split(' ') : [];
const results = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rec = (name, pass, detail = {}) => { results.push({ name, pass, ...detail }); console.error(`${pass ? 'PASS' : 'FAIL'}  ${name}  ${JSON.stringify(detail).slice(0, 300)}`); };

// Points in local metres (x east, y north).
const POINTS = {
  start: [850, 195], 'edge-west': [-600, -300], 'ring-west': [-760, -300], dropped: [-1500, -1000],
  hadassim: [450, 2000], 'drorim-mall': [1300, -810], 'ne-business': [1300, 1800],
};

const browser = await chromium.launch({ args: GL_ARGS });

/** Open a page with error collection. */
async function open(path, ctxOpts = {}, lang = 'en') {
  const ctx = await browser.newContext({ viewport: { width: 800, height: 450 }, deviceScaleFactor: 1, ...ctxOpts });
  await ctx.addInitScript((l) => { try { localStorage.setItem('lang', l); } catch {} }, lang);
  const page = await ctx.newPage();
  const errs = { console: [], page: [], http: [], failed: [] };
  page.on('console', (m) => { if (m.type() === 'error') errs.console.push(m.text()); });
  page.on('pageerror', (e) => errs.page.push(String(e)));
  page.on('response', (r) => { if (r.status() >= 400) errs.http.push(`${r.status()} ${r.url()}`); });
  page.on('requestfailed', (r) => errs.failed.push(`${r.url()} ${r.failure()?.errorText}`));
  await page.goto(baseUrl + path, { waitUntil: 'load' });
  return { ctx, page, errs };
}
const errCount = (e) => e.console.length + e.page.length + e.failed.length;
async function waitReady(page, ms = 30000) {
  try { await page.waitForFunction(() => { const b = document.querySelector('[data-act="play"]'); return b && !b.disabled; }, null, { timeout: ms }); return true; } catch { return false; }
}
const pos = (page) => page.evaluate(() => window.game?.pos ?? null);
const debugText = (page) => page.evaluate(() => document.querySelector('#debug')?.textContent ?? '');
async function play(page, touch = false) {
  if (touch) await page.tap('[data-act="play"]'); else await page.click('[data-act="play"]');
  await page.waitForFunction(() => document.querySelector('#menu').hidden, null, { timeout: 5000 });
}
async function shot(page, name) { await page.screenshot({ path: `${shots}/${label}-${name}.jpg`, type: 'jpeg', quality: 55 }); }
async function hold(page, keys, ms, sample) {
  for (const k of keys) await page.keyboard.down(k);
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { await sleep(250); sample?.(await pos(page)); }
  for (const k of keys) await page.keyboard.up(k);
}

// ---------- 1. load, no console errors, start menu ----------
{
  const { ctx, page, errs } = await open('?debug');
  const webgl = await page.evaluate(() => { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); });
  const ready = await waitReady(page);
  const title = await page.evaluate(() => { const s = document.querySelector('#screen-title'); return { visible: !!s && !s.hidden && s.offsetParent !== null, text: s?.querySelector('h1')?.textContent }; });
  await sleep(1500);
  await shot(page, 'menu-en');
  rec('1a webgl available', webgl);
  rec('1b start menu appears', title.visible && !!title.text, title);
  rec('1c world ready (Play enabled)', ready);
  rec('1d no console/page errors', errCount(errs) === 0, { console: errs.console, page: errs.page, failed: errs.failed, http404: errs.http });
  // start-point stats (menu is orbiting at the start point)
  if (ready) { await play(page); await sleep(4000); const d = await debugText(page); await shot(page, 'start-debug'); rec('1e stats at start (info)', /fps/.test(d), { debug: d.split('\n') }); }

  // ---------- 2. walk a fixed route ----------
  if (ready) {
    const samples = []; let prev = null, maxJump = 0, minZ = Infinity;
    const s = (p) => { if (!p) return; samples.push(p); minZ = Math.min(minZ, p.z); if (prev) maxJump = Math.max(maxJump, Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z)); prev = p; };
    const p0 = await pos(page); s(p0);
    await hold(page, ['KeyW'], 4000, s); await hold(page, ['KeyA'], 3000, s); await hold(page, ['KeyS'], 3000, s);
    await hold(page, ['KeyD'], 3000, s); await hold(page, ['ShiftLeft', 'KeyW'], 4000, s);
    const p1 = await pos(page); await shot(page, 'walk-end');
    rec('2 walk fixed route: stays above ground', minZ > 0 && maxJump < 12 && Math.hypot(p1.x - p0.x, p1.y - p0.y) > 3,
      { start: p0, end: p1, minHeight: +minZ.toFixed(1), maxStep: +maxJump.toFixed(1), samples: samples.length });

    // ---------- 5. big map open/close and pointer ----------
    const lockedBefore = await page.evaluate(() => !!document.pointerLockElement);
    await page.keyboard.press('KeyM'); await sleep(800);
    const open1 = await page.evaluate(() => ({ big: window.game.minimap.big, locked: !!document.pointerLockElement, paused: !document.querySelector('#menu').hidden }));
    await shot(page, 'bigmap');
    await page.keyboard.press('KeyM'); await sleep(800);
    const closed1 = await page.evaluate(() => ({ big: window.game.minimap.big, locked: !!document.pointerLockElement, paused: !document.querySelector('#menu').hidden }));
    await page.keyboard.press('KeyM'); await sleep(500);
    await page.click('#minimap .map-close'); await sleep(600);
    const closed2 = await page.evaluate(() => ({ big: window.game.minimap.big, locked: !!document.pointerLockElement, paused: !document.querySelector('#menu').hidden }));
    const credit = await page.evaluate(() => ({ line: document.querySelector('#credit-line')?.innerText, vis: (() => { const e = document.querySelector('#credit-line'), r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1; })() }));
    rec('5a big map opens with M, pointer released, game not paused', open1.big && !open1.locked && !open1.paused, { lockedBefore, open1 });
    rec('5b big map closes with M (state)', !closed1.big && !closed1.paused, closed1);
    rec('5c big map closes with Close button', !closed2.big && !closed2.paused, closed2);
    // headless Chromium may refuse re-lock without a user gesture: reported, not a failure on its own
    rec('5d pointer lock back after closing (info, verify by hand)', closed1.locked && closed2.locked, { afterM: closed1.locked, afterButton: closed2.locked });
    rec('6 OSM credit visible in game', /OpenStreetMap/.test(credit.line ?? '') && credit.vis, credit);
  }
  await ctx.close();
}

// ---------- 3. debug fly and teleport points ----------
for (const [name, [x, y]] of Object.entries(POINTS)) {
  const { ctx, page, errs } = await open(`?debug&at=${x},${y}`);
  const ready = await waitReady(page, name === 'dropped' ? 15000 : 30000);
  await sleep(1500);
  const info = { at: [x, y], ready };
  if (ready) {
    await play(page); await sleep(2500);
    const p = await pos(page); info.spawn = p;
    await page.keyboard.press('KeyF'); await sleep(300);
    info.fly = await page.evaluate(() => window.game.player.fly);
    const sm = []; await hold(page, ['ShiftLeft', 'KeyW'], 1500, (q) => q && sm.push(q));
    info.afterFly = await pos(page); info.flownM = Math.round(Math.hypot(info.afterFly.x - p.x, info.afterFly.y - p.y));
    await sleep(1500); await shot(page, `fly-${name}`);
    await page.keyboard.press('KeyF'); await sleep(5000); // land: teleports to the nearest road
    info.landed = await pos(page);
    info.stats = (await debugText(page)).split('\n').slice(0, 4);
    const finite = [info.afterFly, info.landed].every((q) => q && [q.x, q.y, q.z].every(Number.isFinite));
    info.pass = finite && info.landed.z > 0 && info.fly === true;
  } else {
    info.stats = (await debugText(page)).split('\n').slice(0, 4);
    info.playDisabled = await page.evaluate(() => document.querySelector('[data-act="play"]').disabled);
    info.pass = null;
  }
  info.errors = { console: errs.console, page: errs.page, failed: errs.failed, http: errs.http.slice(0, 5) };
  if (name === 'dropped') { await shot(page, 'dropped'); info.pass = errCount(errs) === 0 && !info.pass ? (ready ? false : null) : info.pass; }
  const verdict = name === 'dropped' ? (errCount(errs) === 0) : info.pass && errCount(errs) === 0;
  rec(`3 fly/teleport ${name}`, verdict, info);
  await ctx.close();
}

// fly from the start point into the ring and beyond, within one session
{
  const { ctx, page, errs } = await open('?debug');
  if (await waitReady(page)) {
    await play(page); await sleep(2000); await page.keyboard.press('KeyF'); await sleep(300);
    const steps = [[-600, -300], [-760, -300], [-900, -300], [-1500, -1000], [-300, 0]], out = [];
    for (const [x, y] of steps) {
      await page.evaluate(([x, y]) => window.game.player.teleport(x, 120, -y), [x, y]); await sleep(4000);
      const st = (await debugText(page)).split('\n');
      out.push({ at: [x, y], pos: await pos(page), stats: st.slice(0, 2) });
    }
    await shot(page, 'fly-session-end');
    rec('3 fly session: edge -> ring -> dropped -> back, no crash/errors', errCount(errs) === 0 && out.every((o) => o.pos && Number.isFinite(o.pos.z)), { steps: out, console: errs.console.slice(0, 5), page: errs.page });
  } else rec('3 fly session', false, { reason: 'not ready' });
  await ctx.close();
}

// ---------- 4. phones: touch layout in he and en ----------
const PHONES = [{ n: 'portrait', w: 390, h: 844 }, { n: 'landscape', w: 844, h: 390 }, { n: 'small', w: 360, h: 640 }];
const overlapReport = (page) => page.evaluate(() => {
  const sels = ['#minimap', '#btn-menu', '#btn-jump', '#btn-zoom', '#btn-fly', '#help', '#credit-line', '#debug'];
  const els = sels.map((s) => { const e = document.querySelector(s); if (!e || !e.offsetParent && getComputedStyle(e).position !== 'fixed') return null; const r = e.getBoundingClientRect(); if (r.width === 0 || getComputedStyle(e).visibility === 'hidden' || e.hidden) return null; return { s, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; }).filter(Boolean);
  const hit = [], off = [];
  for (let i = 0; i < els.length; i++) {
    const a = els[i];
    if (a.x < -1 || a.y < -1 || a.x + a.w > innerWidth + 1 || a.y + a.h > innerHeight + 1) off.push(a.s);
    for (let j = i + 1; j < els.length; j++) { const b = els[j]; if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) hit.push(`${a.s} x ${b.s}`); }
  }
  return { els, overlaps: hit, offscreen: off, dir: document.documentElement.dir, lang: document.documentElement.lang, scrollW: document.documentElement.scrollWidth, innerW: innerWidth };
});
const layouts = {};
for (const lang of ['he', 'en']) for (const ph of PHONES) for (const dbg of [false, true]) {
  const key = `${lang}-${ph.n}${dbg ? '-debug' : ''}`;
  const { ctx, page, errs } = await open(dbg ? '?debug' : '', { viewport: { width: ph.w, height: ph.h }, isMobile: true, hasTouch: true }, lang);
  const ready = await waitReady(page);
  const menu = await page.evaluate(() => { const b = [...document.querySelectorAll('#screen-title button')].map((x) => { const r = x.getBoundingClientRect(); return { r: [r.x, r.y, r.right, r.bottom].map(Math.round), t: x.textContent }; }); return { b, overflowX: document.documentElement.scrollWidth > innerWidth, dir: document.documentElement.dir, coarse: matchMedia('(pointer: coarse)').matches }; });
  if (!dbg) await shot(page, `phone-${key}-menu`);
  let lay = null;
  if (ready) {
    await play(page, true); await sleep(2500);
    lay = await overlapReport(page);
    if (!dbg) await shot(page, `phone-${key}-play`);
    if (!dbg && ph.n === 'portrait') {
      // big map and credits on the phone
      await page.tap('#minimap'); await sleep(1500); await shot(page, `phone-${key}-bigmap`);
      lay.bigMap = await page.evaluate(() => ({ big: document.querySelector('#minimap').classList.contains('big'), credit: !!document.querySelector('#minimap .map-credit')?.offsetParent, close: !!document.querySelector('#minimap .map-close')?.offsetParent }));
      await page.tap('#minimap .map-close'); await sleep(500);
      await page.tap('#btn-menu'); await sleep(300); await page.tap('#screen-pause [data-act="credits"]'); await sleep(300); await shot(page, `phone-${key}-credits`);
    }
  }
  layouts[key] = lay;
  const ok = ready && menu.coarse && !menu.overflowX && lay && lay.overlaps.length === 0 && lay.offscreen.length === 0 && errCount(errs) === 0 && lay.dir === (lang === 'he' ? 'rtl' : 'ltr');
  rec(`4 phone ${key}`, !!ok, { ready, coarse: menu.coarse, overflowX: menu.overflowX, overlaps: lay?.overlaps, offscreen: lay?.offscreen, dir: lay?.dir, errors: errCount(errs) });
  await ctx.close();
}
// mirroring: touch buttons should sit on opposite sides in he vs en; minimap on the opposite side too
for (const ph of PHONES) {
  const cx = (k, s) => { const e = layouts[k]?.els.find((x) => x.s === s); return e ? e.x + e.w / 2 : null; };
  const w = ph.w, bHe = cx(`he-${ph.n}`, '#btn-jump'), bEn = cx(`en-${ph.n}`, '#btn-jump'), mHe = cx(`he-${ph.n}`, '#minimap'), mEn = cx(`en-${ph.n}`, '#minimap');
  rec(`4 mirroring ${ph.n}`, bHe != null && bHe < w / 2 && bEn > w / 2 && mHe > w / 2 && mEn < w / 2, { jumpX: { he: bHe, en: bEn }, minimapX: { he: mHe, en: mEn }, width: w });
}
writeFileSync(`${shots}/${label}.json`, JSON.stringify({ baseUrl, label, date: new Date().toISOString(), glArgs: GL_ARGS, results, layouts }, null, 1));
await browser.close();
console.log(JSON.stringify(results.map(({ name, pass }) => ({ name, pass }))));
