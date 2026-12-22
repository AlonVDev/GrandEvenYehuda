#!/usr/bin/env python3
"""Independent re-reading of by-eye work, and its score. No network.
  obs_validate.py trees            draw 6 random corrected cells without any mark (review/observed-sheets/val-trees-<n>.png, 768 px, ticks every 96 px)
  obs_validate.py zebras           draw 40 spots with no mark: 30 recorded zebras and 10 road spots with none, shuffled (val-zebra-<n>.png); the key is not shown
  obs_validate.py score            compare readings/validate_trees.txt and validate_zebra.txt with the records -> observed/validation.json
Fresh readings: trees: `CELL x,y x,y ...` (crown centres in crop pixels). zebra: `N 1` (a zebra crosses the centre box) or `N 0`."""
import json, math, os, random, sys
import numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import obs_common as O
S = 768; SEED = 20261222
trees = json.load(open(O.OBS + "/trees.json"))["trees"]
def tree_cells():
    cells = sorted(set(open(O.OBS + "/readings/tree_cells_done.txt").read().split()))
    n = {}
    for x, y, *_ in trees: k = f"c{math.floor(x / 40)}_{math.floor(y / 40)}"; n[k] = n.get(k, 0) + 1
    return random.Random(SEED).sample([c for c in cells if n.get(c, 0) >= 3], 6)
def zebra_spots():
    marks = json.load(open(O.OBS + "/street_marks.json"))["marks"]; z = [m for m in marks if m["type"] == "crossing_zebra"]; rnd = random.Random(SEED)
    spots = [(m["x"], m["y"], 1) for m in rnd.sample(z, 30)]
    done = set(open(O.OBS + "/readings/cells_done.txt").read().split()); pts = []
    for r in O.roads(O.CAR - {"service"}):
        for x, y in r["pts"]:
            x, y = x + O.R.SHIFT[0], y + O.R.SHIFT[1]
            if f"c{math.floor(x / 40)}_{math.floor(y / 40)}" in done and all(math.hypot(x - m["x"], y - m["y"]) > 20 for m in z): pts.append((x, y))
    spots += [(x, y, 0) for x, y in rnd.sample(sorted(pts), 10)]; rnd.shuffle(spots); return spots
mode = sys.argv[1]
if mode == "trees":
    for n, c in enumerate(tree_cells()):
        cx, cy = (int(v) for v in c[1:].split("_")); im, _ = O.crop(cx * 40, cy * 40, cx * 40 + 40, cy * 40 + 40, S); d = ImageDraw.Draw(im)
        for t in range(96, S, 96):
            for seg in ([(t, 0), (t, 8)], [(0, t), (8, t)]): d.line(seg, fill=(255, 255, 0))
        d.rectangle([0, 0, 62, 13], fill="black"); d.text((2, 1), c, fill="white"); im.save(f"{O.SHEETS}/val-trees-{n}.png"); print(c)
elif mode == "zebras":
    spots = zebra_spots(); tiles = []
    for i, (x, y, _) in enumerate(spots):
        im, _c = O.crop(x - 8, y - 8, x + 8, y + 8, 256); d = ImageDraw.Draw(im); d.rectangle([64, 64, 192, 192], outline=(255, 255, 0)); d.rectangle([0, 0, 20, 13], fill="black"); d.text((2, 1), str(i + 1), fill="white"); tiles.append(im)
    for s in range(2):
        sheet = Image.new("RGB", (5 * 259, 4 * 259), (255, 0, 255))
        for i, t in enumerate(tiles[s * 20:s * 20 + 20]): sheet.paste(t, ((i % 5) * 259, (i // 5) * 259))
        sheet.save(f"{O.SHEETS}/val-zebra-{s}.png")
else:
    rep = {}
    f = O.OBS + "/readings/validate_trees.txt"
    if os.path.exists(f):
        tot = [0, 0, 0]; per = {}
        for ln in open(f):
            p = ln.split()
            if not p: continue
            c = p[0]; cx, cy = (int(v) for v in c[1:].split("_"))
            fresh = [(cx * 40 + float(a) * 40 / S, cy * 40 + 40 - float(b) * 40 / S) for a, b in (q.split(",") for q in p[1:])]
            rec = [t for t in trees if f"c{math.floor(t[0] / 40)}_{math.floor(t[1] / 40)}" == c]
            used_f, used_r = set(), set()
            for d_, i, j in sorted((math.hypot(a[0] - b[0], a[1] - b[1]), i, j) for i, a in enumerate(fresh) for j, b in enumerate(rec)):
                lim = max(2.5, 0.5 * rec[j][2])
                if d_ <= lim and i not in used_f and j not in used_r: used_f.add(i); used_r.add(j)
            per[c] = {"recorded": len(rec), "fresh": len(fresh), "agree": len(used_r)}; tot = [tot[0] + len(rec), tot[1] + len(fresh), tot[2] + len(used_r)]
        rep["trees"] = {"cells": per, "recorded": tot[0], "fresh": tot[1], "agree": tot[2], "share_of_records_found_again": round(tot[2] / tot[0], 2), "share_of_fresh_trees_on_record": round(tot[2] / tot[1], 2)}
    f = O.OBS + "/readings/validate_zebra.txt"
    if os.path.exists(f):
        spots = zebra_spots(); ans = {int(a): int(b) for a, b in (l.split() for l in open(f) if l.strip())}
        yes = [i for i, s in enumerate(spots) if s[2]]; no = [i for i, s in enumerate(spots) if not s[2]]
        rep["zebra"] = {"recorded_zebras": len(yes), "seen_again": sum(ans[i + 1] for i in yes), "spots_without": len(no), "seen_on_those": sum(ans[i + 1] for i in no)}
    json.dump(rep, open(O.OBS + "/validation.json", "w"), indent=1); print(json.dumps(rep))
