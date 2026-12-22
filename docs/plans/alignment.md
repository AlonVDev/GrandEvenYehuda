# Moving buildings, roads and sidewalks to their real places (analyzer, 2026-12-22)

Nothing has been applied. Numbers cover the part of town with aerial pictures so far: 1,391 of 2,755 buildings, and 153 road pieces with a measured middle line, about 15 km of measured spots. Run `data/measurements/align_all.sh` again when the last tiles are in.

## What is wrong
- **Buildings** are typically 2.3 m off. The common part is about 1.0 m west and 1.3 m south; the rest differs per house.
- **Roads** are typically 1.9 m off sideways, and more than 4.7 m on one stretch in ten. The common part is about 0.4 m west and 3.0 m south. This is not the buildings' error, so moving roads by the buildings' shift does not help at all (still 1.9 m).
- **Widths**: on half the roads our asphalt, parking included, is at least 0.8 m too wide. Real sidewalks are mostly 1 to 4.6 m, typically 2.2 m.
- The parcels (cadastre) agree with the aerial to about 0.3 m, so they are the fixed frame. They do not move.

## How things move together
1. **Each road point gets its own move**, solved for the whole network at once, so junctions stay joined. A measured road lands on its asphalt. An unmeasured road follows what the measured roads around it share.
2. **Each building moves by its own measurement**, or by its neighbours' typical move if it could not be measured.
3. **Sidewalks, kerbs and street objects are not shifted. They are rebuilt** from the moved roads, measured widths and parcel lines. The sidewalk fills the space between kerb and parcel line, so it cannot run under a house that stands inside its parcel.

| Buildings that touch... | a road | a sidewalk | leave their parcel by over 5% |
|---|---|---|---|
| now | 20 | 0 | 165 |
| only buildings move | 61 | 129 | 92 |
| only roads move | 37 | 74 | 165 |
| **all move together** | 22 | 45 | 92 |

This is for 1,907 buildings with a proposed move, before sidewalks are rebuilt. The rebuild should clear most of the 45. All 62 buildings involved are listed in `alignment-conflicts.json`.

## What depends on it
| Thing | What to do |
|---|---|
| Junctions, kerbs, driveway drops, gates, lights, bollards, power poles, guardrails | Rebuild with the existing scripts, in `build_all.sh` order |
| Crossings | Observed ones go in at their aerial position; rule-made ones are rebuilt on roads nobody has read |
| Garden walls and plots | Parcel lines stay; re-run `use_parcels.py` so walls stay behind the sidewalk |
| Trees | Start again from the raw canopy, not today's list: `fix_tree_positions.py` pushed trees off roads that were in the wrong place. Then add the trees seen by eye |
| Bus stops | Start from the OSM point, then snap to the moved road |
| Terrain | Height data does not move. Rebuild so houses and roads sit on it; look at slopes and bridges |
| Start point (850,195) | Still on asphalt; the nearest building goes from 7.4 m to 4.9 m away. Check the first camera view |
| Protected ids, specs, roof readings | Tied to OSM ids, so ids must not change. The street-facing edge is worked out again |
| Things read from the aerial (specs in `added/`, observed crossings and trees) | Already in place. Never shift them by the building move; add only (+0.25, +0.24) m to match the parcels. Do not use the old `game_x`, `game_y` |
| Old shared shift (-0.75, -1.25) in `roof_from_aerial.py` and `govmap_targets.py` | Change to (-0.25, -0.24), or roofs are read beside the house |
| Distant skyline, mini-map, road graph, chunk borders | Rebuild. A house or tree that crosses a tile border changes tile |

## Order
1. Finish the capture, run `align_all.sh`, look at the listed conflicts and "check" buildings.
2. Tag the present data in git, so going back is one step.
3. Add one new step right after the tiles are built and the missing outlines inserted. It reads `alignment-moves.json`, moves road points and outlines **once**, and stores the original position so a second run cannot move them twice. From then on `alignment-moves.json` is frozen: its moves are relative to today's geometry.
4. Put measured widths in `road_widths.py`; rules stay where nothing was measured.
5. Run the rest of the pipeline, then the checks. Ship everything in one push, never half.

## How sure the measurements are
Checked blind: I read random spots on a ruler without seeing the program's answer.
- **Road edges** (48 sections, 44 readable): "high" edges are typically 0.1 m off, 2 of 23 worse than 0.7 m. "Medium": 0.2 m, 4 of 28 worse. "Low": 13 of 27 worse, so they are not used. About half the edges seen away from junctions are high or medium.
- **Road middle** (15 sections with both edges usable): typically 0.1 m off, 4 worse than 0.7 m, the worst 1.6 m. Our present line on those sections: 2.5 m.
- **Sidewalk width** (14 sides): typically 0.3 m too wide, because it runs to the parcel line.
- **Buildings** (36): "sure" ones are typically 0.5 m off, and none of the 19 clear cases more than 1.2 m. "Likely": 1.0 m, worst 2.4 m. 838 buildings are sure (712 on the pictures that gave 452 before).
- **Lean** is not real enough to correct: no trend with height over 802 buildings, and hardly any wall faces show, even on the 15 m Carasso center.

## Low-confidence items
- **Unmeasured roads** next to measured ones follow the area. Tested by hiding known roads: typically 0.9 m off, one in ten over 3.3 m. Better than now, not exact; mark them as guesses.
- **"Unsure" buildings (189)** take their neighbours' move.
- **"Check" buildings (109)** differ from their neighbours by over 4 m. All 3 validation outlines with no matching building are here, but the rule was written after seeing them. Look at each: demolished, new, or really far off. Until then, neighbours' move.
- **No picture yet (848 buildings, and roads far from any measurement)**: do not move until the tiles arrive.
- **Parking bays** are only a hint, right about 2 times in 3. Keep today's rule unless seen by eye.

## Risks
- A road moves but its neighbour does not, giving a kink. Check: no bend sharper than before, no road point moving over 1.5 m differently from the next one within 15 m (the proposal has none).
- Wrong shapes stay wrong. Moving does not fix outlines that are too small or too simple.
- One-sided parking pulls the middle of the asphalt away from the middle of the lanes. Place lanes from the edges, not from the middle.

## Checks before the push
1. No building touches asphalt or sidewalk, except a short list seen by eye; fewer than 92 leave their parcel.
2. Same number of buildings, roads and ids as before; protected ids all present; road graph still in one piece.
3. No light, stop, tree or wall on asphalt or inside a house (`check_plots.py`).
4. 30 new random spots over the aerial, before and after; then the normal tests and the walk past the start point.
