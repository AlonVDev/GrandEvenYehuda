// The capture loop used by govmap_capture.mjs `run`: moves the map (official API) over the tiles of raw/govmap/targets.json that are not on disk yet, band A/D first.
// Every tile the map asks for goes through the queue in govmap_capture.mjs; this file only decides where to look and keeps the progress files. Resumable.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
export async function run(h) {
  const RAW = new URL('../raw/govmap/', import.meta.url).pathname, REP = new URL('../reports/aerial_capture.md', import.meta.url).pathname;
  const T = JSON.parse(readFileSync(RAW + 'targets.json', 'utf8')); const { z, itm } = T;
  const LAYER = process.env.LAYER || 'orto2026me', BG = +(process.env.BG || 45), LEVEL = +(process.env.LEVEL || 13), NX = h.NX;
  const have = (x, y) => existsSync(h.tilePath(LAYER, z, x, y));
  const want = new Set(T.tiles.map(([x, y]) => `${x},${y}`));
  const left = () => T.tiles.filter(([x, y]) => !have(x, y));
  const centre = (tx, ty) => ({ x: +(itm[0] * tx + itm[1] * ty + itm[2]).toFixed(2), y: +(itm[3] * tx + itm[4] * ty + itm[5]).toFixed(2) });
  const startLeft = left().length; let moves = 0, fails = 0; const skip = new Set();
  const progress = () => {
    const l = left().length; const s = h.stats();
    const done = Object.values(T.buildings).filter((ts) => ts.every(([x, y]) => have(x, y))).length;
    writeFileSync(RAW + 'capture_progress.json', JSON.stringify({ at: new Date().toISOString(), layer: LAYER, needed: T.tiles.length, onDisk: T.tiles.length - l, left: l, buildingsCovered: done, buildings: Object.keys(T.buildings).length, run: s, stop: h.stopped() }, null, 1));
    writeFileSync(REP, `# Aerial capture (GovMap official API, ${LAYER}, zoom ${z})\nTiles needed (only tiles with buildings): ${T.tiles.length}; on disk: ${T.tiles.length - l}; left: ${l}. Buildings with full imagery: ${done} of ${Object.keys(T.buildings).length}.\nLast run (${new Date().toISOString()}): ${s.nNet} GovMap requests (cap 1500), ${s.nHit} from cache, ${s.nTiles} tiles saved, ${s.seconds} s, ${moves} map moves, stop: ${h.stopped() || 'batch finished'}.\nKinds: ${JSON.stringify(s.perKind)}.\n`);
  };
  await h.call('setBackground', BG); await h.quiet();
  while (!h.stopped()) {
    const todo = left().filter(([x, y]) => !skip.has(`${x},${y}`));
    if (!todo.length) break;
    // window of NX x NX tiles that holds the first missing tile and the most other missing target tiles
    const [fx, fy] = todo[0]; let best = null;
    for (let x0 = fx - NX + 1; x0 <= fx; x0++) for (let y0 = fy - NX + 1; y0 <= fy; y0++) {
      let c = 0; for (let x = x0; x < x0 + NX; x++) for (let y = y0; y < y0 + NX; y++) if (want.has(`${x},${y}`) && !have(x, y)) c++;
      if (!best || c > best.c) best = { c, x0, y0 };
    }
    if (h.stats().nNet + NX * NX + 5 > 1500 || h.stats().nNet + NX * NX + 5 > h.cap) break;
    const before = todo.length, tb = h.stats().nTiles;
    await h.call('zoomToXY', { ...centre(best.x0 + NX / 2, best.y0 + NX / 2), level: LEVEL, marker: false }); await h.quiet();
    moves++;
    if (moves === 1 && !h.seenTiles.some((t) => t.startsWith(`${LAYER}/${z}/`))) h.setStop(`first move asked for no ${LAYER} zoom-${z} tiles (wrong level or layer): ${[...new Set(h.seenTiles.map((t) => t.split('/').slice(0, 2).join(' z')))].join(', ')}`);
    if (!have(fx, fy)) { skip.add(`${fx},${fy}`); if (h.stats().nTiles === tb) fails++; else fails = 0; } else fails = 0;
    if (fails >= 3) h.setStop('no tiles arriving after 3 map moves (check zoom level and layer)');
    if (moves % 3 === 0) { progress(); h.save(); }
  }
  progress(); h.save();
  console.log('run done: tiles left', left().length, 'of', T.tiles.length, 'started with', startLeft, 'skipped', skip.size);
}
