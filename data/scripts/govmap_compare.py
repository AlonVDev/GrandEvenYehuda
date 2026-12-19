#!/usr/bin/env python3
"""Compare GovMap parcels (parcel_all) and planning plots (retzefmigrashim) with our approximate plots and footprints, for a label fetched by govmap_identify.mjs.
Usage: govmap_compare.py <label> [--picture x0 y0 x1 y1]. Reads raw/govmap/api/identify_<label>.json; no network. Prints numbers; the picture goes to data/review/govmap-parcels-<label>.png."""
import collections, json, os, sys
import numpy as np
from pyproj import Transformer
from shapely import wkt
from shapely.geometry import Polygon
from shapely.ops import transform
D = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
label = sys.argv[1]; ident = json.load(open(f"{D}/raw/govmap/api/identify_{label}.json"))
O = json.load(open(D + "/config/params.json"))["origin"]
tm = f"+proj=tmerc +lat_0={O['lat']} +lon_0={O['lon']} +k=1 +x_0=0 +y_0=0 +datum=WGS84 +units=m"
i2l = Transformer.from_crs("EPSG:2039", tm, always_xy=True); tf = lambda g: transform(lambda x, y, z=None: i2l.transform(x, y), g)
bld, plots = {}, {}
for e in json.load(open(D + "/chunks/index.json"))["tiles"]:
    T = json.load(open(f"{D}/chunks/{e['file']}"))
    for b in T["buildings"]: bld[b["id"]] = (Polygon(b["ring"]), b)
    for p in T["plots"]: plots[p["id"]] = Polygon(p["ring"], p.get("holes") or []).buffer(0)
parc, ret = {}, {}; per_b = {}
for r in ident:
    if "err" in r: continue
    for key, store in (("parcel_all", parc), ("retzefmigrashim", ret)):
        for e in r.get(key, []):
            if e["geom"]: store[e["objectId"]] = (tf(wkt.loads(e["geom"])), e["fields"])
    per_b[r["id"]] = ([e["objectId"] for e in r.get("parcel_all", [])], [e["objectId"] for e in r.get("retzefmigrashim", [])])
print("buildings queried", len(per_b), "| unique parcels", len(parc), "| unique planning plots", len(ret))
# 1. does the parcel contain the building? shift between cadastre and OSM
inside = []; ratio = []; iou = []; cnt = collections.Counter(); sh = []
for bid, (pp, rp) in per_b.items():
    if not pp: cnt["no parcel"] += 1; continue
    P = parc[pp[0]][0]; B = bld[bid][0]; plot = plots.get(bid)
    inside.append(P.intersection(B).area / B.area)
    cnt["buildings on parcels shared with other buildings"] += sum(1 for o, (q, _) in per_b.items() if o != bid and q and q[0] == pp[0]) > 0
    if plot is not None:
        ratio.append(plot.area / P.area); iou.append(plot.intersection(P).area / plot.union(P).area)
print("share of the footprint inside its parcel: median %.2f, p10 %.2f; buildings mostly (>=90%%) inside: %d of %d" % (np.median(inside), np.percentile(inside, 10), sum(1 for v in inside if v >= .9), len(inside)))
print("our plot / parcel area: median %.2f (p10 %.2f, p90 %.2f); IoU our plot vs parcel: median %.2f (p10 %.2f, p90 %.2f)" % (np.median(ratio), np.percentile(ratio, 10), np.percentile(ratio, 90), np.median(iou), np.percentile(iou, 10), np.percentile(iou, 90)))
print(dict(cnt))
# 2. parcel sizes and planning plot attributes
areas = [g.area for g, _ in parc.values()]; legal = [f.get("שטח רשום (מ\"ר)") for _, f in parc.values()]
print("parcel area from geometry m2: median %.0f p10 %.0f p90 %.0f; legal_area given for %d" % (np.median(areas), np.percentile(areas, 10), np.percentile(areas, 90), sum(1 for v in legal if v)))
print("planning plot attribute names:", sorted({k for _, f in ret.values() for k in f})[:30])
units = collections.Counter(); 
for oid, (g, f) in ret.items(): units[(f.get("תיאור יעוד") or f.get("targumyeud") or f.get("תרגום יעוד"), f.get("יח\"ד") if f.get("יח\"ד") is not None else f.get("ydiur"))] += 1
print("plot use / dwelling units:", units.most_common(12))
json.dump({"parcels": {k: {"geom": g.wkt, "fields": f} for k, (g, f) in parc.items()}, "plots": {k: {"geom": g.wkt, "fields": f} for k, (g, f) in ret.items()}, "per_building": per_b}, open(f"{D}/raw/govmap/api/compare_{label}.json", "w"))
if "--picture" in sys.argv:
    import matplotlib; matplotlib.use("Agg"); import matplotlib.pyplot as plt
    from matplotlib.patches import Polygon as MP
    a = sys.argv.index("--picture"); x0, y0, x1, y1 = [float(v) for v in sys.argv[a + 1:a + 5]]
    fig, ax = plt.subplots(figsize=(13, 13), dpi=90)
    for g, f in ret.values():
        for pg in ([g] if g.geom_type == "Polygon" else g.geoms): ax.add_patch(MP(list(pg.exterior.coords), fc="#e8f5e9", ec="#2e7d32", lw=0.6, alpha=0.5))
    for g, f in parc.values():
        for pg in ([g] if g.geom_type == "Polygon" else g.geoms): ax.add_patch(MP(list(pg.exterior.coords), fc="none", ec="#d50000", lw=1.6))
    for p in plots.values():
        if p.centroid.x > x0 and p.centroid.x < x1 and p.centroid.y > y0 and p.centroid.y < y1 and p.geom_type == "Polygon": ax.plot(*p.exterior.xy, color="#1565c0", lw=0.7, ls="--")
    for b, _ in bld.values():
        if x0 < b.centroid.x < x1 and y0 < b.centroid.y < y1: ax.add_patch(MP(list(b.exterior.coords), fc="#9e9e9e", ec="k", lw=0.5))
    ax.set_xlim(x0, x1); ax.set_ylim(y0, y1); ax.set_aspect("equal")
    ax.set_title("red = GovMap parcels (cadastre, parcel_all); green = planning plots (retzefmigrashim); blue dashed = our approximate plots; grey = our footprints")
    out = f"{D}/review/govmap-parcels-{label}.png"; fig.savefig(out, bbox_inches="tight"); print(out)
