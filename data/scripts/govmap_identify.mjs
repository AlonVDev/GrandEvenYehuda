// Identify the parcel (parcel_all) and the planning plot (retzefmigrashim) under each point of raw/govmap/api/points_<label>.json with the official API
// (identifyByXYAndLayer returns the entity's attributes and its geometry as WKT in ITM). Every answer is cached; nothing is fetched twice. Usage: node govmap_identify.mjs <label> [layers,comma]
import { readFileSync, writeFileSync } from 'node:fs';
import { open, cached } from './govmap_api.mjs';
const label = process.argv[2]; const layers = (process.argv[3] || 'parcel_all,retzefmigrashim').split(',');
const root = new URL('../raw/govmap/api/', import.meta.url).pathname;
const pts = JSON.parse(readFileSync(root + `points_${label}.json`, 'utf8')); const { browser, page } = await open(); let n = 0, err = 0;
// compact output: every entity once (geometry and fields), and per building the ids of the entities found under its point
const ent = Object.fromEntries(layers.map((l) => [l, {}])); const per = {};
for (const p of pts) {
  const r = await cached(page, 'call:identifyByXYAndLayer', [p.x, p.y, layers]);
  if (r.err) { err++; per[p.id] = { err: r.err }; continue; }
  per[p.id] = {};
  for (const d of (r.ok.data || [])) {
    per[p.id][d.name] = (d.entities || []).map((e) => String(e.objectId));
    for (const e of (d.entities || [])) ent[d.name][e.objectId] ||= { geom: e.geom, fields: Object.fromEntries((e.fields || []).map((f) => [f.fieldDisplay || f.fieldName, f.fieldValue])) };
  }
  if (++n % 100 === 0) console.error(n, 'of', pts.length);
}
writeFileSync(root + `identify_${label}.json`, JSON.stringify({ entities: ent, per_building: per })); console.log('done', n, 'errors', err, Object.fromEntries(layers.map((l) => [l, Object.keys(ent[l]).length])));
await browser.close();
