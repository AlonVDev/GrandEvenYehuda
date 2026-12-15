#!/usr/bin/env python3
"""Fetch Overture base land_cover (ESA WorldCover 2021, CC BY 4.0, 10 m) for the play area box into raw/landcover.json (gitignored). Release pinned as in fetch_overture_places.py."""
import json, os
import pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.fs as fs
from shapely import wkb
RELEASE = "2026-11-18.0"; D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
s3 = fs.S3FileSystem(anonymous=True, region="us-west-2")
d = ds.dataset(f"overturemaps-us-west-2/release/{RELEASE}/theme=base/type=land_cover", filesystem=s3, format="parquet")
f = (pc.field("bbox", "xmin") <= 34.915) & (pc.field("bbox", "xmax") >= 34.845) & (pc.field("bbox", "ymin") <= 32.31) & (pc.field("bbox", "ymax") >= 32.225)
rows = [{"id": r["id"], "subtype": r["subtype"], "wkt": wkb.loads(r["geometry"]).wkt} for r in d.to_table(filter=f, columns=["id", "subtype", "geometry"]).to_pylist()]
json.dump({"release": RELEASE, "source": "ESA WorldCover 2021 via Overture", "polys": rows}, open(D + "/raw/landcover.json", "w"))
print(len(rows), "land cover polygons")
