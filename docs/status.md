# Status

Updated 2026-12-13 by the lead, after coder milestone 1.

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

## In progress
- Map: turning the canopy shapefile into trees (`trees_v2`, `trees_complete`).

## Blocked
- Nothing.

## Known limits after M1
- Bridges are draped on the terrain (needs data request #1). Trees and sign posts have no colliders (planned for M3).
- The JS bundle is 1.8 MB gzipped (mostly Rapier WASM). The skyline fetches every tile once (1.1 MB gzipped); request #5 asks for skyline.json.
- Tested only in Chrome on desktop. Not tested on Firefox, Safari or phones. The help bar is English only.
- The start point (origin) is about 800 m west of the council and shops.

## Next
1. Owner decides the start point and the hosting for a private game. Then the coder starts M2: touch, gamepad, Hebrew/English menus, first deploy.
2. Map: after the trees, data requests 1-6 in docs/requests.md (bridges and the road graph first, which M3 needs).
3. Optimizer starts after M2 (bundle size, phone fps).
