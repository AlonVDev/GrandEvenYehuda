#!/usr/bin/env python3
"""Fetch Overture transportation segments, land_use and water for the 3 terrain-only ring tiles (OSM/Overpass is blocked
in this environment; Overture's road and land-use layers are derived from OpenStreetMap, ODbL). Output raw/ring_overture.json
(raw geometry as lon/lat WKT). Release pinned like fetch_overture_places.py."""
import json, os, sys
import pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.fs as fs
from pyproj import Transformer
from shapely import wkb
from shapely.geometry import Polygon, box
RELEASE = "2026-11-18.0"
TILES = [(-2, 11), (6, -7), (8, 5)]
D = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
O = json.load(open(D + "/config/params.json"))["origin"]
tm = f"+proj=tmerc +lat_0={O['lat']} +lon_0={O['lon']} +k=1 +x_0=0 +y_0=0 +datum=WGS84 +units=m"
inv = Transformer.from_crs(tm, "EPSG:4326", always_xy=True)
idx = json.load(open(D + "/chunks/index.json")); P = Polygon(idx["playarea"]["polygon"]); RZ = P.buffer(idx["playarea"]["ring_m"], join_style=2).difference(P)
s3 = fs.S3FileSystem(anonymous=True, region="us-west-2")
out = {"release": RELEASE, "tiles": {}}
for ix, iy in TILES:
    a = RZ.intersection(box(ix * 256, iy * 256, (ix + 1) * 256, (iy + 1) * 256)).buffer(40).bounds
    (W, S), (E, N) = inv.transform(a[0], a[1]), inv.transform(a[2], a[3])
    rec = {}
    for th, ty, cols in (("transportation", "segment", ["id", "subtype", "class", "subclass", "names", "road_flags", "road_surface", "width_rules", "geometry"]),
                         ("base", "land_use", ["id", "subtype", "class", "names", "geometry"]), ("base", "water", ["id", "subtype", "class", "names", "geometry"])):
        d = ds.dataset(f"overturemaps-us-west-2/release/{RELEASE}/theme={th}/type={ty}", filesystem=s3, format="parquet")
        f = (pc.field("bbox", "xmin") <= E) & (pc.field("bbox", "xmax") >= W) & (pc.field("bbox", "ymin") <= N) & (pc.field("bbox", "ymax") >= S)
        rows = []
        for r in d.to_table(filter=f, columns=cols).to_pylist():
            g = wkb.loads(r.pop("geometry")); r["wkt"] = g.wkt; r["names"] = (r.get("names") or {}).get("primary") if r.get("names") else None
            r.pop("road_flags", None); r.pop("width_rules", None)
            rows.append(r)
        rec[ty] = rows
    out["tiles"][f"{ix},{iy}"] = rec
    print(ix, iy, {k: len(v) for k, v in rec.items()})
os.makedirs(D + "/raw", exist_ok=True)
json.dump(out, open(D + "/raw/ring_overture.json", "w"), ensure_ascii=False)
