# Data requests from the coder

The coder never edits data/. Each request has a priority and the milestone that needs it.

## Open

1. **Bridges and tunnels: layer or deck height** (needed by M3, driving)
   - 21 road pieces have `bridge` but no OSM `layer` and no deck elevation, so the game cannot tell which road goes over which.
   - For now the game drapes bridges on the terrain.
   - Please pass through `layer`, plus deck elevation at both ends if you can derive it, for roads with `bridge` or `tunnel`.

2. **Road graph** (M3 traffic, M4 police routing)
   - Please give road endpoints and junctions shared node ids (OSM node ids are fine), for example `nodes: [id, ...]` parallel to `pts`.
   - Alternatively, provide a separate `roads_graph.json` for the whole town.

3. **Traffic signals and crossings** (M3)
   - Please add `highway=traffic_signals`, `highway=crossing` and `highway=stop` / `give_way` as POIs or road node attributes.

4. **Generated sidewalks cross buildings** (low priority)
   - 2,390 of 2,403 sidewalks are generated offsets.
   - If it is cheap, please clip them against building footprints and driveways.

5. **Skyline summary file** (optimisation, M2 or later)
   - The far skyline currently downloads every tile once (about 1.1 MB gzipped) to build simple building blocks for the whole town.
   - A single `skyline.json` would make first load lighter. Suggested content: per building, the ring simplified to 4-8 points plus height and tile; per tile, a 9x9 terrain grid in cm.

6. **Tree positions** (waiting on the researcher's imagery answer)
   - The game scatters placeholder trees in code and also draws every point in `trees[]`.
   - When real positions exist, fill `trees[]`. If you also add `"trees_complete": true` to a tile, the game will stop scattering placeholders there.

## Done
(none yet)
