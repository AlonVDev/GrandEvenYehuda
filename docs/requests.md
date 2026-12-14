# Data requests from the coder

The coder never edits data/. Each request has a priority and the milestone that needs it.

## Open
8. **English names for Overture shop signs** (low, before the English sign pass). 92 of the 134 Overture POIs (`src: "overture"`) have a Hebrew `name` and no `name_en`, so English mode shows Hebrew on their signs and map labels (OSM POIs mostly have `name_en`). Please add `name_en` where a source has one (Overture `names.common`/`names.rules`, the OSM `name:en` of a matching place, the business's own Latin-script name); otherwise leave it out and the game keeps the Hebrew name. The game does not transliterate: unvowelled Hebrew gives poor guesses, and real names belong in the data.

## Done
1. **Bridges and tunnels: layer or deck height** (M3). Roads now carry `layer` and `deck {dz_m, z_cm[], src:"guess"}` (data/README.md, "Bridges and tunnels"). The game does not use it yet; that is M3.
2. **Road graph** (M3/M4). `roads[].nodes[]` in tiles plus `chunks/roads_graph.json` (data/README.md, "Road graph"). Not used yet; that is M3.
3. **Traffic signals and crossings** (M3). `traffic[]` in tiles, with kinds marked in `roads_graph.json`. OSM has no stop or give-way nodes in town. Not used yet; that is M3.
4. **Generated sidewalks cross buildings**. Clipped against buildings and crossing roads (data/README.md, "Sidewalk clipping"). The game picks it up with no code change.
5. **Skyline summary file**. `chunks/skyline.json`. The far skyline is now built from it instead of fetching all 296 tiles.
6. **Tree positions**. `trees_v2[]` (with crown radius) and `trees_complete` (63 of 160 in-town tiles). The game already skips placeholder trees where `trees_complete` is set. Using `trees_v2` crown radius is still to do, in the coder's work.
7. **Land-use colour per tile for the far ground** (play-area edge work). Done 2026-12-14: `chunks/skyline.json` tiles have `col` (average ground colour), `use` (dominant land use) and `tree` (canopy fraction). See data/README.md, "Skyline land-use colour".
