# data/ (owner: map teammate)

Rebuild everything: `data/scripts/fetch_osm.sh && data/.venv/bin/python data/scripts/fetch_dem.py && data/.venv/bin/python data/scripts/build_tiles.py data/chunks`
Venv: `python3 -m venv data/.venv && data/.venv/bin/pip install shapely pyproj numpy rasterio`. `raw/` and `.venv/` are gitignored.
Sample (4 center tiles): `build_tiles.py data/sample --tiles -1,-1 0,-1 -1,0 0,0`.

## Coordinate frame
- Local metric frame: transverse Mercator on WGS84 centered on `index.json.origin` (lat 32.2680, lon 34.8800). Units: meters.
- +X east, +Y north, Z up. For Three.js (Y up) map: three.x = x, three.y = elevation, three.z = -y.
- Tile (ix, iy) covers x in [ix*256, (ix+1)*256), y in [iy*256, (iy+1)*256). Files: `c_{ix}_{iy}.json` (ix, iy may be negative). Store raw JSON; the server gzips.

## index.json
`version, format, generated, osm_snapshot, origin{lat,lon}, frame, tile_size (256), terrain_grid (33), town_bounds [minx,miny,maxx,maxy], town_polygon [[x,y]..], margin_m, attribution[] (show these in the game), tiles[]`.
Each tile entry: `ix, iy, file, bytes, gzip_bytes, sha1 (12 hex, for cache busting), counts{roads,sidewalks,buildings,areas,pois,trees}, in_town, empty`.
Tiles not listed do not exist (outside town + margin). `empty: true` tiles have only terrain.

## Tile JSON (v1). All x/y are meters, 1 decimal.
- `v, ix, iy, bounds [x0,y0,x1,y1]`
- `roads[]`: `id, kind` (OSM highway value: motorway, trunk, primary, secondary, tertiary, residential, living_street, service, unclassified, *_link, pedestrian, track, path, footway, cycleway, steps, construction), `w` road width m, `pts [[x,y]..]` centerline CLIPPED to the tile (a road crossing tiles appears in each, ends touch the tile edge), optional `name, name_en, oneway (1 forward / -1 reverse), bridge, tunnel, surface`. Widths are guesses from road class unless OSM has width/lanes.
- `sidewalks[]`: `id, kind:"sidewalk", w, pts` (centerline, clipped), `src: "osm" | "generated"`. Generated ones are offset copies of road edges (guess, may cross driveways/buildings).
- `buildings[]`: `id` (w/r + OSM id), `type` (OSM building value, "yes" = unknown), `ring [[x,y]..]` outer ring, counter-clockwise, NOT closed (do not repeat first point), optional `holes[]` (clockwise rings), `h` height m (roof top above ground), `height_src: osm|guess`, `levels?`, `roof` (flat|hipped|gabled|...), `roof_src: osm|guess`, `color?`, `roof_color?`, `name?, name_en?, addr?`, `tier: landmark|main|rest` (provisional), `conf: known|inferred|guess`, `outside_town` (in margin). Assigned to a tile by centroid; ring may overhang the tile edge. Base elevation: sample `terrain` at the centroid.
- `areas[]`: `id, kind` (park, playground, pitch, sports, pool, nature, grass, forest, farmland, scrub, sand, rock, water, residential, commercial, industrial, education, religious, cemetery, construction, railway, military, parking, square), `ring, holes?, name?`; polygons CLIPPED to the tile.
- `pois[]`: `id, kind` ("amenity:cafe", "shop:supermarket", "highway:bus_stop" ...), `x, y, name?, name_en?`. Real names are kept; no crime or fight may target a named place (decisions.md).
- `trees[]`: `[x,y]` OSM natural=tree nodes.
- `terrain`: `{n:33, cm:[...]}`, n*n Int16 elevations in CENTIMETERS above sea level, row-major, row 0 = south edge (y0), column 0 = west edge (x0); spacing 8 m, grid includes both tile edges so neighbours match. Source is 30 m DEM, so it shows hills not curbs.

Heights: only a few OSM buildings have height/levels; the rest are rule-based guesses (`config/params.json`) with deterministic variation, marked `height_src: guess`.

