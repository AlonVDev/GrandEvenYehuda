# Perf: realistic world (2026-12-15/16)

Measured before changing anything. Desktop (High) and emulated phone (Low, 390x844, touch) on commit 491a3d4.

## Setup
- Production build (`npm run build`, `vite preview` on port 4311, gzip on), headless Chromium (Playwright) with SwiftShader, 4 cores, 1280x720, High.
- Two builds with the same JS (index-C5fCSEFd.js):
  - **A**: working tree on 2026-12-16 ~15:15, still with the Sketchfab/model-site tree and prop models.
  - **B**: commit 491a3d4 (model-site models removed, decisions 2026-12-16), clean worktree.
- Phone: Playwright mobile emulation, Low (radius 2, pixel ratio 1, no shadows), no CPU throttling.
- Software GL: fps and GPU time are not meaningful (1-3 fps, `gl.finish` does not block). Numbers used: draw calls, triangles, CPU in the rAF callback, worker job times, heap, geometry/texture bytes.
- Per-category calls/triangles: hide one group, render, take the difference (shadow pass included).
- Worker jobs timed with the render loop stopped (headless rendering eats all 4 cores and inflates wall times).
- Scripts: scratchpad `opt/measure.mjs`, `opt/wbench.mjs` (not committed).

## Download (gzip)
| | A (with models) | B (491a3d4) |
|---|---|---|
| JS (index + rapier glue) | 232 KB | 232 KB |
| Rapier .wasm | 1,150 KB | 1,150 KB |
| Tree models | 8,604 KB (7 near GLBs 0.75-1.25 MB each) | 19 KB |
| Prop models | 1,173 KB | 24 KB |
| Ground textures (512 px) | 1,060 KB | 1,060 KB |
| Building textures | 424 KB | 424 KB |
| Main thread total | 12.7 MB | 2.9 MB (phone, Low textures: 1.8 MB) |
| Near tiles, 7x7 (desktop) / 5x5 (phone), fetched by the worker | 823 / 504 KB | same |
| skyline.json / index.json | 132 / 10 KB | same |

Near tiles were 414 KB in the 12-13 baseline: now 823 KB. Biggest keys (7x7, gzip): plots 199, buildings 132, terrain 101, kerbs 66, trees_v2 65, roads 57, **trees 55** (legacy field, only a fallback when trees_v2 is missing), junctions 47, sidewalks 46.

## Load (B, headless)
- Play enabled at **11.1 s** (DOMContentLoaded 0.15 s). Cause: the spawn `nearestRoad` request goes to the same worker queue as the tile jobs and waits behind them (first tile ~2 s, nearestRoad answered ~11 s).
- Skyline: job itself 70-85 ms (worker, loop stopped; 198k vertices). Live `farMs` 2.3 s (B) to 6.0 s (A): it is wall time while near tiles, detail jobs and rendering share the CPU, and it is only requested after all near tiles are in. Not a skyline-code problem.

Phone (Low, emulated): Play at **5.5 s**, skyline shown at 10.0 s (`farMs` 0.7 s).

## Worker and main thread (B, 49 tiles around the start, loop stopped)
| Job | median | p90 | max |
|---|---|---|---|
| tile (fetch + mesh) | 27 ms | 42 | 54 |
| of which building generator | 4 ms | 9 | 10 |
| detail pass (generator L0) | 50 ms | 99 | 115 |
| grass points | 6 ms | 10 | 25 |
| **main thread** `world.add` per tile | 1.2 ms | | 27 |
| **main thread** `addDetail` per tile | **54 ms** | | 82 |

Phone run (live loop): `world.add` median 1.3 ms, max 14 ms; `addDetail` median 41 ms, max 70 ms.

`addDetail` runs on the main thread (geometry + Rapier trimesh collider for the small detail parts): a 50-80 ms hitch each time a tile enters radius 1.

## Frame (desktop High, 6 pilot poses)
| Pose | A calls / tris | B calls / tris | B rAF CPU median |
|---|---|---|---|
| 1 start far | 234 / 1,479k | 202 / 738k | 5 ms |
| 2 start near | 233 / 1,470k | 201 / 736k | 18 ms |
| 3 council first person | 211 / 1,482k | 177 / 672k | 18 ms |
| 4 street east | 225 / 1,492k | 193 / 708k | 11 ms |
| 5 street west | 239 / 1,316k | 211 / 778k | 13 ms |
| 6 aerial | 195 / 1,184k | 162 / 709k | 36 ms (software GL noise) |

