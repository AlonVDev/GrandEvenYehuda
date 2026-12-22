# Status

Updated 2026-12-13 by the lead, after the first three performance fixes.

## Done
- Team set up: map, coder and researcher agents; agent teams enabled. The game is private (CLAUDE.md updated 2c454c4).
- Map Phases 1-3: whole town in data/chunks/ (296 tiles of 256 m), per-building records in data/buildings/, real tiers (41 landmark, 436 main, 2,222 rest). Hipped roofs guessed for small houses (2,476 buildings).
- Landmark photo facts from Wikimedia (63b4c0b, 2f720a0): guard house, Beit Yechiel hall, Founders' Square drum, Dongi water tower, council, synagogue, bank, Yechiel house, sports hall, pump houses. Faces and plates checked.
- Tree research (352405c): GovMap declined by its terms. The Survey of Israel open canopy layer (data.gov.il) was chosen, and the owner downloaded it to data/raw/canopy/.
- **Coder M1: whole town on foot, desktop** (77edcbd, 4994372). Lead checked that `tsc`, `npm test` (6 pass) and `npm run build` all pass.
  - Run it: `npm install && npm run dev`, then open http://localhost:5173/ (`?debug` for stats, `?at=850,195` for the council area).
  - Streaming 7x7 tiles in a worker; physics colliders only for 3x3. Terrain with painted land use, roads, buildings with roofs, placeholder trees, real-name shop signs, and a protected-ids list for later targeting rules.
  - Far skyline of the whole town in one draw call. Third-person camera (Z cycles close, far and aerial). The OSM and Copernicus credit is always visible.
  - Coder's measurements (desktop preview): 120 fps (display cap), 43-116 draw calls, 137k-257k triangles, 52-71 MB heap. A north-to-south walk across the town showed no stalls or fall-through.

- **Coder M2: phones, gamepad, menus** (a6dea4a). Lead checked that `tsc`, `npm test` (10 pass) and `npm run build` all pass, and that dist/chunks is in the build.
  - Start point moved to the council street. Start, pause, settings (language, graphics Auto/Low/High, invert look, sensitivity) and a credits page.
  - Hebrew (RTL) and English throughout; the touch layout mirrors in Hebrew.
  - Touch stick, drag-look and buttons. Gamepad with menu navigation.
  - GitHub Pages workflow (.github/workflows/pages.yml), base /GrandEvenYehuda/. Not pushed or deployed.
- Real trees: 19,209 from the Survey of Israel canopy layer (544cc11). Map data requests 1, 2, 4 and 5 done: bridge layers, road graph, skyline.json, sidewalk clipping.

- Performance fixes 1-3 (332f7d7, 124a322, 35e36b3; numbers in docs/perf/fixes.md). Lead checked that tsc, tests (11 pass) and build pass. Not pushed yet.
  - Skyline from skyline.json: 1,366 KB down to 142 KB; skyline job about 200 ms down to 42 ms.
  - Rapier WASM as a separate file: JS + WASM 1,797 KB down to 1,366 KB gzipped; Play ready 399 ms down to 262 ms.
  - Outer ring hidden: -17% triangles in the worst phone direction; slowest driving frame 12.9 ms down to 10.4 ms.
  - First-visit download is now about 1.9 MB, down from 3.3 MB.

## In progress
- Nothing. All teammates are idle.

- **First deploy live** at https://alonvdev.github.io/GrandEvenYehuda/ (repo public, Pages source GitHub Actions, push of aac6146, run 49129462814 build and deploy succeeded). Lead loaded it: 49 tiles, 120 fps on desktop, no console errors.
- Map: trees_complete (63 town tiles) and request 3 (signals and crossings) done (d204696, aac6146).

## Blocked
- Nothing.

## Known limits
- Bridges are draped on the terrain; deck data now exists (request 1), and the coder wires it in M3. Trees and sign posts have no colliders (planned for M3).
- Far ground is a single tan colour (skyline.json has no land use); buildings in the 500 m margin are not in the skyline.
- Tested in Chrome only, phones emulated and the gamepad mocked. No real phone, gamepad, Firefox or Safari yet.

## Next
1. Perf fixes pushed and live (deploy of 38bbbfa succeeded).
2. Owner tests the live site on a real phone with ?debug (start and aerial view); then decides trees, ground texture and sharpness on phones.
3. Coder M3 (driving and taking cars): ON HOLD by the owner (out of tokens). The plan step was stopped before it reported. Restart it when the owner says so. It uses the road graph, bridge decks and traffic data.