## Phase 3 additions (tile format v1 unchanged; fields only added)
- Order: `build_tiles.py chunks` then `build_records.py` (patches `tier` and adds optional `ref_photos` to chunk buildings, refreshes index sha1, writes `buildings/`, `reports/`, and the Commons log in docs/sources.md). `sample/` = copy of 4 chunk tiles.
- `buildings/b_{ix}_{iy}.json`: `{v,ix,iy,buildings:[{id,tier,rank,why[],type,shape,height_m,floors,color,roof (each {v,src,conf}; conf = known|inferred|guess|unknown), signs[{text,src:"osm_name"}] (names only), photos[{title,page,license,match}], visual: photo_ref|osm_tags|guess}]}`. Same ids as tiles.
- `tier` now: landmark (named public building, building holding a landmark POI such as school, synagogue, museum, or near a Commons photo), main (within 35 m of a named primary/secondary/tertiary road), rest.
- `reports/phase3_coverage.md`, `reports/photo_wishlist.md`.

## Phase 3b additions (still v1, additive)
- Tile building `roof_src` may now be `"photo"`; buildings may carry `roof_color` (hex). Rule (c): unknown ("yes") buildings under 250 m2 and 10 m inside residential landuse have `roof:"hipped"`, `roof_color:"#B5523B"`, `roof_src:"guess"`. Photo-derived facts live in `config/photo_facts.json` and are copied into tile `color`/`levels`/`roof` and into `buildings/` records (src "photo").
- Run order: `build_tiles.py chunks`, `build_records.py`, then copy the 4 sample tiles from chunks and filter the index.

## Trees (additive, still v1)
- `trees[]` stays `[x,y]`. New `trees_v2[]` = `[x, y, radius_m]` (crown radius), same trees, same order.
- Source: Survey of Israel national canopy polygons (2021 aerials), see docs/sources.md. `scripts/extract_canopy.py` (reads the shapefile from `raw/canopy/`, needs `pip install pyshp`) writes `raw/canopy_town.json`; `build_tiles.py` calls `scripts/canopy_trees.py`.
- Crown split rule: area A, n = max(1, round(A / (pi * 3.5^2))) trees per polygon, placed by deterministic k-means on a 1 m grid; radius = sqrt(A/n/pi) clamped to 1.0-7.0 m; polygons under 3 m2 dropped; trees whose centre lies inside an OSM building footprint dropped (580). No random numbers: a rebuild gives identical output.
- Without `raw/canopy_town.json`, trees fall back to OSM tree nodes (none in this town).
- No tree heights (not in the data). Radius is the only size hint; the coder may derive height from it as a guess.
- Index attribution has a new entry for the Survey of Israel layer.
- `trees_complete: true` is set on a tile when the canopy data is used, at least 50% of the tile lies inside the town boundary and at least 40% of it is built-up (residential/commercial/industrial/education/religious/sports landuse or buildings). Other tiles (farmland, margin, boundary edge) leave it off so placeholder trees still fill them. Currently 63 of 160 in-town tiles qualify.

## Bridges and tunnels (request 1, additive)
- Roads may carry `layer` (OSM layer tag, nonzero only) and, for `bridge` or `tunnel` pieces, `deck: {dz_m, z_cm[], src:"guess"}`.
- `dz_m`: signed height of the deck over the terrain, a guess: +5.5 for a bridge crossing another road, +2.5 for other bridges, -4.5 for tunnels/culverts. `z_cm[]` is parallel to `pts`: terrain (DEM) at each point + `dz_m`, in cm above sea level. The DEM is a surface model that may already include the bridge, so `z_cm` is rough (ends can differ by a few meters): prefer ground height + `dz_m` with your own ramp profile, and use `layer` to decide which road goes over which.
- OSM tags no deck heights; nothing here is measured.

