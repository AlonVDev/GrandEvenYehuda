# Status

Updated 2026-12-13 by the lead, after coder milestone 2.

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

## In progress
- Optimizer (opus): measuring a baseline and writing a plan, with no code changes yet.

- **First deploy live** at https://alonvdev.github.io/GrandEvenYehuda/ (repo public, Pages source GitHub Actions, push of aac6146, run 49129462814 build and deploy succeeded). Lead loaded it: 49 tiles, 120 fps on desktop, no console errors.
- Map: trees_complete (63 town tiles) and request 3 (signals and crossings) done (d204696, aac6146).

## Blocked
- Nothing.

## Known limits
- Bridges are draped on the terrain; deck data now exists (request 1), and the coder wires it in M3. Trees and sign posts have no colliders (planned for M3).
- The JS bundle is 1.8 MB gzipped (mostly Rapier WASM). The skyline still fetches every tile; skyline.json (145 KB gzipped) exists, and the coder or optimizer wires it in.
- Tested in Chrome only, phones emulated and the gamepad mocked. No real phone, gamepad, Firefox or Safari yet.

## Next
1. Owner: test the live site on a real phone and gamepad.
2. Owner approves the optimizer's plan; fixes go one at a time.
3. Coder M3 (driving and taking cars): ask the owner first. It uses the road graph and bridge data.
