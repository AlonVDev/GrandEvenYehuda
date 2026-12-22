# Data requests from the coder

The coder never edits data/. Each request has a priority and the milestone that needs it.

## Open
9. **Tile fields for the new props** (2026-12-21). The game already reads these; each is optional, positions in local metres, angles in degrees counter-clockwise from east (like `bus_stops[].facing`), `src: "rule"` where guessed.
   - `play_equipment[] {type: "slide"|"swing", x, y, facing}`: facing = where the slide runs down to / the swing swings. Footprint: slide 1.6 x 4.6 m, swing 3.5 x 1.6 m.
   - `guardrails[] {pts}`: tiled in 4 m sections, the rail face is on the RIGHT walking along `pts` (put the road on that side).
   - `wire_fences[] {pts}`: tiled in 3 m sections. Lines or straight runs shorter than half a section are skipped.
   - `poles[] {id, x, y, yaw, kind: "plain"|"mv", line, seq}`: yaw = where the lamp side faces, so square to the line and towards the road; keep it on the same side along a line, or the cables cross. Consecutive `seq` on one `line` are joined, also across tile borders, up to 120 m. Each pole goes in one tile only.
10. **Roof extras seen on the aerial** (2026-12-22). `buildings[].roof_extras`: any of `"panels"`, `"solar_heater"`, `"pergola"`, `"roof_room"`. Written by `data/scripts/add_roof_extras.py` from `config/roof_eye.json`; run it after every tile rebuild. A tag adds the thing; a missing tag proves nothing (many readings skipped them), so flat homes keep their rule-made water heater. Only the kind is known: the game lays panels in rows on flat roofs and on the south-most slope of tiled ones.
11. **Street details seen on the aerial** (2026-12-22). `marks[] {k: "bump"|"stop"|"island"|"bays", x, y, a, l, w, n?, o?, c?}`: middle, `a` degrees counter-clockwise from east, `l` metres along `a`, `w` across it; `n` bays in the row, `o` 1/-1 for a bump on a one-way road, `c` 1/2/3 where a tile border cuts the start, the end or both. Written by `data/scripts/add_street_marks.py` from `observed/street_marks.json`; run it after roads, sidewalks and buildings are final. For whoever owns `data/observed`: 16 of the 23 "stop lines" there are really the two lines of a speed bump, m13, m23 and m24 are not bumps, and m192, m199 and m204 are not stop lines. The step corrects this itself (`FIXES`).
12. **Street markings at tile borders, and a few mirrored islands** (2026-12-22).
   - `crossings[]` and `marks[]` within 5 m of a tile border are only in their own tile, so the lines of the street in the next tile don't stop at them (10 places, e.g. zebras at 1023,164 and 589,-1). Wanted: the same records also in the neighbour, with `ghost: true`; the game would use them for lines only.
   - Traffic islands whose angle `a` looks mirrored (read with y pointing down): 786.5,194.4 (129 > 51), 791.4,204.6 (124 > 56), 859.5,1078.4 (157 > 23), 1041.2,185 (107 > 73); perhaps 911.9,169.4 (167 > 13).
   - No change needed: generated sidewalks and kerbs on the inner side of roundabouts (`gw<id>l`), kerbs through parking rows and islands, and sidewalk ends on the asphalt are left out by the game.

## Done
8. **English names for Overture shop signs** (done 2026-12-14, `add_overture_english.py`): 92 Hebrew-only POIs checked against Overture rules/common/brand names and nearby OSM name:en; only 3 had a real English name (`name_en` + `name_en_src`), 89 stay Hebrew (no invented translations).
1. **Bridges and tunnels: layer or deck height** (M3). Roads now carry `layer` and `deck {dz_m, z_cm[], src:"guess"}` (data/README.md, "Bridges and tunnels"). The game does not use it yet; that is M3.
2. **Road graph** (M3/M4). `roads[].nodes[]` in tiles plus `chunks/roads_graph.json` (data/README.md, "Road graph"). Not used yet; that is M3.
3. **Traffic signals and crossings** (M3). `traffic[]` in tiles, with kinds marked in `roads_graph.json`. OSM has no stop or give-way nodes in town. Not used yet; that is M3.
4. **Generated sidewalks cross buildings**. Clipped against buildings and crossing roads (data/README.md, "Sidewalk clipping"). The game picks it up with no code change.
5. **Skyline summary file**. `chunks/skyline.json`. The far skyline is now built from it instead of fetching all 296 tiles.
6. **Tree positions**. `trees_v2[]` (with crown radius) and `trees_complete` (63 of 160 in-town tiles). The game already skips placeholder trees where `trees_complete` is set. Using `trees_v2` crown radius is still to do, in the coder's work.
7. **Land-use colour per tile for the far ground** (play-area edge work). Done 2026-12-14: `chunks/skyline.json` tiles have `col` (average ground colour), `use` (dominant land use) and `tree` (canopy fraction). See data/README.md, "Skyline land-use colour".