## Road graph (request 2, additive)
- Road records in tiles get `nodes[]`, parallel to `pts`: OSM node id per point, `null` where the tile edge cut the road (match those by position, they touch the neighbour tile's first/last point).
- New file `chunks/roads_graph.json` (listed in `index.json` as `graph: {file, bytes, gzip_bytes, sha1, nodes, edges}`; absent from `sample/`): `{v, frame, nodes:[[osm_node_id, x, y]], edges:[{id, way, a, b, len, kind, w, drive, pts[[x,y]], oneway?, name?, layer?, bridge?, tunnel?}]}`.
- Edges run between junction nodes (shared by 2+ ways, or a way end). For one-way roads (`oneway: 1`) the edge is stored in travel direction (reverse ways are flipped), so `a -> b` is the only allowed direction; otherwise both directions are allowed. `len` in meters, `pts` the full geometry including `a` and `b`. `drive: true` for car roads (motorway to service, living_street, unclassified); false for paths, tracks, footways, construction, pedestrian.
- Not modelled: turn restrictions, access tags, and layer-separated crossings (nodes are only shared where OSM connects ways). The main drivable component has 1,990 nodes; 10 tiny disconnected pieces remain (OSM gaps, margin edges).

## Skyline summary (request 5, additive)
- `chunks/skyline.json` (listed in `index.json` as `skyline: {file, bytes, gzip_bytes, sha1, buildings, tiles}`; not in `sample/`), about 145 KB gzipped for the whole town.
- `{v, note, tiles:[{ix, iy, cm9:[81 ints]}], buildings:[{id, t:[ix,iy], h, ring:[[x,y]..<=8 points]}]}`. `cm9` is the terrain at 32 m spacing (row 0 = south, col 0 = west, centimeters above sea level). Buildings: in-town only, footprints under 12 m2 left out; `h` is the same guessed or OSM height as in the tiles.

## Sidewalk clipping (request 4)
- Generated sidewalks (`src: "generated"`) are cut where they would cross a building (0.3 m buffer) or the surface of another road (side streets, service roads/driveways); pieces under 3 m are dropped. 1,859 offsets became 3,009 pieces (ids get a `_k` suffix when cut). The gaps at side streets are where pedestrians cross. Format unchanged. Cut sidewalks mean a driveway or building overlap is no longer drawn; sidewalks across small unmapped driveways are still possible.

## Signals and crossings (request 3, additive)
- Tiles get `traffic[]`: `{id, kind, x, y, node, crossing?, dir?}`; `kind` is the OSM `highway` value: `traffic_signals`, `crossing`, `stop`, `give_way`, `mini_roundabout`, `speed_camera` (also `level_crossing` for railway). `crossing` is OSM's crossing type (`uncontrolled`, `traffic_signals`, ...). `node` is the OSM node id, the same id as in `roads[].nodes[]` and `roads_graph.json`.
- In `roads_graph.json` a node that carries one gets an optional 4th element with its kind: `[id, x, y, "traffic_signals"]`.
- Counts in the town plus margin: 25 nodes (traffic signals and crossings). OSM has no `stop` or `give_way` nodes here; all other vehicle control (priority at junctions) must be guessed by the game. Index `counts` has a new `traffic` field.
- Source file: `raw/traffic.json`, fetched by `fetch_osm.sh` (Overpass).

## Heights, better guesses (2026-12-14, additive; `scripts/improve_heights.py`, `scripts/tilelib.py`)
- Runs on trimmed data after `build_records.py --fill`, re-runnable (output depends only on type, footprint, id, neighbours). OSM `height`/`building:levels` are kept (`height_src: osm`, 7 buildings left in the play area; no raw OSM on this machine to re-read tags). Hand-set landmark heights live in `config/photo_facts.json` (`height_m {v, conf, note}`) and give `height_src: "photo"`. All other buildings get `height_src: "guess"` with a new tile field `height_rule` (short text of the rule used). Photo-sourced buildings also get `height_conf`.
- Records in `buildings/`: `height_m {v, src, conf, rule?}`; `floors` re-derived for guessed ones.
- Rule classes: tiny, outbuilding, house1, house2, villa, villa_big, block, district_block, wide_low, big_public, by_type (see script header).

## Overture places as shop signs (2026-12-14, additive; `fetch_overture_places.py`, `add_overture_places.py`)
- `pois[]` gain records `{id "ov_...", kind "overture:<category>", x, y, name, name_en?, src:"overture", conf, protected:true, overture_id}` (134 inside the play area). Filters and counts: `reports/overture_places.md`. Same-name OSM POIs within 30 m, confidence < 0.7 and person-name-only places are left out.
- `chunks/protected_ids.json` (listed in `index.json` as `protected_ids`): every id that no crime or fight may target (named POIs from OSM and Overture, named buildings, the buildings that hold a named POI) plus `overture_poi_ids`. It follows the rule of `protectedIds()` in the game, so the game's own list already includes the new POIs.
- The owner wants the real shop-sign designs later; the signs today only show the name.

## Ring tiles filled (2026-12-14; `fetch_ring_overture.py`, `fill_ring_tiles.py`)
- Overpass is blocked here, so the 3 terrain-only ring tiles (-2,11), (6,-7), (8,5) got roads and land use from Overture's OSM-derived transportation and land_use layers, clipped to the 200 m ring zone (only slivers of (-2,11) and (8,5) lie in it; (6,-7) has 17,373 m2). Records: `src:"overture"`, roads `ring:true`, areas `ring_zone:true`. No buildings, POIs or graph edges. Real OSM can replace it later: fetch_osm.sh then rebuild.

## Skyline land-use colour (2026-12-14, additive)
- `skyline.json` tiles now carry `col` (average ground colour `#rrggbb` from land use, same palette and paint order as the game's ground texture; roads and buildings not painted), `use` (dominant land-use kind, `base` = nothing painted) and `tree` (canopy fraction 0-1 of the tile from in-area trees). Ring tiles get colours from their land use too.

## Trees fix A (2026-12-14; `scripts/fix_tree_positions.py`, report `reports/trees_fix_a.md`)
- Trunks on car-road or sidewalk surfaces moved to 0.6 m beyond roads, sidewalks and buildings (2,234 moved; radius kept; arrays `trees`, `trees_v2`, `ring_trees(_v2)` stay parallel). `trees_complete: true` now on 152 of 164 play-area tiles; 12 tiles are only partly covered by the canopy extract (listed in the report) and keep the placeholder trees.

## Better look defaults (2026-12-14; `scripts/improve_defaults.py`)
- Rule-based roof form/colour and wall colour/material by neighbourhood and type, only where there is no OSM/photo value. New tile building fields: `roof_src: "rule"` (was "guess"), `color` + `color_src: "rule"`, `wall_material` (plaster | stone; shared material names, see schema), `solar_heaters` + `equip_src: "rule"`, `style_rule` (text). Records in `buildings/` get `roof`/`color` with `src: "rule"`, `solar_heaters`, `style_rule`. Heights untouched. All guesses; the pitched-roof shares per neighbourhood (old centre 45% after the GovMap pilot, Hadassim 85%, rest of Even Yehuda 65%, Bnei Dror 45%) are assumptions to check against photos.
## Building priority (`scripts/building_priority.py`, `reports/building_priority.csv|md`)
- Bands A-E by photos and visibility; only landmarks have photos today (A 29, D 442, E 2,284; B and C empty).

## GlobalBuildingAtlas nudge (2026-12-14; `fetch_gba.py`, `improve_heights_gba.py`)
- Weak relative hint only: IoU >= 0.5 match, outlier against matched neighbours within 250 m, one floor (3 m) up or down, with locks (see script header). Changed buildings: `height_src: "guess+gba"`, tile fields `gba_h`, `gba_iou`, `gba_nudge`; records `height_m.gba_h/gba_iou`; floors = max(1, round((h - 0.5) / 3)). Credit in index.json attribution. `raw/gba_crop.json` is dev only.

## Overture English names (`scripts/add_overture_english.py`)
- Overture POIs get `name_en_src` (`overture_primary` for the Latin part of a bilingual name, `overture_rules_en`, `overture_common_en`, `overture_brand`, `osm_name_en`) when `name_en` is set from data. No translation or transliteration. 3 of 92 Hebrew-only POIs found; 89 stay Hebrew.

## Spec materials, street edge (2026-12-14; `scripts/add_street_edges.py`)
- Schema (`config/building_spec.schema.json`): parts may carry `on_part` and `inset_m`. One set of material names, shared with `public/models/manifest.json`: walls `plaster | plaster_cool | stone | concrete | brick | metal | glass` (default plaster); roofs `clay_tile | bitumen | concrete | metal | none`. Tile buildings carry `wall_material` and `roof_material` from these sets (rule defaults).
- `buildings[].street_edge`: `{i, road, d}` or `null`. Edge `i` runs from `ring[i]` to `ring[(i+1) % n]`; it is the edge whose outward normal faces the nearest car road within 40 m (`d` = metres to the road centreline).

## Compact spec merge and plots (2026-12-14; `scripts/merge_specs.py`, `scripts/add_plots.py`)
- `buildings[].spec`: compact spec from `data/specs/<id>.json` (examples/ not read): values only (`{v,src,conf}` becomes `v`), only fields that differ from the rule values already in the tile, a part gets `trusted: true` when its heights come from photo/fact/owner/osm, status `default` is not shipped. None shipped yet (no specs besides examples; `--dir specs/examples --dry` shows the format).
- `plots[]` in tiles (by the building centroid's tile): `{id (building), ring, holes?, edges[] ("street"|"side"|"back" for edge ring[i] -> ring[i+1]), area_m2}`. Approximate plot outlines: Voronoi split between buildings, clipped by road/sidewalk surfaces and 25 m from the footprint. Not parcels.

## Road attributes (2026-12-15; `scripts/road_attrs.py`)
- Road records: `lanes` (+`lanes_src: "rule"`), `roundabout` + `roundabout_c [cx, cy, r]` + `roundabout_src` (34 circles, rule: closed car way of 20-250 m joined by 3+ other ways), `sidewalk_sides {left, right}` (left/right along `pts`), `surface` always set (`surface_src: osm|rule`).

## Junctions and crossings (2026-12-15; `add_junctions.py`, `add_crossings.py`)
- `junctions[]`: `{node, x, y, ring, legs[{road (graph edge id), way, dir, width, kind, drive}], signal?, ring_zone?}`; 991 (3+ car legs), ring = corner points of the legs sorted by angle.
- `crossings[]`: `{id, x, y, ang, road, road_w, kind zebra|signal, src osm|osm_footway|rule|photo, conf, why}`; ~300 (OSM, footway and rule guesses; counts in the script output). Rules: signalised legs; main-road junction legs only where a sidewalk or footway meets both ends of the crossing (1 per three-way junction, 2 per four-way); near schools and bus stops.
- Photo hook for the geographer: `data/photos/crossings.json` = `{"v":1,"crossings":[{"x","y" (or "lat","lon"),"kind":"zebra|signal|none","photo":"<catalogue id>","conf":"sure|likely","note"}]}`. They become `src: "photo"` and drop rule crossings within 18 m; kind `none` (a photo shows no crossing) removes rule crossings within 20 m. Re-run `add_crossings.py` after editing the file.

## Kerbs, gates, street lights (2026-12-15; `add_gates.py`, `add_kerbs.py`, `add_lights.py`)
- `plots[].gate {x, y, w, edge, src: rule, conf: guess}` (1,657 car gates on house/villa plots, on the longest street edge).
- `kerbs[]`: `{id, road, side left|right, pts, drops[[s0, s1, "crossing"|"driveway"]] (metres along pts), ring?}`; cut where other car roads cross, so side-street mouths are gaps; 3,674 lines, 752 crossing drops, 1,645 driveway drops.
- `lights[]`: `{id, x, y, h, arms, facing, kind pole|median, road, src: rule, conf: guess}`; 2,119: 8 m one side on residential, 10 m both sides staggered on tertiary and up, 93 double-arm 12 m on carriageway-pair medians. No OSM street lamps exist in the data. Review picture: `scripts/diag/render_street.py` to data/review/street-1.png.

## Tree species (2026-12-15; `add_tree_species.py`)
- `trees_sp[]` parallel to `trees_v2` (and `ring_trees_sp[]` to `ring_trees_v2`), codes `ficus | washingtonia | canary | olive | cypress | citrus`, `trees_sp_src: "rule"`. By context (avenue, street, park, cemetery, wild, farm, garden, other) and crown radius; see the script header. Counts (2026-12-23): ficus 10,380, olive 5,497, cypress 2,169, citrus 1,881, canary 973, pine 633, washingtonia 551, eucalyptus 471, jacaranda 306. `canary` or another code is fixed where a tree was read by eye (`tree_areas`). Re-run it after anything that changes tree order (fix_tree_positions.py).

## Bus stops (2026-12-15; `add_bus_stops.py`)
- `bus_stops[]`: `{id, poi, x, y, name?, road, side left|right, facing (deg, from the stop toward the road), shelter, bench, shelter_src: "rule", moved?, ring_zone?}`; 82 stops (81 next to a road), 44 with a rule-guessed shelter+bench (tertiary or larger roads).

## Land cover details (2026-12-15; `fetch_landcover.py`, `add_landcover.py`)
- New area kinds (laid on top of the OSM land use, so the game paints them after farmland): `orchard` (5; dense tree clusters inside farmland, `row_dir`, `row_share`, `row_spacing`, `trees`; `src: "rule_orchard"`), `ploughed` (28; WorldCover crop, `row_dir`), `bare_soil` (45; WorldCover barren, outside mapped open areas); both `src: "worldcover"` (ESA WorldCover 2021 via Overture, CC BY 4.0, from `raw/landcover.json`). No sand exists in the sources.
- Pitch/sports areas get `sport_guess` (football 3, basketball 4, tennis 4, pumptrack 2, other 32) and `sport_src: "rule"`; OSM `sport` tags were not kept.

## Plazas, pedestrian areas, surfaces (2026-12-15; `add_plazas.py`)
- Areas get `surface` + `surface_src: "rule"`: parking `asphalt` (+ `bays`, `bay_dir` for lots of 120 m2 or more; 80 lots), playground `rubber` (27), pitches by `sport_guess` (45). New derived area kinds `pedestrian` (10 pieces, paving_stones, `road`) and `plaza` (1, the closed pedestrian loop of the central square), `src: "derived"`, rebuilt each run.

## Spec conflicts fixed (2026-12-15)
- `street_edge`: a spec's `main_facade.edge` overrides it (`src: "spec"`: synagogue edge 1, Leumi bank edge 3, Beit Yechiel hall edge 0); edges under 5 m are skipped when a longer facing edge exists, and the longest of the edges within 2 m of the nearest one wins.
- `scripts/apply_photo_facts.py` (before improve_heights.py) applies photo facts to tiles and records: `shape` (cylinder), `color_src: "photo"`, `levels`, `roof_src: "photo"`. New facts: round reservoir w1083211405 (cylinder, flat roof, 8 m guess, no longer a hipped red-tile villa) and the Dongi well house w1083704049. The pump-house facts on w1083704044 and w1082860942 are lowered to guess with a `disputed` note (the photos they cite show w1083704049 per the catalogue and the surveyor).
- Guard house w1087141032: the OSM ring is a plain 4-point rectangle 11 x 24 m (267 m2) with no sub-structure; nothing in the data says whether it includes a yard. The spec's 6.5 x 6.5 m sub-rectangle stays until a wide photo (see specs/photo_walk.md) settles it.
- Merged: `merge_specs.py` ships the 8 surveyor specs into the tiles as `spec`.

## Roofs from the aerial photo, pilot area (2026-12-15; `scripts/roof_from_aerial.py`)
- Reads only the cached GovMap tiles (Survey of Israel orthophoto 2026-11-11, `raw/govmap/`, gitignored); pilot box (700..1000, 45..345) only, 90 buildings. Skips buildings without full imagery. Re-runnable (it restyles by rule first via improve_defaults, then applies).
- New tile field `aerial {src govmap, year, form flat|hipped|gable|unknown, form_conf, color, roof_material, parapet?, parapet_conf?, pv_pct, pv_blobs, heater_candidates, ac_candidates, extension, over_vegetation, conf}` on all 90. Where conf >= 0.6 and no photo/osm/spec roof (37 buildings): `roof`, `roof_color`, `roof_material`, `roof_src: "govmap"`, `roof_conf`; records get `roof {src govmap, conf, color, material}`.
- Findings: 37 of the 67 rule-hipped roofs in the pilot are flat on the photo, so the old centre has fewer pitched roofs than the 85% rule. `reports/aerial_missing_candidates.csv` lists red-roof blobs with no footprint (list only). Heater and AC counts are candidates (bright small blobs), not counts. Review picture: `scripts/diag/render_roofs.py <chunks_before>` -> data/review/roofs-pilot-before-after.png.

## Height fix (2026-12-16)
- Rule heights lowered after the analyzer's measurements (`measurements/council-street.json`): floor 3.0 m + 0.7 m roof/parapet (was 3.1 + 1.0), one storey 3.9 m, type table x0.92; floors = round((h - 0.7) / 3.0). Six landmarks have measured heights (`photo_facts.json` `height_m.src: "measured"`, `unc_m`): `height_src: "measured"`, tile `height_unc_m`; locked against the GBA nudge. Spec heights with a trusted source still win in the generator.

## Street widths (2026-12-16; `scripts/road_widths.py`)
- Road `w` stays the driving carriageway. New road fields: `parking {left, right: {type none|parallel|angled|perpendicular, width_m}, src measured|rule}` (left/right along `pts`; total asphalt = w + parking on that side), `sidewalk_w {left, right}` + `sidewalk_w_src`, `narrowed: true` where rule widths were reduced to clear buildings (170 of 1,543 road pieces). `tilelib.asphalt(r)` and `tilelib.edge_off(r, side)` give the surface polygon and the centreline-to-asphalt-edge distance.
- Measured on the council street (aerial): HaMeyasdim east angled parking 3.6 m and an 8.0 m sidewalk/plaza on the right, west angled parking 4.5 m and left sidewalk 2.1 m, HaHistadrut right sidewalk 3.5 m. Rule elsewhere: sidewalks 2.0-3.0 m by class (+0.5 m within 250 m of the start), parallel parking 2.3 m on one side of residential roads (and tertiary in the centre): 524 road pieces.
- Generated sidewalks are rebuilt at the new widths (2,500 pieces); kerbs, lights, bus stops, plots and tree positions use the asphalt edge. Buildings overlapped by sidewalks: 120 before, 24 after; by asphalt: 36 (unchanged, from OSM). Review: `scripts/diag/render_widths.py` -> data/review/street-widths-council.png.

## Real parcels as plots (2026-12-19; `govmap_parcels.py`, `govmap_identify.mjs`, `use_parcels.py`)
- GovMap official API (`parcel_all`, Survey of Israel cadastre; `retzefmigrashim` planning plots) fetched for every building centroid with `identifyByXYAndLayer` (2,755 cached calls, 0 errors; 4,184 parcels, 3,730 planning plots in `raw/govmap/api/identify_all.json`, gitignored).
- `plots[]` now come from the parcels: same format, plus `src: "parcel"`, `parcel {gush, parcel, legal_area_m2}`, `plan` (planning-plot land use text) and, where several buildings stand on one parcel, `buildings[]` (all ids). One plot per parcel, owned by the largest building (`id`); the other buildings on that parcel have NO plot record (so `plots.length` < buildings). 1,968 plots, 462 shared parcels covering 1,249 buildings; plot area median 754 m2. Edge tags: side = border with another parcel that carries buildings, street = within 8 m of the road asphalt, back = the rest. Gates (1,166 plots) and driveway kerb drops (1,150) were re-made on the new street edges.

## Light styles, bollards, railings (2026-12-19)
- `lights[].style`: `gooseneck` (within 500 m of the start point and on residential/living/unclassified streets: 1,453), `galvanised` (tertiary and up elsewhere: 563), `double` (median double-arm: 93).
- `bollards[] {x, y, src: rule}` (139: every 3 m along plaza/pedestrian edges facing car roads, and 4 around each crossing within 300 m of the start) and `railings[] {pts, src: rule}` (none yet: the only plaza edge facing a road is too short). `scripts/add_street_furniture.py`.

## Plots end at the sidewalk (2026-12-21)
- `use_parcels.py` cuts each plot back to the outer sidewalk edge and at least 0.9 m beyond the asphalt; buildings stay (`fit_sidewalks.py` narrows the sidewalk where a building is in the way, 108 pieces). `keep_off_plots.py` moves any light, bus stop or bollard still inside a plot, and `check_plots.py` fails the pipeline if any of them or a sidewalk centre line is inside one. Street lights keep 9 m clear of the start view (`add_lights.py`).

## Rural props and more tree species (2026-12-21; `add_rural_props.py`, `add_tree_species.py`)
- All `src: rule`, `conf: guess`: `poles[] {id, x, y, yaw, kind plain|mv, line, seq}` (829 plain, 274 mv on 229 lines; lamps face their road, one side per line; no wire crosses a building, none over 60 m), `play_equipment[] {type slide|swing, x, y, facing}` (19 playgrounds, 38 items), `guardrails[] {pts}` (90, trunk road edges, road on the right of pts), `wire_fences[] {pts}` (106, farmland next to roads).
- `trees_sp` gained `pine` (682: forests, big park trees), `eucalyptus` (432: fields, main roads outside the centre) and `jacaranda` (219); nothing within 300 m of the start point changed.

## Pool deck height (`scripts/add_pool_deck.py`)
- Every `pool` area record has `deck_z` (metres above sea level): the highest terrain along the outline of all its pieces + 0.15 m, one value per pool, so a pool cut by a tile border has one deck. The game should use it instead of computing its own per piece.

## Aerial roofs beyond the pilot (2026-12-21)
- `roof_from_aerial.py` now runs on every building with complete captured imagery (`raw/govmap/ortho`, capture: `govmap_targets.py`, `govmap_capture.mjs`, progress `reports/aerial_capture.md`). Warm beige or brown "flat" roofs are not trusted. Hand check of 20 applied roofs: 13 right before that rule, 17 of a fresh 20 after it (misses: pitched grey or dark roofs read as flat). In practice almost only flat roofs reach the confidence cut.

## Map correction (2026-12-22; `make_base.py`, `basemap.py`, `apply_alignment.py`, `insert_outlines.py`, `clear_roads.py`, `check_alignment.py`; plan `docs/plans/alignment.md`)
- `data/base/` = the ORIGINAL geometry (OSM roads, outlines, areas, POIs, canopy trees, graph), frozen once. Tiles are always base + the current moves in `measurements/alignment-moves.json`, so `build_all.sh` gives the same result every run and can be run again after new aerial tiles (`measurements/align_all.sh` first; it measures against the base). Never edit base files.
- Frames: a point read on the aerial + (0.25, 0.24) m = game position (`basemap.PAR`). Added outlines, observed crossings, eye-read trees and spec rings with `"frame": "aerial_true"` get only that.
- `pos` on roads and buildings: `aerial` = measured on the picture; `area` = follows what the measured things around it share (a guess); `osm` = original place, nothing measured within 350 m. Buildings: `cleared_m` = an unseen house stepped aside from a road. Roads: `w_src` measured | observed, `w_class` = the class width it replaced, `cut_m` = dead end shortened before a building, `narrowed`.
- **Second round (2026-12-22):** `specs/added/outlines.json` has `gone` (taken out first; approved by the lead, checked twice), `replace` and `add`. Added buildings carry the source of their reading: `height_src`, `roof_src: "aerial"`, `height_conf: "guess"` (floors by eye), walls by rule, normal tier. They never change the guessed height of a neighbour.
- `scripts/seen.py` is the one place scripts get street marks from: `observed/street_marks.json`, the bumps measured again in `observed/faults.json`, and `config/seen_fixes.json` (corrected marks, extra marks, spots with no crossing or tree, and roads whose middle or width was read by eye: `line`, `w`, `sidewalks: false`, `gone`, `keep_to`; `points` = single road points pinned by eye; `add_roads` = carriageways OSM lacks; `tree_areas` = roundabout islands where only the listed trees stand, with a species where it was seen). Put new corrections there, not into scripts.
- Crossings with `ends: true` stand exactly where both kerb ends were read (`road_w` = length, `ang` = square to it); they are not snapped to the road.
- A parking row seen from above beats a generated sidewalk (`road_widths.py` cuts it and puts it behind the row where there is room); plots, trees, lights and bollards keep out of the row.
- `config/alignment_overrides.json`: verdicts by eye per building (moved, fits, new building, demolished...), hand-read moves, and `touch_ok` (what may touch asphalt, with the reason).
- `specs/added/outlines.json`: missing buildings (ids w9000000001 and up are ours) and replaced outlines, counter-clockwise like all rings; `areas` = ground seen where a wrong outline stood (a9000000001 up). Ids that are not in data/base stop the build, here and in the overrides.
- `crossings[].src: "aerial"` = seen on the picture (`mark` = its id in `observed/street_marks.json`); `road_w` is now kerb to kerb including parking strips, x, y the middle of it.
- `trees_obs` = one letter per tree of `trees_v2`: `.` not read, b broadleaf, p palm, c cypress, o olive/grey, n bare, u unsure. About 6,400 trees have an eye-read position and crown.
- `check_alignment.py` (in `build_all.sh`) stops the build on lost ids, broken roads, new kinks, or objects and houses on asphalt.
- `roof_extras` (`add_roof_extras.py`) and `marks` (speed bumps, stop lines, islands, marked bays; `add_street_marks.py`) are written after `keep_off_plots.py`, when buildings and roads are final. Specs of one school share a `campus` name; the generator gives them one wall.
