# Play-area trim (data/scripts/trim_to_playarea.py)
Play area 8.69 km2 (config/playarea.geojson), ring 200 m (no buildings; roads, sidewalks, signals, nature, trees and terrain kept).
Tiles: before 296, after 212 = kept whole 107, clipped 57, ring-only 48 (of which 3 new terrain-only from the DEM), dropped 87.
Features before -> after (inside P plus ring): roads 3065 -> 2352, sidewalks 3096 -> 2688, buildings 3341 -> 2755, areas 1331 -> 1048, pois 268 -> 196, traffic 25 -> 25, trees 19209 -> 19028; trees in ring zone 25 (included in the ring_trees arrays, not in `trees`).
Road graph: edges 3688 -> 2823, nodes 2771 -> 2163, ring nodes 318.
Chunk gzip: 1.40 MB -> 1.10 MB (graph 134 KB).
Per-building records kept: 2679 (files removed 6). Tier/visual in the play area: {'landmark/guess': 11, 'landmark/osm_tags': 1, 'landmark/photo_facts': 11, 'landmark/photo_ref': 18, 'main/guess': 435, 'main/osm_tags': 1, 'rest/guess': 2199, 'rest/osm_tags': 3}.
Ring tiles with no OSM/canopy data (new from the DEM): [(-2, 11), (6, -7), (8, 5)]; they show terrain only until an OSM fetch is approved.
