#!/usr/bin/env python3
"""Sheets for the road cells the surveyor listed as never read (observed/faults.json f2): main-road cells first, then roundabout cells, then the rest.
  obs_new_sheets.py marks   -> review/observed-sheets/new-NN.png: 4 cells per sheet, 44 m at 512 px (cell + 2 m margin), rulers in cell pixels
  obs_new_sheets.py trees   -> review/observed-sheets/newt-NN.png: 9 cells per sheet, 40 m at 384 px, automatic detections numbered (record with obs_tree_add.py)"""
import json, os, sys
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import obs_common as O
F = json.load(open(O.OBS + "/faults.json"))["faults"]
main, other = F[1]["cells_main_roads"], F[1]["cells_other"]
rb = [c for r in F[0]["roundabouts"] for c in r["cell"].split(", ")]
CELLS = main + [c for c in other if c in rb] + [c for c in other if c not in rb]
def xy(c): return tuple(int(v) for v in c[1:].split("_"))
def sheet(path, ims, cols, step):
    s = Image.new("RGB", (cols * step, ((len(ims) - 1) // cols + 1) * step), (255, 0, 255))
    for i, im in enumerate(ims): s.paste(im, ((i % cols) * step, (i // cols) * step))
    s.save(path)
if sys.argv[1] == "marks":
    index = []
    for s in range(0, len(CELLS), 4):
        ims = []
        for c in CELLS[s:s + 4]:
            cx, cy = xy(c); im, _ = O.crop(cx * 40 - 2, cy * 40 - 2, cx * 40 + 42, cy * 40 + 42, 512)
            t = Image.new("RGB", (532, 532), "black"); t.paste(im, (20, 20)); d = ImageDraw.Draw(t)
            for v in range(0, 512, 64):
                d.line([(20 + v, 14), (20 + v, 20)], fill="yellow"); d.text((22 + v, 5), str(v), fill="yellow")
                d.line([(14, 20 + v), (20, 20 + v)], fill="yellow"); d.text((0, 22 + v), str(v), fill="yellow")
            d.rectangle([450, 0, 531, 13], fill="black"); d.text((452, 2), c, fill="white"); ims.append(t)
        n = f"new-{s // 4 + 1:02d}"; sheet(f"{O.SHEETS}/{n}.png", ims, 2, 536); index.append({"sheet": n + ".png", "cells": CELLS[s:s + 4]})
    json.dump(index, open(f"{O.SHEETS}/new.json", "w"))
else:
    index = []
    for s in range(0, len(CELLS), 9):
        ims = []
        for c in CELLS[s:s + 9]:
            cx, cy = xy(c); im, _ = O.crop(cx * 40, cy * 40, cx * 40 + 40, cy * 40 + 40, 384); d = ImageDraw.Draw(im); k = 9.6
            f = f"{O.L.D}/review/observed-trees/{c}.json"
            for n, (x, y, dm, t) in enumerate(json.load(open(f)) if os.path.exists(f) else []):
                px, py, r = (x - cx * 40) * k, (cy * 40 + 40 - y) * k, dm / 2 * k
                d.ellipse([px - r, py - r, px + r, py + r], outline=(0, 255, 255)); d.text((px - 4, py - 5), str(n + 1), fill=(255, 255, 0))
            d.rectangle([0, 0, 62, 13], fill="black"); d.text((2, 1), c, fill="white"); ims.append(im)
        n = f"newt-{s // 9 + 1:02d}"; sheet(f"{O.SHEETS}/{n}.png", ims, 3, 387); index.append({"sheet": n + ".png", "cells": CELLS[s:s + 9], "cols": 3, "size": 384})
    json.dump(index, open(f"{O.SHEETS}/newt.json", "w"))
print(len(CELLS), "cells on", len(index), "sheets")
