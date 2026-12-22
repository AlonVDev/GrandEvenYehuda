#!/usr/bin/env python3
"""Record the corrections of one tree sheet. Usage: obs_tree_add.py <label-NN> < lines, one per cell: `CELL_INDEX(1-16) x=false detection numbers (comma) | types n:T,... | +x,y,r,T ...`
written as: <i> x 3,4 t 2:P,5:O a 120,300,25,B 400,80,20,P   (positions and radius in SHEET pixels; T: P palm, C cypress/columnar, B broadleaf, O olive-like/grey, E bare, U unsure).
Cells of the sheet not mentioned are recorded as checked with nothing to change."""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import obs_common as O
name = sys.argv[1]; label = name.rsplit("-", 1)[0]
sh = next(s for s in json.load(open(f"{O.SHEETS}/{label}.json")) if s["sheet"] == name + ".png")
cells, cols, size = sh["cells"], sh.get("cols", 3), sh.get("size", 512)
C = {c: {"false": [], "types": {}, "add": []} for c in cells}
for ln in sys.stdin.read().split("\n"):
    f = ln.split()
    if not f: continue
    i = int(f[0]) - 1; c = cells[i]; ox, oy = (i % cols) * (size + 3), (i // cols) * (size + 3); mode = None
    for tok in f[1:]:
        if tok in ("x", "t", "a"): mode = tok; continue
        if mode == "x": C[c]["false"] += [int(v) for v in tok.split(",")]
        elif mode == "t": C[c]["types"].update({int(a): b for a, b in (p.split(":") for p in tok.split(","))})
        else:
            px, py, r, t = tok.split(","); cx, cy = (int(v) for v in c[1:].split("_")); k = 40 / size
            C[c]["add"].append([round(cx * 40 + (float(px) - ox) * k, 1), round(cy * 40 + 40 - (float(py) - oy) * k, 1), round(2 * float(r) * k, 1), t])
os.makedirs(O.OBS + "/readings", exist_ok=True)
with open(O.OBS + "/readings/trees_eye.jsonl", "a") as fh:
    for c in cells: fh.write(json.dumps({"cell": c, **C[c]}, separators=(",", ":")) + "\n")
open(O.OBS + "/readings/tree_cells_done.txt", "a").write("".join(c + "\n" for c in cells))
print(len(cells), "cells,", sum(len(v["false"]) for v in C.values()), "removed,", sum(len(v["add"]) for v in C.values()), "added")
