# Observed: what is on the 2026 aerial

Observation only. Nothing here changes tiles, the pipeline or the game. Source: the cached GovMap orthophoto (Survey of Israel, 2026, zoom 20, about 0.126 m/px) in `data/raw/govmap/ortho`. No requests were made. Credit the Survey of Israel if used.

## Frame and shift
- `x`, `y`: local metric frame **as seen on the aerial** (tile georeferencing only, **no shift applied**). Not snapped to our roads.
- Since the map correction (2026-12-22) use `x + 0.25`, `y + 0.24` for the game frame. `game_x`, `game_y` below belong to the old, uncorrected map: do not use them any more.
- About 30 crossings carry the walking direction in `heading` instead of the road direction; `add_crossings.py` handles both.
- `game_x`, `game_y` (marks and extras): the same point in the current game frame, `x + 0.75`, `y + 1.25`. This undoes the pipeline's shared shift (game + (-0.75 E, -1.25 N) = image, `roof_from_aerial.SHIFT`). It is the one shared shift only; local offsets of about 2 m remain (see `measurements/outline-offsets.json`).
- For a new project, use `x`, `y`.

## street_marks.json (read by eye)
`id, type, x, y, game_x, game_y, heading, length_m, width_m, confidence (sure/likely/guess), cell, bays_counted?`
- Types: crossing_zebra, stop_line, speed_bump, roundabout, traffic_island, bus_bay, parking_bays. Give-way lines and raised crossings without stripes were not recorded.
- `heading`: degrees from east, counter-clockwise, 0-179. For crossings, stop lines and bumps it is the road direction and `length_m` is the strip across the road. For islands, bays and parking rows it is the long axis.
- Roundabout `length_m` = diameter of the central island.
- Speed bumps are inferred from the triangle-and-line marking, so they are mostly `likely`.
- Parking rows are approximate extents, not every marked bay. Treat parking, islands, stop lines and bumps as incomplete. Crossings and roundabouts were the focus.
- A crossing split by a refuge island is two marks.

Coverage: 713 cells of 40 x 40 m (every cell with a car road and imagery when read), 1.14 km2, 34 of 129 km of car road. `coverage.cells` lists them (`cX_Y`: x from 40X to 40X+40).

## crossings_compare.json (against the game's `crossings`)
Of the 263 game crossings, 116 lie in read cells:
- 29 are on the aerial within 8 m
- 28 are there but 8-18 m away
- 59 are not on the aerial (all from the `rule` source)

The aerial has 200 crossing sites, of which 143 are missing from the game. Both lists are in the file. A spot check of 12 "not on the aerial" cases showed no zebra at the spot (one had a zebra about 20 m away). Tree cover can hide a real one.

## trees.json
Each tree is `[x, y, crown_diameter_m, type, src]`. Types: palm, cypress_columnar, broadleaf, olive_grey, bare, unsure.
- **`src = "eye"`**: the cell was read by eye (712 cells, every read road cell but a few without full imagery). Use these as exact positions.
- **`src = "auto"`**: raw pre-pass outside those cells. Use for density only, never as single trees.
- The automatic pre-pass alone scored 63% precision and 65% recall on 5 areas.
- Re-validation of the eye records (6 random cells redrawn without marks and read fresh, `validation.json`): 41 of 51 recorded trees found again (80%), but only 41 of 72 freshly seen trees were on record (57%). So eye positions are mostly real, and many trees are **missing**, mainly small, shaded or merged crowns. Do not delete a game tree just because no eye tree is near it. The later sheets (16 cells each, small images) got lighter corrections than the first ones.
- The fresh reading was by the same reader, so it is not a second opinion.
- Types and crown sizes are rough and were not re-validated. Most trees are broadleaf by default.
- `compare_with_trees_v2` in the file holds the current numbers against the game's trees.

## streets_crossings.json
Per road (OSM way): `read_share`, `zebra_marks`, `status`. `read_none_here` = whole way read, no zebra: safe for removing rule-made crossings (tree shade can still hide one). `partly_read_none_seen` and `not_read` are not safe.
Zebra re-check (`validation.json`): 30 of 30 recorded zebras seen again, 0 seen on 10 road spots with none.

## The 241 road cells read on 2026-12-23
The road cells the surveyor listed as never read (`faults.json` f2) are now read, many with partial imagery (30% or more).
- Crossings from this batch and the surveyor's carry `ends`: the two kerb ends of the walking line (aerial frame). One record per carriageway half. Older records have no `ends`, and some hold the walking direction in `heading`.
- The surveyor's 28 roundabout crossings are merged (`by: "surveyor"` where no reading with end points was within 3 m). Older records re-read with end points were dropped. Mark ids are stable across rebuilds.
- Speed bumps in this batch are the middle between the two lines. Older bump records sit on one line (see `faults.json` f7).
- Scripts: `obs_new_sheets.py`, `obs_new_add.py`, `obs_new_validate.py` (cell list in `obs_new_sheets_cells.py`).
- Second reading, same reader: 14 of 14 new zebras seen again, 0 seen on 6 spots without one. Trees in 6 random cells: 37 of 49 recorded found again, 55 read the second time. Those 6 cells held no zebras or bumps.

## extras.json
Private pools and sports courts seen in road cells only (not a full survey). Solar panels are not repeated here: the tiles already hold `aerial.pv_pct` per building.

## Re-running and resuming
Scripts in `data/scripts/diag/` (need numpy, scipy, Pillow, shapely, pyproj, matplotlib):
- `obs_road_sheets.py <label>`: contact sheets for cells not yet in `readings/cells_done.txt`, so new tiles give only new cells.
- `obs_add.py <label-NN>`: record a sheet's readings. Then `obs_build.py`.
- `obs_trees.py` (2 processes, caches per cell; delete `data/review/observed-trees` to redo all), `obs_tree_sheets.py <label> <n>`, `obs_tree_add.py`, `obs_trees_build.py`, `obs_streets.py`, `obs_validate.py`.

No faces, plates or names are recorded.

## Batch 2 (tiles fetched 2026-12-23)
337 road cells (`readings/batch2_cells.json`, `scripts/diag/obs_batch2.py`): 317 never read, 20 re-read in their newly covered part only. Marks are flagged `z` in `marks.txt`; all positions by eye from one reader, not second-checked. Tree crowns under closed canopy are estimates.
`roundabout_islands.json` (`scripts/diag/obs_islands.py`): 9 more roundabout islands read; 11 still have no imagery. These are not yet in `config/seen_fixes.json` `tree_areas`.

Second look (`scripts/diag/obs_batch2_check.py`, `validation.json` "batch2"): same reader, not independent. 30 random cells, 21 of 21 recorded zebras seen again, end error median 0.4 m, 90th percentile 1.5 m. Bumps in car-park aisles were under-read.
