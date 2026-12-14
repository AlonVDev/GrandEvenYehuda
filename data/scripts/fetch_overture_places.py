#!/usr/bin/env python3
"""Fetch Overture Maps places for the town box into raw/overture_places.json (anonymous S3, pyarrow only).
Release is pinned below; data (c) Overture Maps Foundation, places CDLA-Permissive-2.0 (see docs/sources.md)."""
import json, os, sys
import pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.fs as fs
RELEASE = "2026-11-18.0"
S, W, N, E = 32.2370, 34.8590, 32.2985, 34.9030      # same box as fetch_osm.sh
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
s3 = fs.S3FileSystem(anonymous=True, region="us-west-2")
d = ds.dataset(f"overturemaps-us-west-2/release/{RELEASE}/theme=places/type=place", filesystem=s3, format="parquet")
f = ((pc.field("bbox", "xmin") >= W) & (pc.field("bbox", "xmax") <= E) & (pc.field("bbox", "ymin") >= S) & (pc.field("bbox", "ymax") <= N))
t = d.to_table(filter=f, columns=["id", "confidence", "names", "basic_category", "taxonomy", "brand", "operating_status", "sources", "bbox"])
rows = []
for r in t.to_pylist():
    nm = r["names"] or {}
    tx = r["taxonomy"] or {}
    rows.append({"id": r["id"], "lon": (r["bbox"]["xmin"] + r["bbox"]["xmax"]) / 2, "lat": (r["bbox"]["ymin"] + r["bbox"]["ymax"]) / 2,
                 "conf": r["confidence"], "name": nm.get("primary"), "common": nm.get("common"), "cat": r["basic_category"],
                 "tax": tx.get("primary") if isinstance(tx, dict) else None, "tax_h": tx.get("hierarchy") if isinstance(tx, dict) else None,
                 "brand": ((r["brand"] or {}).get("names") or {}).get("primary") if r["brand"] else None,
                 "brand_common": ((r["brand"] or {}).get("names") or {}).get("common") if r["brand"] else None, "rules": nm.get("rules"),
                 "status": r["operating_status"], "src": sorted({s.get("dataset") for s in (r["sources"] or [])})})
os.makedirs(D + "/raw", exist_ok=True)
json.dump({"release": RELEASE, "places": rows}, open(D + "/raw/overture_places.json", "w"), ensure_ascii=False)
print(len(rows), "places, release", RELEASE)
