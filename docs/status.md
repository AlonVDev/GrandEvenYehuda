# Status

Updated 2026-12-13 by the lead, before a session restart.

## Done
- Agent definitions in .claude/agents/ (map, coder, researcher, optimizer); agent teams enabled in .claude/settings.json.
- Private GitHub repo: AlonVDev/GrandEvenYehuda.
- Map teammate finished Phase 1 research (sources compared). The owner answered all its questions: see docs/decisions.md, "Map sources and format".

## In progress
- Nothing running. The map teammate's session ended with the old lead session; start a new "map" teammate and give it the plan below.

## Blocked
- Map Phase 2 waits for the owner's OK on the map plan. The owner said "Not yet" and has not said what to change: ask them first.

## Next
1. Ask the owner what to change in the map plan, record it, get the OK.
2. Start "map" (sonnet) on Phase 2; it writes docs/sources.md and data/sample/ early.
3. When data/sample/ exists, start "coder" (opus) and get its plan approved.

## Map teammate's Phase 1 findings (summary)
- OSM: town boundary relation 1395619 (Ministry of Interior, 2020). 2,699 building ways; only 1 with height, 4 with levels, 0 with colour, 11 named; 29 named amenities. Roads, sidewalks, shops, roof counts not yet measured (Overpass was overloaded).
- Copernicus DEM GLO-30: free, credit required, tile N32/E034 reachable on AWS without login. 30 m: hills, not curbs.
- Wikimedia Commons: 500+ files within 5 km, good for ~20-40 landmarks (council building, Beit Yechiel / Beit HaRishonim museum, main synagogue, Dongi well and reservoir, Founders' Square, guard house, Walworth Barbour school, WikiAir aerials 2013). License per file.
- Rejected: Overture (little new), Mapillary (share-alike unclear), GovMap/Survey of Israel (permission needed), council GIS viewer (no license), Google (forbidden).
- Most buildings will look guessed until the owner takes photos.

## Map plan proposed to the owner (not yet approved)
- Tools: Python (shapely, pyproj, numpy, rasterio), DuckDB, GDAL, Node/TS chunk writer, Overpass with a polite User-Agent; one Makefile or npm data:* chain.
- data/ layout: README.md, raw/ (gitignored, dated snapshots), scripts/, config/ (boundary, origin, height rules, road widths), sample/, chunks/ (index.json + c_{x}_{y}.json), buildings/ (Phase 3 records), reports/.
- Phase 2: fetch OSM (boundary + margin) and DEM; build roads with widths, sidewalks (OSM or generated), cleaned footprints with guessed heights (height_src osm|survey|guess), parks/water/landuse, POIs, he/en names; cut into 256 m tiles in a local metric frame (origin near the town center, +Y north); sample of 2-4 center tiles in data/sample/ early.
- Tile JSON: roads[], sidewalks[], buildings[] (id, ring, height, height_src, roof, type, tier, confidence, osm id; assigned by centroid), areas[], pois[], terrain (33x33 Int16 cm grid). index.json: origin, tile size, tile list with bounds/sizes/hashes, attribution, version.
- Phase 3: per-building records (shape, floors, colour, roof, signs, source, confidence known|inferred|guess), tiers landmarks > main streets > rest, coverage report and photo wishlist.
