#!/usr/bin/env python3
"""Contact sheets of the roads for reading street markings by eye. Cells are a fixed 40 m grid (local aerial frame); a cell is used when a car road (moved onto the image) runs through it
and it has imagery. Each crop is the cell plus 2 m margin (44 m) at 384 px, north up, ticks every 48 px. Cell label cX_Y is stable, so reading is resumable: cells already in
observed/readings/cells_done.txt are skipped. Usage: obs_road_sheets.py <label> [--main] ; writes review/observed-sheets/<label>-NN.png (16 per sheet, not committed) and <label>.json."""
import json, math, os, sys
from PIL import Image, ImageDraw
from shapely.geometry import LineString
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import obs_common as O
CELL, M, S = 40.0, 2.0, 384
label = sys.argv[1]; main = "--main" in sys.argv
done = set(open(O.OBS + "/readings/cells_done.txt").read().split()) if os.path.exists(O.OBS + "/readings/cells_done.txt") else set()
cells = {}
for r in O.roads(O.MAIN if main else O.CAR):
    ls = LineString([(x + O.R.SHIFT[0], y + O.R.SHIFT[1]) for x, y in r["pts"]])
    for i in range(int(ls.length // 3) + 1):
        p = ls.interpolate(i * 3); c = (math.floor(p.x / CELL), math.floor(p.y / CELL)); pri = 0 if r["kind"] in O.MAIN else (2 if r["kind"] == "service" else 1)
        n, q = cells.get(c, (0, 9)); cells[c] = (n + 1, min(q, pri))
items = []
# main streets first, then by 160 m block so neighbours share a sheet; a cell with only a few metres of road is left out (its neighbours' margins show it)
for c in sorted(cells, key=lambda c: (cells[c][1], c[1] // 4, c[0] // 4, c[1], c[0])):
    name = f"c{c[0]}_{c[1]}"
    if name in done or cells[c][0] < 3: continue
    im, cov = O.crop(c[0] * CELL - M, c[1] * CELL - M, (c[0] + 1) * CELL + M, (c[1] + 1) * CELL + M, S)
    if cov < 0.97: continue
    d = ImageDraw.Draw(im)
    for t in range(48, S, 48):
        for seg in ([(t, 0), (t, 6)], [(t, S - 7), (t, S)], [(0, t), (6, t)], [(S - 7, t), (S, t)]): d.line(seg, fill=(255, 255, 0), width=1)
    d.rectangle([0, 0, 62, 13], fill="black"); d.text((2, 1), name, fill="white"); items.append((name, im))
index = []
for s in range(0, len(items), 16):
    sheet = Image.new("RGB", (4 * S + 9, 4 * S + 9), (255, 0, 255)); part = items[s:s + 16]
    for i, (_, im) in enumerate(part): sheet.paste(im, ((i % 4) * (S + 3), (i // 4) * (S + 3)))
    n = f"{label}-{s // 16 + 1:02d}.png"; sheet.save(f"{O.SHEETS}/{n}"); index.append({"sheet": n, "cells": [c for c, _ in part]})
json.dump(index, open(f"{O.SHEETS}/{label}.json", "w"))
print(len(items), "cells on", len(index), "sheets")
