# Perf fixes: before and after

Same setup as baseline-2026-12-13.md (production preview, M2 Pro, 1440x900, start ?at=850,195).
"First load" = first iframe load after a new build (HTTP fetch, no V8 code cache); "warm" = median of the 6 loads after it.

## Fix 1 (coder, 332f7d7): skyline from skyline.json
Skyline download 1,366 KB -> 142 KB gzip; skyline job ~200 ms -> ~42 ms (coder's numbers).

## Fix 2: Rapier WASM as a separate file
`@dimforge/rapier3d-compat` (WASM inlined as base64) -> `@dimforge/rapier3d` + `vite-plugin-wasm` (dev only), loaded with a dynamic import.

| | Before (fd4737a) | After |
|---|---|---|
| JS + WASM transfer (gzip) | 1,797 KB (one 4.9 MB JS file) | 1,366 KB: index 143 KB + rapier glue 51 KB + .wasm 1,171 KB |
| Saving | | -431 KB (-24%) |
| Play enabled, first load | 399 ms | 262 ms |
| Play enabled, warm median | 101 ms | 97 ms |
| Desktop heap at start | 39 MB | 35 MB |

The .wasm is served from /GrandEvenYehuda/assets/ as application/wasm (streaming compile). Dev server (`npm run dev`) also checked.
On a 4 Mbit/s connection the saving is ~0.9 s before Play.

## Fix 3: stop drawing the keep-loaded outer ring
Tiles stay loaded out to radius + 1 (so stepping back does not reload them), but that ring was still drawn.
Now it is hidden and the far skyline (tile mask cleared) draws those tiles instead.

Phone emulation (radius 2, 375x812). `ring4()` in bench.js: camera 16 m behind the player, looking north, east, south and west, averaged.
"After wandering" = from the start, drive one tile out to each diagonal corner and back to the start (route in bench.js), so ring tiles are loaded.

| | Before (124a322) | After |
|---|---|---|
| Fresh start: calls / triangles / GPU | 40.8 / 205k / 0.50 ms | 40.8 / 205k / 0.50 ms |
| After wandering: tiles loaded / drawn | 36 / 36 | 36 / 25 |
| After wandering: calls / triangles / GPU | 45.0 / 219k / 0.53 ms | 41.0 / 205k / 0.50 ms |
| After wandering, worst direction (south) | 58 calls / 276k | 44 calls / 228k (-17%) |
| Max frame while driving 70 m/s | 12.9 ms | 10.4 ms |

The cost after moving now equals a fresh start. The gain is smaller than the ~20% estimated in the baseline:
frustum culling already skipped ring tiles behind the camera, and the ring never fills completely (tiles 4 away unload).
Correction to the baseline: its "after driving 280 m" row (281k) moved into a denser area, so most of that rise was not the ring.
Its drive also kept the player at the start height, which put the camera under the ground in the west; bench.js now keeps the player on the ground.
