# Sources

| Source | Link | License | Date | Required credit | Used for |
|---|---|---|---|---|---|
| OpenStreetMap (via Overpass API, overpass-api.de) | https://www.openstreetmap.org | ODbL 1.0 | snapshot time in `data/chunks/index.json` `osm_snapshot` (fetched 2026-12-13) | "Map data (c) OpenStreetMap contributors, ODbL" shown in the game; derived database must stay ODbL | roads, sidewalks, buildings, areas, POIs, trees, town boundary (relation 1395619, Israel Ministry of Interior 2020) |
| Copernicus DEM GLO-30 (AWS open data bucket copernicus-dem-30m, tile N32 E034) | https://registry.opendata.aws/copernicus-dem/ | Copernicus free, full and open license | acquisition 2011-2015, product 2019+ | "Contains modified Copernicus DEM GLO-30 data (c) European Union / ESA" | terrain elevation |
| Wikimedia Commons | https://commons.wikimedia.org | per file, logged individually | Phase 3 | per file | landmark photos (none downloaded yet) |

Not used (owner decision): Overture, Mapillary, GovMap/Survey of Israel, council data, Google.

Notes
- Overpass is a shared public service; fetches use a descriptive User-Agent, retry with delays, run rarely and results are cached in the gitignored `data/raw/`.
- ODbL: the tiles are a Derived Database of OSM; publish them with the attribution above and under ODbL terms.
