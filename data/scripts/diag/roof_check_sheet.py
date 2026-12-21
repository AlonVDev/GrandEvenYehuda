#!/usr/bin/env python3
"""Contact sheet of 20 aerial-roofed buildings outside the pilot box, spread over the captured area, WITHOUT the program's answers: data/review/roof-check-20.png.
The answers go to raw/govmap/roof_check_answers.json so they can be compared after judging by eye. Read-only."""
import glob, json, os, random, sys
import numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)) + "/..")
import roof_from_aerial as R
import tilelib as L
B = []
for f in glob.glob(L.CH + "/c_*.json"):
    for b in json.load(open(f))["buildings"]:
        if b.get("roof_src") != "govmap": continue
        c = np.mean(b["ring"], axis=0)
        if R.BOX[0] <= c[0] <= R.BOX[2] and R.BOX[1] <= c[1] <= R.BOX[3]: continue
        B.append((b["id"], float(c[0]), float(c[1]), b))
SEED = int(sys.argv[1]) if len(sys.argv) > 1 else 7
PREV = {a["id"] for a in json.load(open(L.D + "/raw/govmap/roof_check_answers.json"))} if SEED != 7 and os.path.exists(L.D + "/raw/govmap/roof_check_answers.json") else set()
B = [t for t in B if t[0] not in PREV]
B.sort(); rnd = random.Random(SEED); rnd.shuffle(B); picked = []
for gap in (120, 60, 0):                           # spread: far apart first
    for t in B:
        if len(picked) < 20 and t not in picked and all((t[1] - p[1]) ** 2 + (t[2] - p[2]) ** 2 > gap ** 2 for p in picked): picked.append(t)
S = 360; sheet = Image.new("RGB", (5 * S, 4 * S), "white"); ans = []
for n, (bid, x, y, b) in enumerate(picked):
    img, cov, tx0, ty0 = R.mosaic_for(R.Polygon(b["ring"]))
    pts = R.poly_px(R.translate(R.Polygon(b["ring"]), *R.SHIFT), tx0, ty0)
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]; cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2; h = max(max(xs) - min(xs), max(ys) - min(ys)) / 2 + 25
    crop = Image.fromarray(img).crop((int(cx - h), int(cy - h), int(cx + h), int(cy + h))).resize((S, S), Image.LANCZOS); k = S / (2 * h)
    d = ImageDraw.Draw(crop); q = [((px - (cx - h)) * k, (py - (cy - h)) * k) for px, py in pts]; d.line(q + [q[0]], fill=(0, 255, 255), width=1)
    d.rectangle([0, 0, 40, 24], fill="white"); d.text((8, 6), str(n + 1), fill="black"); sheet.paste(crop, ((n % 5) * S, (n // 5) * S))
    ans.append({"n": n + 1, "id": bid, "form": b["aerial"]["form"], "conf": b["aerial"]["conf"], "color": b.get("roof_color")})
json.dump(ans, open(L.D + "/raw/govmap/roof_check_answers.json", "w"))
sheet.save(L.D + "/review/roof-check-20.png"); print(len(picked), "buildings ->", L.D + "/review/roof-check-20.png")
