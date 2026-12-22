#!/usr/bin/env python3
"""Second reading of 6 random cells of the new batch, without any mark drawn.  obs_new_validate.py draw  -> review/observed-sheets/valn-N.png (40 m, 768 px)
obs_new_validate.py score  compares readings/validate_new.txt (`CELL KIND u v` per line, pixels of that picture: X zebra centre, B bump centre, P parking row centre, T tree crown centre)
with the records -> the key "new_cells" of observed/validation.json."""
import json, math, os, random, sys
from PIL import ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import obs_common as O
from obs_new_sheets_cells import CELLS
def xy(c): return tuple(int(v) for v in c[1:].split("_"))
def cells():
    good = [c for c in CELLS if O.crop(xy(c)[0] * 40, xy(c)[1] * 40, xy(c)[0] * 40 + 40, xy(c)[1] * 40 + 40)[1] > 0.9]
    return random.Random(20261223).sample(good, 6)
if sys.argv[1] == "draw":
    for n, c in enumerate(cells()):
        cx, cy = xy(c); im, _ = O.crop(cx * 40, cy * 40, cx * 40 + 40, cy * 40 + 40, 768); d = ImageDraw.Draw(im)
        for t in range(96, 768, 96):
            d.line([(t, 0), (t, 8)], fill=(255, 255, 0)); d.line([(0, t), (8, t)], fill=(255, 255, 0))
        d.text((2, 2), c, fill="white"); im.save(f"{O.SHEETS}/valn-{n}.png"); print(c)
else:
    marks = json.load(open(O.OBS + "/street_marks.json"))["marks"]; trees = json.load(open(O.OBS + "/trees.json"))["trees"]
    fresh = [l.split() for l in open(O.OBS + "/readings/validate_new.txt") if l.strip()]
    rep = {"cells": cells()}
    for kind, typ, lim in (("X", "crossing_zebra", 2.5), ("B", "speed_bump", 2.5), ("T", None, 2.5)):
        tot = [0, 0, 0]
        for c in rep["cells"]:
            cx, cy = xy(c); inside = lambda x, y: cx * 40 <= x < cx * 40 + 40 and cy * 40 <= y < cy * 40 + 40
            rec = [(t[0], t[1], t[2]) for t in trees if inside(t[0], t[1])] if kind == "T" else [(m["x"], m["y"], 0) for m in marks if m["type"] == typ and inside(m["x"], m["y"])]
            new = [(cx * 40 + float(u) * 40 / 768, cy * 40 + 40 - float(v) * 40 / 768) for q, k, u, v in fresh if q == c and k == kind]
            uf, ur = set(), set()
            for d_, i, j in sorted((math.hypot(a[0] - b[0], a[1] - b[1]), i, j) for i, a in enumerate(new) for j, b in enumerate(rec)):
                if d_ <= max(lim, 0.5 * rec[j][2]) and i not in uf and j not in ur: uf.add(i); ur.add(j)
            tot = [tot[0] + len(rec), tot[1] + len(new), tot[2] + len(ur)]
        rep[{"X": "zebra", "B": "speed_bump", "T": "trees"}[kind]] = {"recorded": tot[0], "read_again": tot[1], "agree": tot[2]}
    v = json.load(open(O.OBS + "/validation.json")); v["new_cells"] = rep; json.dump(v, open(O.OBS + "/validation.json", "w"), indent=1); print(json.dumps(rep))
