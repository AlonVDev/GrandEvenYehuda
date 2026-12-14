# Building generator plan (coder, 2026-12-14) – waiting for the owner's approval

Summary of the coder's plan. Nothing is built until the owner approves it and picks D1-D4.

## Spec format (answers to the map teammate's questions)
- Street side: the footprint edge(s) facing the nearest car road within ~40 m; stored by the map teammate as `buildings[].street_edge` so the surveyor and the game agree.
- Heights per part (floors, floor height, base, pilotis). The spec wins when its source is photo, fact, owner or osm; otherwise the record's height drives it. Pitched roofs rise above the total.
- Parts: sub-polygons plus optional `on_part` and `inset_m` for set-back penthouse floors.
- Specs are merged into the tiles at build time as compact values (only fields that differ from the rules); full specs stay in data/specs/.
- Schema changes: one set of material names shared with the manifest, a roof `material` enum, walls default `plaster`.
- Manifest: all textures one size (256 px, plus a 512 set for High) in one texture array with a `layer` per material and a white flat layer; plaster and concrete light and neutral so the spec colour tints them. Props built in code for now.

## Generation (in the tile worker, deterministic)
- Parts extruded from their outlines; pilotis as columns with a recessed core; a darker plinth band.
- Roofs: flat with parapet or railing; hipped/gable on rectangles, L and T shapes split into rectangles, convex shapes hipped to a peak, concave shapes flat with parapet; shed roofs. Domes and towers are hand-built landmarks.
- Windows per floor and facade (every 3.2 m or the spec's count), shutters, a street door, shop ground floors with 60% glass.
- Balconies (slab plus railing); solar heaters and tanks on roofs; AC units on blocks.
- Garden walls, fences, gates and hedges: see D3.
- Existing signs kept; spec signs override them.
- One material per tile with the texture array, tint per vertex, UVs in world metres.

## Performance
- L0 (3x3 tiles around the player): full detail. L1 (2-3 tiles out): massing, roofs, colours, windows in the shader (D2). L2: today's far skyline.
- Triangles per building: house ~30 today → 250-400 at L0; apartment block ~40 → 1,200-2,000.
- Desktop estimate ~600k triangles and ~115 draw calls (budget 1.5M / 300); phone on Low ~350k and ~80 (budget 500k / 150). Worker under 30 ms per tile on desktop, 80 ms on a phone.

## Pilot and rollout
- Pilot: ~30 buildings within 150 m of the council street start point; surveyor specs for the 5 band-A landmarks there first, rules for the rest.
- The owner judges proportions, roofs and colours, windows and balconies, garden walls, texture strength and smoothness, from 6 fixed camera positions; `?gen=0` shows the old buildings.
- After approval it goes town-wide (rules cover every building), then specs improve buildings band by band: A (29) → D (442) → E (2,284).

## Size
A new src/world/buildings/ folder, ~1,100 lines plus ~300 lines of tests, 8-10 small commits. Map: street_edge, compact spec merge, plot polygons (if D3 = A), schema changes. Assets: one texture size, neutral plaster/concrete, layers in the manifest.

## Owner's choices
- D1 Texture strength: subtle (recommended) / clearly visible / colour only.
- D2 Windows on mid-distance buildings: drawn in the shader (recommended) / blank beyond ~150 m.
- D3 Garden walls and fences: plot outlines made by the map teammate (recommended) / front walls along the sidewalk only.
- D4 Unsurveyed buildings: rule-made details (recommended) / plain shapes until surveyed.
