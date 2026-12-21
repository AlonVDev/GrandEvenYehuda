#!/usr/bin/env python3
"""Contact sheets for reading roofs by eye: one north-up crop per building from the captured orthophoto tiles with our outline thin cyan and a number.
Usage: roof_sheets.py <label> [--ids id,id,...] [--n COUNT] [--seed S] [--all] ; writes data/review/roof-sheets/<label>-NN.png (25 per sheet, not committed) and
<label>.json (sheet, number -> building id). Buildings without complete imagery are left out. Read-only, no network."""
import glob, json, os, random, sys
import numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)) + "/..")
import roof_from_aerial as R
import tilelib as L
COLS, ROWS, S = 5, 5, 360
def arg(k, d=None): return sys.argv[sys.argv.index(k) + 1] if k in sys.argv else d
label = sys.argv[1]; B = {}
for f in sorted(glob.glob(L.CH + "/c_*.json")):
    for b in json.load(open(f))["buildings"]: B[b["id"]] = b
if arg("--ids"): ids = arg("--ids").split(",")
else:
    ids = sorted(B, key=lambda i: (round(np.mean(B[i]["ring"], axis=0)[1] / 150), np.mean(B[i]["ring"], axis=0)[0]))   # neighbours together, south to north
    if "--all" not in sys.argv: random.Random(int(arg("--seed", "3"))).shuffle(ids)
    if arg("--skip"): done = set(json.load(open(arg("--skip")))); ids = [i for i in ids if i not in done]
n = int(arg("--n", "0")) or len(ids)
out = L.D + "/review/roof-sheets"; os.makedirs(out, exist_ok=True); items = []
for bid in ids:
    if len(items) >= n: break
    b = B.get(bid); mos = b and R.mosaic_for(R.Polygon(b["ring"]))
    if not mos: continue
    img, cov, tx0, ty0 = mos
    pts = R.poly_px(R.translate(R.Polygon(b["ring"]), *R.SHIFT), tx0, ty0); xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2; h = max(max(xs) - min(xs), max(ys) - min(ys)) / 2 + 3.0 / R.MPP
    crop = Image.fromarray(img).crop((int(cx - h), int(cy - h), int(cx + h), int(cy + h))).resize((S, S), Image.LANCZOS); k = S / (2 * h)
    d = ImageDraw.Draw(crop); q = [((px - (cx - h)) * k, (py - (cy - h)) * k) for px, py in pts]; d.line(q + [q[0]], fill=(0, 255, 255), width=1)
    items.append((bid, crop))
index = []
for s in range(0, len(items), COLS * ROWS):
    sheet = Image.new("RGB", (COLS * S, ROWS * S), "white"); part = items[s:s + COLS * ROWS]
    for n_, (bid, crop) in enumerate(part):
        d = ImageDraw.Draw(crop); d.rectangle([0, 0, 34, 20], fill="white"); d.text((6, 4), str(n_ + 1), fill="black"); sheet.paste(crop, ((n_ % COLS) * S, (n_ // COLS) * S))
    name = f"{label}-{s // (COLS * ROWS) + 1:02d}.png"; sheet.save(f"{out}/{name}"); index.append({"sheet": name, "ids": [bid for bid, _ in part]})
json.dump(index, open(f"{out}/{label}.json", "w"))
print(len(items), "buildings on", len(index), "sheets in", out)
