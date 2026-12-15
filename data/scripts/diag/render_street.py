#!/usr/bin/env python3
"""Review picture of street data: data/review/street-<n>.png. Usage: render_street.py [cx cy half_m]. Grey roads, blue junction polygons, white bars = crossings
(orange outline = rule guess), red lines = kerbs (thick magenta = drops), yellow dots = street lights, green dots = trees, brown = buildings."""
import json, math, os, sys
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import Polygon as MP, Circle
D = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
cx, cy, h = [float(a) for a in sys.argv[1:4]] if len(sys.argv) > 3 else (800, 190, 150)
idx = json.load(open(D + "/chunks/index.json")); fig, ax = plt.subplots(figsize=(11, 11), dpi=100); sc = 11 * 72 / (2 * h)
for e in idx["tiles"]:
    if e["ix"] * 256 > cx + h + 30 or (e["ix"] + 1) * 256 < cx - h - 30 or e["iy"] * 256 > cy + h + 30 or (e["iy"] + 1) * 256 < cy - h - 30: continue
    T = json.load(open(f"{D}/chunks/{e['file']}"))
    for r in T["roads"]: ax.plot(*zip(*r["pts"]), color="#b9b9bd", lw=r["w"] * sc, solid_capstyle="butt", zorder=1)
    for r in T["sidewalks"]: ax.plot(*zip(*r["pts"]), color="#e4e0d6", lw=2 * sc, zorder=1)
    for b in T["buildings"]: ax.add_patch(MP(b["ring"], fc="#d5c4b0", ec="#7d7064", lw=0.5, zorder=2))
    for t in T.get("trees_v2") or []: ax.add_patch(Circle((t[0], t[1]), t[2], fc="#7fbf6f", alpha=0.35, ec="none", zorder=2))
    for j in T["junctions"]: ax.add_patch(MP(j["ring"], fc="#8fb4e8", alpha=0.45, ec="#3a6fbf", lw=0.6, zorder=3))
    for k in T["kerbs"]:
        ax.plot(*zip(*k["pts"]), color="#c0392b", lw=0.9, zorder=4)
        from shapely.geometry import LineString
        ls = LineString(k["pts"])
        for s0, s1, kind in k["drops"]:
            seg = [ls.interpolate(s).coords[0] for s in [s0 + (s1 - s0) * i / 6 for i in range(7)]]; ax.plot(*zip(*seg), color="#e91e90" if kind == "crossing" else "#8e24aa", lw=3, zorder=5)
    for c in T["crossings"]:
        a = math.radians(c["ang"]) + math.pi / 2; dx, dy = math.cos(a) * c["road_w"] / 2, math.sin(a) * c["road_w"] / 2
        ax.plot([c["x"] - dx, c["x"] + dx], [c["y"] - dy, c["y"] + dy], color="white", lw=5, zorder=6, solid_capstyle="butt")
        ax.plot([c["x"] - dx, c["x"] + dx], [c["y"] - dy, c["y"] + dy], color="#ff9800" if c["src"] == "rule" else "#2e7d32", lw=1, zorder=7)
    for l in T["lights"]: ax.plot([l["x"]], [l["y"]], "o", color="#ffd600" if l["arms"] == 1 else "#ff6d00", mec="k", mew=0.4, ms=5, zorder=8)
ax.set_xlim(cx - h, cx + h); ax.set_ylim(cy - h, cy + h); ax.set_aspect("equal")
ax.set_title(f"Street data, centre ({cx:.0f},{cy:.0f}). kerbs red, drops pink/purple, crossings white (orange = rule guess, green = OSM), lights yellow (orange = double arm), junctions blue")
out = D + "/review/street-1.png"; fig.savefig(out, bbox_inches="tight"); print(out)
