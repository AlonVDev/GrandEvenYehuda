#!/usr/bin/env python3
"""Review picture of plot outlines: data/review/plots-<n>.png. Usage: render_plots.py [cx cy half_m]. Edge colours: street red, side blue, back green."""
import json, os, sys
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import Polygon as MP
D = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
cx, cy, h = [float(a) for a in sys.argv[1:4]] if len(sys.argv) > 3 else (800, 170, 170)
idx = json.load(open(D + "/chunks/index.json")); fig, ax = plt.subplots(figsize=(11, 11), dpi=100)
COL = {"street": "#d62728", "side": "#1f77b4", "back": "#2ca02c"}
for e in idx["tiles"]:
    if e["ix"] * 256 > cx + h + 30 or (e["ix"] + 1) * 256 < cx - h - 30 or e["iy"] * 256 > cy + h + 30 or (e["iy"] + 1) * 256 < cy - h - 30: continue
    T = json.load(open(f"{D}/chunks/{e['file']}"))
    for r in T["roads"]: ax.plot(*zip(*r["pts"]), color="#8e8e92", lw=r["w"] * 0.9 * 72 * 11 / (2 * h) / 1.0 * 0.12 * 8, solid_capstyle="butt", zorder=1)
    for r in T["sidewalks"]: ax.plot(*zip(*r["pts"]), color="#d9d4c8", lw=max(1, r["w"] * 11 * 72 / (2 * h)), zorder=1, solid_capstyle="butt")
    for o in T.get("bus_stops", []): ax.plot([o["x"]], [o["y"]], "*", color="#ff6f00", ms=18, zorder=8)
    for o in T.get("lights", []): ax.plot([o["x"]], [o["y"]], "o", color="#ffd600", mec="k", ms=7, zorder=8)
    for o in T.get("poles", []): ax.plot([o["x"]], [o["y"]], "^", color="#6d4c41", ms=9, mec="k", zorder=8)
    for o in T.get("poles", []):
        for q in T.get("poles", []):
            if q["line"] == o["line"] and q["seq"] == o["seq"] + 1: ax.plot([o["x"], q["x"]], [o["y"], q["y"]], color="#6d4c41", lw=0.8, zorder=7)
    for o in T.get("bollards", []): ax.plot([o["x"]], [o["y"]], "s", color="#000", ms=3, zorder=8)
    for b in T["buildings"]: ax.add_patch(MP(b["ring"], fc="#c9b9a8", ec="#5d5248", lw=0.7, zorder=3))
    for p in T.get("plots", []):
        ax.add_patch(MP(p["ring"], fc="none", ec="#999", lw=0.3, zorder=2))
        r = p["ring"]
        for i, t in enumerate(p["edges"]):
            a, b = r[i], r[(i + 1) % len(r)]; ax.plot([a[0], b[0]], [a[1], b[1]], color=COL[t], lw=1.6, zorder=4)
ax.set_xlim(cx - h, cx + h); ax.set_ylim(cy - h, cy + h); ax.set_aspect("equal"); ax.set_title(f"Plot outlines, centre ({cx:.0f},{cy:.0f}). red = street edge, blue = side, green = back; star = bus stop, yellow = light, black = bollard")
out = D + "/review/" + (os.environ.get("PLOT_OUT") or "plots-1.png"); fig.savefig(out, bbox_inches="tight"); print(out)
