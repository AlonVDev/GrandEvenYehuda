#!/usr/bin/env python3
"""Sheets for correcting the automatic trees by eye: 16 cells (40 m each, 384 px, 0.104 m/px) per sheet, detections drawn and numbered. Order: main streets (from the landmark/centre outward),
then cells already corrected are left out (readings/tree_cells_done.txt). Usage: obs_tree_sheets.py <label> <n sheets>"""
import json, math, os, sys
from PIL import Image, ImageDraw
from shapely.geometry import LineString
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import obs_common as O
label, ns = sys.argv[1], int(sys.argv[2]); COLS = 4; S = 384; D = O.L.D + "/review/observed-trees"
done = set(open(O.OBS + "/readings/tree_cells_done.txt").read().split()) if os.path.exists(O.OBS + "/readings/tree_cells_done.txt") else set()
landmarks = []      # public buildings the geographer matched to footprints; their cells come first
B = {b["id"]: b for f in __import__("glob").glob(O.L.CH + "/c_*.json") for b in json.load(open(f))["buildings"]}
pb = json.load(open(O.L.D + "/photos/public_buildings.json"))
def walk(o):
    if isinstance(o, dict):
        for v in o.values(): walk(v)
    elif isinstance(o, list):
        for v in o: walk(v)
    elif isinstance(o, str) and o in B: landmarks.append(o)
walk(pb)
cells = []
for i in landmarks:
    r = B[i]["ring"]; x, y = sum(p[0] for p in r) / len(r) + O.R.SHIFT[0], sum(p[1] for p in r) / len(r) + O.R.SHIFT[1]
    cells.append((math.floor(x / 40), math.floor(y / 40)))
main = set()
for r in O.roads(O.MAIN):
    ls = LineString([(x + O.R.SHIFT[0], y + O.R.SHIFT[1]) for x, y in r["pts"]])
    for i in range(int(ls.length // 10) + 1):
        p = ls.interpolate(i * 10); main.add((math.floor(p.x / 40), math.floor(p.y / 40)))
c0 = cells[0] if cells else (20, 4)
cells += sorted(main, key=lambda c: math.hypot(c[0] - c0[0], c[1] - c0[1]))
# then every other read road cell, streets with houses first (most buildings in the cell)
nb = {}
for b in B.values():
    x, y = b["ring"][0]; k = (math.floor(x / 40), math.floor(y / 40)); nb[k] = nb.get(k, 0) + 1
read = [tuple(int(v) for v in c[1:].split("_")) for c in open(O.OBS + "/readings/cells_done.txt").read().split()]
cells += sorted(set(read), key=lambda c: (-nb.get(c, 0), c[1], c[0]))
read = set(read); cells = [c for c in cells if c in read]
items = []; seen = set()
for c in cells:
    name = f"c{c[0]}_{c[1]}"
    if c in seen or name in done or not os.path.exists(f"{D}/{name}.json"): continue
    seen.add(c); im, cov = O.crop(c[0] * 40, c[1] * 40, c[0] * 40 + 40, c[1] * 40 + 40, S)
    if cov < 0.97: continue
    d = ImageDraw.Draw(im); k = S / 40
    for n, (x, y, dm, t) in enumerate(json.load(open(f"{D}/{name}.json"))):
        px, py = (x - c[0] * 40) * k, (c[1] * 40 + 40 - y) * k; rr = dm / 2 * k
        d.ellipse([px - rr, py - rr, px + rr, py + rr], outline=(0, 255, 255), width=1); d.rectangle([px - 6, py - 5, px + 7, py + 6], fill=(0, 0, 0)); d.text((px - 5, py - 6), str(n + 1), fill=(255, 255, 0))
    d.rectangle([0, 0, 62, 13], fill="black"); d.text((2, 1), name, fill="white"); items.append((name, im))
    if len(items) >= COLS * COLS * ns: break
index = []
for s in range(0, len(items), COLS * COLS):
    sheet = Image.new("RGB", (COLS * (S + 3), COLS * (S + 3)), (255, 0, 255)); part = items[s:s + COLS * COLS]
    for i, (_, im) in enumerate(part): sheet.paste(im, ((i % COLS) * (S + 3), (i // COLS) * (S + 3)))
    n = f"{label}-{s // (COLS * COLS) + 1:02d}.png"; sheet.save(f"{O.SHEETS}/{n}"); index.append({"sheet": n, "cells": [c for c, _ in part], "cols": COLS, "size": S})
json.dump(index, open(f"{O.SHEETS}/{label}.json", "w"))
print(len(landmarks), "landmark buildings,", len(main), "main-road cells;", len(items), "cells on", len(index), "sheets")