Breakdown at pose 1 (calls / triangles, shadow pass included):
| Category | A | B |
|---|---|---|
| Buildings (mass + detail, 51 meshes) | 66 / 439k | 66 / 447k |
| Trees (TreeSystem) | 23 / 710k | **0 / 0** (see note) |
| Surfaces (sidewalks, kerbs, pitches) | 19 / 152k | 19 / 152k |
| Signs (37 meshes, one texture + material per tile) | 53 / 6k | 53 / 6k |
| Player figure | 20 / 1k | 20 / 1k |
| Roads / ground / far skyline / grass / props | 19 / 13k, 19 / 39k, 1 / 66k, 1 / 14k, 12 / 41k | same, props 3 / 1k |
| Shadow pass (of the total) | 101 / 458k | 90 / 109k |

Phone (Low, B): 43-52 calls, 370-405k triangles at all 6 poses (rAF CPU median 1.3-1.9 ms). At pose 1: buildings 10 calls / **249k triangles** (two thirds of the frame), far skyline 1 / 66k, surfaces 5 / 38k, ground 5 / 10k, player 10 calls, signs 5 calls, no shadows. Triangles, not calls, are the phone's problem: buildings at radius 2 have no distance LOD.

Note: at 491a3d4 the start shows no trees at all (TreeSystem draws nothing and the old tile trees are off). The coder's uncommitted treesys.ts adds code-built trees; tree cost must be measured again once they land.

## Memory (B, after GC)
- JS heap **254 MB** desktop (A: 263 MB), **197 MB on the phone** (25 tiles; 162 MB of geometry arrays, 20 MB textures). The coder's 35 MB was likely measured before all 49 near tiles were loaded.
- Geometry arrays kept in JS: **198 MB** (251 geometries). Tile mesh arrays sent by the worker, per 49 tiles: surfaces **61 MB** (non-indexed, 17 floats per vertex), buildings 23 MB, ground 5.5 MB, roads 5.5 MB; plus detail meshes and the skyline.
- Textures: 31 MB estimated GPU (B); A had 136 MB (tree/prop model textures, 8+ at 1024x1024).

## Top problems and proposed fixes (ranked)
1. **Geometry memory: 198 MB of vertex arrays in the JS heap (254 MB heap).** Surfaces alone 61 MB. Fix: index the surface/road meshes, pack attributes (normals and colours as normalized Int8/Uint8, layer/sport/pitch as small ints), and free the CPU copies after upload (`onUpload`) except what colliders need. Expected: heap -100 to -150 MB; essential for 30 fps phones (197 MB heap there: memory pressure, GC pauses, tab kills).
2. **Time to Play 11 s desktop / 5.5 s phone (headless) because spawn `nearestRoad` waits behind the tile queue.** Fix: put nearestRoad (and the start tile) at the front of the worker queue, or answer it from the first tile on the main thread. Expected: Play at about one tile time (well under 1 s on desktop), several seconds saved on phones.
3. **Main-thread hitch 54-82 ms per tile from `addDetail`** (detail geometry + trimesh collider). Fix: no physics for small detail parts (sills, AC units, shutters), or simple boxes built in the worker; spread uploads over frames. Expected: hitches under 10 ms while walking.
4. **Draw calls 160-240 on desktop; signs 53 calls for 6k triangles, player 20 calls, shadow pass 90-101 calls.** Fix: one shared atlas/material for street-name signs (shop signs are removed anyway), merge the player figure into 1-3 meshes, cast shadows only from radius-1 tiles. Expected: -70 to -100 calls (to about 100-130).
5. **Phone triangles: buildings are 249k of 370k triangles on Low** (no distance LOD within radius 2). Fix: a coarse building LOD (mass only, no window/facade relief) for tiles beyond radius 1 on Low. Expected: phone frame about -150k triangles (~40%).
6. **Near-tile download doubled to 823 KB gzip.** Fix: stop shipping the legacy `trees` field when `trees_v2` exists (-55 KB), quantize plot rings (integer decimetres, delta-coded; plots 199 KB -> ~80 KB), same for kerbs/sidewalks. Expected: -150 to -200 KB (~25%).

Also: (a) the removed tree models cost 8.6 MB download, 710k triangles and ~100 MB texture memory; set a budget for the modeler's trees (near model under ~5k triangles and ~150 KB, impostors far). (b) Skyline "5.5 s" is CPU contention, not the 70-85 ms job; requesting it after the first 3x3 tiles instead of all 49 would show it sooner. (c) Real-phone numbers (`?debug`) still wanted from the owner; emulation has no real GPU.