## Update 2026-12-13 — fine-tuning before M3
- Done (local, not pushed): street-name pole signs at junctions (509a4b5); mini-map + big map with our data, a GovMap background slot, and debug fly/teleport behind ?debug (3bd174b). tsc OK, 12 tests pass, build OK.
- Pending: GovMap API tokens for alonvdev.github.io and grandevenyehuda.test (owner's account, awaiting approval). Owner reports trees look inaccurate; waiting on details.
- Next: push when the owner says go; then GovMap background once the token arrives; M3 still on hold.

## Update 2026-12-14: new play area (local, not pushed)
- Map trimmed to the owner's drawn play area (f758b24, f8655a2, 892591d; old data under local tag pre-trim). 212 tiles (was 296), 2,755 buildings (was 3,341), a 200 m ring with roads, sidewalks, signals, crossings, nature and terrain but no buildings. Chunk download about 1.37 MB (was 1.72 MB).
- Lead checked: tsc, 12 tests and build pass. Not yet loaded in a browser.
- Needed before pushing: a browser check (tester), then the coder's edge work: clamp the player at the play-area edge, ring tiles as decor only, grid with missing tiles, ring trees, cars off ring edges.
- Known gaps: real trees exist only on built-up tiles, so ring fields have few; 3 new ring tiles have terrain only (an OSM fetch would fill them); phase3_coverage.md is stale (playarea_coverage.md is current).
- Team: tester and assets agents added (572ae3a).

## Update 2026-12-14 (evening): new play area live
- Deployed bf5cc59 (deploy run succeeded; live index has 212 tiles and the play area). Lead's browser test on that state: 34/34 smoke checks pass; coder's run also 34/34.
- Live now: owner's play area with a 200 m decor ring, soft edge push-back, fog wall, play-area outline on both maps, player 1.76 m, pitched roofs no longer eat walls, trees at real crown size and off roads, no placeholder trees on 152 canopy tiles, better heights (rules + 11 landmarks + a 94-building GBA nudge), local-style roof/colour defaults, 134 Overture shops (protected).
- In progress: coder (camera distance setting Near/Far, first-person view, far-ground colours, English shop names); researcher (KartaView coverage).
- Next (building plan, docs/plans/buildings.md): spec format confirmed by the coder, building generator using public/models (7 CC0 textures), pilot on the council street, then the surveyor on landmarks.
- Waiting on the owner (no rush): canopy ZIP and Kenney/Quaternius packs via a GitHub release; photo walk later.

## Update 2026-12-14 (late night)
- Building generator built and pushed, OFF by default (live game unchanged); `?gen=1` shows it. Exact footprints, roofs with overhangs, shader windows, near-player sills/balconies/AC/solar heaters, garden walls from plot outlines, 9 CC0 textures (512 + PBR-style on High). About +5 draw calls and 1.6-1.9x triangles at the start area (under budget). Pilot before/after shots in the lead's scratchpad for the 8:00 review.
- Map: shared material enums, street_edge, compact spec merge, plot outlines for all 2,755 buildings (chunk gzip 1.10 -> 1.53 MB).
- Assets: texture sets 256/512, manifest keyed by schema enums.
- Look direction changed to realistic/semi-realistic (CLAUDE.md). Trees and the player are still low-poly: biggest mismatch now.
- Geographer: photo catalogue in progress.
- 8:00 questions: pilot verdict, realistic trees, phone detail level, plus the geographer's.

## Update 2026-12-16 (evening)
- Done and live: realistic world S1-S9, day-night with setting, generated buildings with 9 landmark specs, roofs from the GovMap 2026 aerial in the pilot area, old-centre roof rule corrected; model-site models and shop signs removed (simple code-built trees, code-built props only).
- Analyzer (data/measurements/): player and door/floor ratios are right; buildings are 10-25% too tall (council 6.9 m vs 8.5, bank 6.5 vs 8.0, synagogue 6.0 vs 7.5); roads lack parking bays; sidewalks 2-3.5 m in reality vs 2.0 m generated. GovMap aerial date looks inconsistent with its shadows.
- Optimizer (docs/perf/2026-12-15-realistic-world.md): top problems: 198 MB geometry in JS heap, 11 s to Play, 54-82 ms hitches per tile, 160-240 draw calls, near-tile download 823 KB.
- On hold: modeler plan (owner), full GovMap capture (owner).
- Team idle to save usage; next steps wait for the owner.

## Update 2026-12-22 (morning): paused by the owner
- Last job: the gabled-roof fix (0bf960f), pushed once its smoke test passes. No agents running after that.
- Paused: the scheduled GovMap aerial batches 2 and 3 (2,015 tiles left; 1,512 buildings still have guessed roofs). Turn the scheduled task back on, or run `node data/scripts/govmap_capture.mjs run 1450` once a day for two days. The tiles so far are only in data/raw/govmap/ on this machine; the roof readings are safe in git.
- Next when the owner says go: aerial batches, measure roads against the aerial, one plan for moving buildings, roads and sidewalks together.
- Known: 178 outlines noted as not matching (data/reports/roof_eye_notes.md); the council flag is a placeholder; no real-phone speed measurement yet.

## Update 2026-12-22 (17:40): aerial capture resumed by the owner
- The 17:38 run stopped itself after 25 requests and 0 tiles: GovMap took over 10 s to answer. One retry at 21:10 today (up to about 875 requests), and the next batch on 2026-12-23 at 22:40, both scheduled. 2,015 tiles left. Then the last roofs are read by eye.
- The owner is planning a new project based on Even Yehuda: docs/next-project/ has the guide and a starter CLAUDE.md.
- 22:30 run: stopped after 24 requests, 0 tiles, at the same login step as 17:38. Likely our machine waking up, not GovMap; the script now waits 3 minutes after a wake-up. 1,710 tiles left; Wednesday's runs (02:30, 07:30, 12:30) can bring about 1,360 at most.
