#!/usr/bin/env python3
"""Diagnostic picture of tree data against roads, sidewalks and footprints: data/review/trees-diagnosis-*.png.
Usage: render_tree_diag.py [cx cy half_m] ... default town centre. Red = tree centre on a car-road surface, orange = on a sidewalk,
green = other. Circle radius = crown radius from trees_v2. Placeholder trees of the game (src/world/mesher.ts) are NOT drawn."""
import glob, json, os, sys
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import Circle, Polygon as MPoly
from shapely.geometry import LineString, Point
D = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
CAR = {"motorway", "motorway_link", "trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link", "tertiary", "tertiary_link", "unclassified", "residential", "living_street", "service"}
args = [float(a) for a in sys.argv[1:]] or [850, 200, 260, 850, 200, 90]
views = [args[i:i + 3] for i in range(0, len(args), 3)]
idx = json.load(open(D + "/chunks/index.json"))
for n, (cx, cy, h) in enumerate(views):
    fig, ax = plt.subplots(figsize=(10, 10), dpi=110)
    roads, sws, trees = [], [], []
    for e in idx["tiles"]:
        b = [e["ix"] * 256, e["iy"] * 256, (e["ix"] + 1) * 256, (e["iy"] + 1) * 256]
        if b[2] < cx - h - 20 or b[0] > cx + h + 20 or b[3] < cy - h - 20 or b[1] > cy + h + 20: continue
        T = json.load(open(f"{D}/chunks/{e['file']}"))
        for bl in T["buildings"]: ax.add_patch(MPoly(bl["ring"], fc="#c9b9a8", ec="#7d7064", lw=0.6, zorder=2))
        roads += T["roads"]; sws += T["sidewalks"]; trees += T.get("trees_v2") or []
    for r in sws: ax.plot(*zip(*r["pts"]), color="#d9d4c8", lw=max(1, r["w"] * 110 * 72 / 25.4 / 20 / (2 * h) * 20), zorder=1, solid_capstyle="butt")
    car = []
    for r in roads:
        pts = r["pts"]; sc = 10 * 72 / (2 * h) * 0.9   # points per metre on this figure
        ax.plot(*zip(*pts), color="#8e8e92" if r["kind"] in CAR else "#c2a77a", lw=max(0.6, r["w"] * sc), zorder=1, solid_capstyle="butt")
        if r["kind"] in CAR: car.append(LineString(pts).buffer(r["w"] / 2))
    swg = [LineString(r["pts"]).buffer(r["w"] / 2) for r in sws]
    cnt = {"road": 0, "sidewalk": 0, "other": 0}
    for x, y, rad in trees:
        if abs(x - cx) > h or abs(y - cy) > h: continue
        p = Point(x, y)
        k = "road" if any(g.contains(p) for g in car) else "sidewalk" if any(g.contains(p) for g in swg) else "other"
        cnt[k] += 1
        ax.add_patch(Circle((x, y), rad, fc={"road": "#e03030", "sidewalk": "#f0a020", "other": "#3f9a3f"}[k], ec="none", alpha=0.45, zorder=3))
        ax.plot([x], [y], ".", color="k", ms=1.5, zorder=4)
    ax.set_xlim(cx - h, cx + h); ax.set_ylim(cy - h, cy + h); ax.set_aspect("equal")
    ax.set_title(f"Data trees (trees_v2) vs roads, sidewalks, footprints. centre ({cx:.0f},{cy:.0f}) half-width {h:.0f} m. red on road {cnt['road']}, orange on sidewalk {cnt['sidewalk']}, green other {cnt['other']}")
    out = f"{D}/review/trees-diagnosis-{n + 1}.png"; fig.savefig(out, bbox_inches="tight"); plt.close(fig); print(out, cnt)
