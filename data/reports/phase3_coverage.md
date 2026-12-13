# Phase 3 coverage (buildings inside the town boundary)
Total: 2699. Tiers: landmark 41, main street 436, rest 2222.
Real visual information (by best source per building):
- Facts read from an inspected Commons photo (colour/floors/roof/shape): 4
- Commons photo nearby, not usable or not informative (faces, interior, aerial) or not yet inspected: 25
- OSM tags only (height/levels/colour/roof): 5
- Pure guess (footprint is real, everything else is a rule): 2665
Colour from photo: 4 buildings. Roof red-tile hipped (guess, rule c): see tiles roof_color. Sign text: names from OSM only.
By tier (landmark/main/rest) x visual: {'landmark/guess': 11, 'landmark/osm_tags': 1, 'landmark/photo_facts': 4, 'landmark/photo_ref': 25, 'main/guess': 435, 'main/osm_tags': 1, 'rest/guess': 2219, 'rest/osm_tags': 3}
Commons files inside the town: 92 (logged in docs/sources.md). 22 were downloaded and checked for faces and plates (3 unusable, 7 not informative, see sources.md); no image is shipped in the game.
Per-building records: data/buildings/b_{ix}_{iy}.json, same tile grid as chunks. Fields: tier, rank, why, shape, height_m, floors, color, roof (each v/src/conf), signs[] (names only), photos[], visual.
