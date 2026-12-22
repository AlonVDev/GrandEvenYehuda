# Observed: what is on the 2026 aerial

Observation only. Nothing here changes tiles, the pipeline or the game. Source: the cached GovMap orthophoto (Survey of Israel, 2026, zoom 20, about 0.126 m/px) in `data/raw/govmap/ortho`. No requests were made. Credit the Survey of Israel if used.

## Frame and shift
- `x`, `y`: local metric frame **as seen on the aerial** (tile georeferencing only, **no shift applied**). Not snapped to our roads.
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
Each tree is `[x, y, crown_diameter_m, type, checked]`. Types: palm, cypress_columnar, broadleaf, olive_grey, bare, unsure.
- **The automatic detection is below the 80% bar.** On 5 fresh random areas, judged by eye: 31 correct, 18 false, 17 missed (precision about 63%, recall about 65%). False hits are mostly hedges, lawns and scrub. Misses are mostly dark crowns in shadow, joined canopies and bare trees.
- `checked = 1`: 72 cells (main streets and landmarks first) corrected by eye: 106 of 581 automatic trees removed, 117 added. Not independently re-validated; small shrubs may remain.
- `checked = 0`: raw automatic pre-pass. Use it for density only, not as single trees. Its type (broadleaf / olive_grey / unsure) is a weak guess; palms and bare trees are found only by eye.
- Crown diameters are estimates (about 1-2 m).

Against the game's `trees_v2` in the checked cells: game 445, observed 592, 217 matched within 4 m (median 2.5 m apart). So about half the game's trees have no observed tree within 4 m, and 374 observed trees have no game tree. Numbers for all covered cells are in the file, but they rest on the raw pre-pass.

## extras.json
Private pools and sports courts seen in road cells only (not a full survey). Solar panels are not repeated here: the tiles already hold `aerial.pv_pct` per building.

## Re-running and resuming
Scripts in `data/scripts/diag/` (need numpy, scipy, Pillow, shapely, pyproj, matplotlib):
- `obs_road_sheets.py <label>`: contact sheets for cells not yet in `readings/cells_done.txt`, so new tiles give only new cells.
- `obs_add.py <label-NN>`: record a sheet's readings. Then `obs_build.py`.
- `obs_trees.py` (2 processes, caches per cell; delete `data/review/observed-trees` to redo all), `obs_tree_sheets.py <label> <n>`, `obs_tree_add.py`, `obs_trees_build.py`.

No faces, plates or names are recorded.
