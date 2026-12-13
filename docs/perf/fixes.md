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
