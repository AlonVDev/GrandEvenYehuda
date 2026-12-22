#!/usr/bin/env python3
"""Record what was read by eye off a road contact sheet. Usage: obs_add.py <sheet label-NN> < lines ; line = KIND x1 y1 x2 y2 [w] [conf] in SHEET pixels, conf s|l|g (default s).
KIND: X zebra crossing (ends across the road), H raised/coloured crossing without stripes, S stop line, Y give-way line, B speed bump (ends across the road), R roundabout (centre, point on the
central island edge), I painted or built traffic island (ends of the long axis, w = width px), U bus bay (ends along the road, w), P marked parking bays (ends of the row, w; +N = bays counted),
O private pool (ends of the long axis, w), K sports court (ends of the long axis, w).
Lines are turned into cell-local coordinates (observed/readings/marks.txt) and every cell of the sheet is marked done, so a regenerated sheet never repeats it."""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import obs_common as O
name = sys.argv[1]; label = name.rsplit("-", 1)[0]
cells = next(s["cells"] for s in json.load(open(f"{O.SHEETS}/{label}.json")) if s["sheet"] == name + ".png")
os.makedirs(O.OBS + "/readings", exist_ok=True); out = []
for ln in sys.stdin.read().replace(";", "\n").split("\n"):
    f = ln.split()
    if not f: continue
    conf = f.pop() if f[-1] in ("s", "l", "g") else "s"
    n = next((x[1:] for x in f if x.startswith("+")), None); f = [x for x in f if not x.startswith("+")]
    k = f[0]; x1, y1, x2, y2 = (float(v) for v in f[1:5]); w = float(f[5]) if len(f) > 5 else 0
    mx, my = (x1, y1) if k == "R" else ((x1 + x2) / 2, (y1 + y2) / 2)
    i = int(my // 387) * 4 + int(mx // 387); ox, oy = (i % 4) * 387, (i // 4) * 387
    out.append(f"{cells[i]} {k} {x1 - ox:.0f} {y1 - oy:.0f} {x2 - ox:.0f} {y2 - oy:.0f} {w:.0f} {conf}" + (f" +{n}" if n else ""))
open(O.OBS + "/readings/marks.txt", "a").write("".join(l + "\n" for l in out))
open(O.OBS + "/readings/cells_done.txt", "a").write("".join(c + "\n" for c in cells))
print(len(out), "marks,", len(cells), "cells done")
