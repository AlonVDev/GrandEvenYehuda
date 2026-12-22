#!/usr/bin/env python3
"""Before/after review picture of the aerial roof step on the pilot area: data/review/roofs-pilot-before-after.png. Usage: render_roofs.py <chunks_before_dir>
Left: aerial; middle: footprints filled with the roof form letter and colour BEFORE (rule defaults); right: AFTER (GovMap-derived where applied, thick outline = changed)."""
import glob, json, os, sys
import numpy as np
import matplotlib; matplotlib.use("Agg"); import matplotlib.pyplot as plt
from matplotlib.patches import Polygon as MP
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)) + "/..")
import roof_from_aerial as R
from PIL import Image
D = R.L.D; before_dir = sys.argv[1]
img, cov, tx0, ty0 = R.load_mosaic()
def load(d):
    out = {}
    for f in glob.glob(d + "/c_*.json"):
        for b in json.load(open(f))["buildings"]: out[b["id"]] = b
    return out
bef, aft = load(before_dir), load(D + "/chunks")
fig, axs = plt.subplots(1, 3, figsize=(30, 10), dpi=80)
(lo1, la1), (lo2, la2) = R.loc2ll.transform(R.BOX[0], R.BOX[1]), R.loc2ll.transform(R.BOX[2], R.BOX[3])
(xa, yb), (xb, ya) = R.px(lo1, la1), R.px(lo2, la2)
for ax in axs: ax.imshow(img); ax.set_xlim(xa - tx0 * 256, xb - tx0 * 256); ax.set_ylim(yb - ty0 * 256, ya - ty0 * 256); ax.axis("off")
n = 0
for bid, b in aft.items():
    if "aerial" not in b: continue
    pts = R.poly_px(R.translate(R.Polygon(b["ring"]), *R.SHIFT), tx0, ty0); bb = bef[bid]
    for ax, src, ttl in ((axs[1], bb, "before"), (axs[2], b, "after")):
        col = src.get("roof_color") or ("#CFCAC0" if src["roof"] == "flat" else "#B5523B"); ch = {"flat": "F", "hipped": "H", "gabled": "G"}.get(src["roof"], "?")
        ch_ = src.get("roof_src") == "govmap"
        ax.add_patch(MP(pts, fc=col, alpha=0.75, ec="#00e5ff" if ch_ else "k", lw=2.2 if ch_ else 0.6))
        c = np.mean(pts, axis=0); ax.text(c[0], c[1], ch, ha="center", va="center", fontsize=11, color="k", weight="bold")
    n += 1
axs[0].set_title("GovMap orthophoto 2026-11-11 (Survey of Israel), pilot area"); axs[1].set_title("BEFORE: rule defaults (letter = form F flat H hipped G gable)"); axs[2].set_title("AFTER: aerial-derived where confident (cyan outline), else rule")
out = D + "/review/roofs-pilot-before-after.png"; fig.savefig(out, bbox_inches="tight"); print(out, n)
