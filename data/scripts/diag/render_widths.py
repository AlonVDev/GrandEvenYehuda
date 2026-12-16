#!/usr/bin/env python3
"""Review picture of street widths on the council street (pilot aerial underneath): data/review/street-widths-council.png. Asphalt = carriageway (grey) + parking strips (orange), sidewalks (blue), kerbs (red), buildings (outline)."""
import glob, json, os, sys
import numpy as np
import matplotlib; matplotlib.use("Agg"); import matplotlib.pyplot as plt
from matplotlib.patches import Polygon as MP
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)) + "/..")
import roof_from_aerial as R
import tilelib as L
from shapely.affinity import translate
from shapely.geometry import LineString, Polygon
img, cov, tx0, ty0 = R.load_mosaic(); D = L.D
fig, ax = plt.subplots(figsize=(14, 14), dpi=90); ax.imshow(img)
def P(coords): return R.poly_px(Polygon(list(coords) + [coords[0]] if False else Polygon(coords).buffer(0)), tx0, ty0)
def px_line(pts):
    ls = translate(LineString(pts), *R.SHIFT); lon, lat = R.loc2ll.transform(*np.array(ls.coords).T); X, Y = R.px(np.array(lon), np.array(lat)); return X - tx0 * 256, Y - ty0 * 256
def poly_xy(g):
    g = translate(g, *R.SHIFT); out = []
    for pg in ([g] if g.geom_type == "Polygon" else list(g.geoms)):
        lon, lat = R.loc2ll.transform(*np.array(pg.exterior.coords).T); X, Y = R.px(np.array(lon), np.array(lat)); out.append(list(zip(X - tx0 * 256, Y - ty0 * 256)))
    return out
idx = json.load(open(D + "/chunks/index.json")); n = 0
for e in idx["tiles"]:
    if e["ix"] not in range(2, 5) or e["iy"] not in range(-1, 2): continue
    T = json.load(open(f"{D}/chunks/{e['file']}"))
    for r in T["roads"]:
        if r["kind"] not in L.__dict__.get("CARK", {"residential", "tertiary", "secondary", "primary", "service", "living_street", "unclassified"}): continue
        base = LineString(r["pts"]).buffer(r["w"] / 2); full = L.asphalt(r)
        for pg in poly_xy(full): ax.add_patch(MP(pg, fc="#ff9800", alpha=0.35, ec="none"))
        for pg in poly_xy(base): ax.add_patch(MP(pg, fc="#9e9e9e", alpha=0.25, ec="none"))
    for s in T["sidewalks"]:
        X, Y = px_line(s["pts"]); ax.plot(X, Y, color="#2979ff", lw=s["w"] / R.MPP / 1.0 * 72 / 90 * 0.9, alpha=0.5, solid_capstyle="butt")
    for k in T.get("kerbs", []):
        X, Y = px_line(k["pts"]); ax.plot(X, Y, color="#d50000", lw=0.8)
    for b in T["buildings"]:
        for pg in poly_xy(Polygon(b["ring"])): ax.add_patch(MP(pg, fc="none", ec="#ffeb3b", lw=0.8))
(lo1, la1), (lo2, la2) = R.loc2ll.transform(R.BOX[0], R.BOX[1]), R.loc2ll.transform(R.BOX[2], R.BOX[3]); (xa, yb), (xb, ya) = R.px(lo1, la1), R.px(lo2, la2)
ax.set_xlim(xa - tx0 * 256, xb - tx0 * 256); ax.set_ylim(yb - ty0 * 256, ya - ty0 * 256); ax.axis("off")
ax.set_title("Street widths, council street: grey = carriageway, orange = parking, blue = sidewalks, red = kerbs, yellow = buildings (GovMap orthophoto 2026, Survey of Israel)")
out = D + "/review/street-widths-council.png"; fig.savefig(out, bbox_inches="tight"); print(out)
