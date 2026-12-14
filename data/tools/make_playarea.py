#!/usr/bin/env python3
"""Write data/config/playarea.geojson (proposal). Needs shapely and pyproj.

The vertices below are the source of truth, in the local metric frame of data/chunks/index.json
(origin lat 32.2680 lon 34.8800, transverse Mercator, x east, y north). Vertices that reuse an old
municipal-boundary vertex (OSM relation 1395619) keep its exact coordinates. Clockwise from the north lobe.
"""
import json, os
from pyproj import Transformer
from shapely.geometry import Polygon

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
O = dict(lat=32.2680, lon=34.8800)
inv = Transformer.from_crs(f"+proj=tmerc +lat_0={O['lat']} +lon_0={O['lon']} +k=1 +x_0=0 +y_0=0 +datum=WGS84 +units=m",
                           "EPSG:4326", always_xy=True)

# (x, y, note). "old" = exact vertex of the old municipal boundary.
V = [
 (353.7, 2738.6, "old: north lobe, west corner"), (371.8, 2795.2, "old"), (375.1, 2816.7, "old"),
 (440.9, 2832.3, "old: northmost"), (552.5, 2815.2, "old"), (600.6, 2784.3, "old"), (655.5, 2784.3, "old"),
 (761.7, 2820.8, "old"), (998.8, 2743.6, "old"), (998.3, 2714.7, "old"), (972.8, 2451.9, "old"),
 (893.4, 2233.3, "old: start of the new NE line (the owner's drawing starts here)"),
 (1848, 2005, "NE corner east of Hadassim Junction (drawn line)"),
 (1850, 1520, "east edge, farmland east of the highway"), (1796, 900, "east edge"), (1672, 0, "east edge"),
 (1585, -250, "east edge: green strip between the ring-road block and the eastern Bnei Dror block"),
 (1575, -700, "east edge, same strip"), (1525, -1000, "east edge, south of the Drorim Mall block"),
 (1500, -1100, "east edge"), (1440, -1560, "east edge"), (1385, -1655, "SE corner"),
 (-645.4, -1655.0, "SW corner on the old boundary (road side), big building at (-710,-1610) stays outside"),
 (-608.1, -1379.8, "old"), (-604.2, -1379.7, "old"), (-563.5, -1166.0, "old"), (-540.2, -1094.6, "old"),
 (-537.2, -1085.2, "old"), (-640.0, -1052.0, "new west line meets the old boundary"),
 (-640.0, 371.3, "new west line meets the old boundary"),
 (-499.5, 493.4, "old"), (-404.7, 754.8, "old"), (-333.2, 789.5, "old"), (-376.7, 889.3, "old"),
 (-285.7, 920.9, "old"), (-368.9, 1017.9, "old"), (-191.2, 1092.1, "old"), (-200.2, 1158.0, "old"),
 (-157.7, 1152.7, "old"), (-62.8, 1151.1, "old"), (-53.3, 1352.1, "old"), (-68.2, 1376.2, "old"),
 (-85.3, 1380.2, "old"), (-81.1, 1384.1, "old"), (-92.6, 1388.4, "old"), (-206.2, 1463.2, "old"),
 (-205.8, 1507.8, "old"), (-189.3, 1512.1, "old"), (-173.2, 1566.5, "old"), (-156.1, 1589.1, "old"),
 (-123.1, 1609.0, "old"), (-124.0, 2100.4, "old: new NW line starts here"),
 (-124.0, 2620.0, "NW corner (drawn line)"), (338.5, 2620.0, "on the old boundary, north of Hadassim"),
]
# Optional extra: the eastern Bnei Dror residential block (x 1575..1800). Not part of the default area.
OPT_B = [(1585, -250), (1800, -250), (1800, -1000), (1525, -1000), (1575, -700)]

def wgs(pts):
    return [[round(a, 6), round(b, 6)] for a, b in (inv.transform(x, y) for x, y in pts)]

def feat(name, pts, props):
    ring = list(pts) + [pts[0]]
    return {"type": "Feature", "properties": dict(name=name, local_m=[[x, y] for x, y in ring], **props),
            "geometry": {"type": "Polygon", "coordinates": [wgs(ring)]}}

P = Polygon([(x, y) for x, y, _ in V])
assert P.is_valid and P.exterior.is_ccw is False
out = {"type": "FeatureCollection",
       "crs_note": "geometry is WGS84 lon/lat; properties.local_m is the same ring in the local metric frame of data/chunks/index.json",
       "features": [
           feat("playarea", [(x, y) for x, y, _ in V], dict(status="proposal", area_km2=round(P.area / 1e6, 3),
                notes=[f"{x},{y}: {n}" for x, y, n in V if not n.startswith("old") or ":" in n])),
           feat("optional_bnei_dror_east", OPT_B, dict(status="option, not part of playarea unless the owner chooses it",
                note="adds the eastern Bnei Dror residential block (about 140 buildings); data stops at x=1792 for y<-480")),
       ]}
os.makedirs(os.path.join(ROOT, "data", "config"), exist_ok=True)
json.dump(out, open(os.path.join(ROOT, "data", "config", "playarea.geojson"), "w"), ensure_ascii=False, indent=1)
print("wrote playarea.geojson, area km2", round(P.area / 1e6, 3), "vertices", len(V))
