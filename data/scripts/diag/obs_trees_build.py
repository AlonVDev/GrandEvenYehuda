#!/usr/bin/env python3
"""Merge the automatic trees (review/observed-trees/) with the corrections by eye (observed/readings/trees_eye.jsonl) into observed/trees.json and compare with the game's trees_v2.
In corrected cells the eye wins; elsewhere the trees are the raw pre-pass (verified false). Re-run after obs_trees.py for new tiles."""
import collections, glob, json, math, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import obs_common as O
SX, SY = O.R.SHIFT; D = O.L.D + "/review/observed-trees"
TYPE = {"P": "palm", "C": "cypress_columnar", "B": "broadleaf", "O": "olive_grey", "E": "bare", "U": "unsure"}
eye = {}
for ln in open(O.OBS + "/readings/trees_eye.jsonl"): r = json.loads(ln); p = eye.setdefault(r["cell"], {"false": [], "types": {}, "add": []}); p["false"] += r["false"]; p["types"].update(r["types"]); p["add"] += r["add"]
trees = []; stats = collections.Counter()
files = {os.path.basename(f)[:-5]: f for f in glob.glob(D + "/c*.json")}
for name in sorted(set(files) | set(eye)):                  # cells read by eye without an automatic pre-pass (partial imagery) count too
    auto = json.load(open(files[name])) if name in files else []; e = eye.get(name)
    if not e: trees += [[x, y, d, t, "auto"] for x, y, d, t in auto]; continue
    stats["auto_in_checked"] += len(auto); false = set(e["false"]); stats["removed"] += len([n for n in false if n <= len(auto)]); stats["added"] += len(e["add"])
    for n, (x, y, d, t) in enumerate(auto, 1):
        if n not in false: trees.append([x, y, d, TYPE[e["types"][str(n)]] if str(n) in e["types"] else t, "eye"])
    trees += [[x, y, d, TYPE[t], "eye"] for x, y, d, t in e["add"]]
# comparison with the game's trees, inside the cells that were corrected by eye
def cell(x, y): return f"c{math.floor(x / 40)}_{math.floor(y / 40)}"
game = [(t[0] + SX, t[1] + SY, t[2]) for f in glob.glob(O.L.CH + "/c_*.json") for t in json.load(open(f)).get("trees_v2", [])]
allc = {os.path.basename(f)[:-5] for f in glob.glob(D + "/c*.json")}
def compare(cells):
    g = [t for t in game if cell(t[0], t[1]) in cells]; ob = [t for t in trees if cell(t[0], t[1]) in cells]
    if not g or not ob: return {"game": len(g), "observed": len(ob)}
    G = np.array([t[:2] for t in g]); B = np.array([t[:2] for t in ob]); dist = np.sqrt(((G[:, None] - B[None]) ** 2).sum(2))
    used_g, used_b, ds = set(), set(), []
    for d, i, j in sorted((dist[i, j], i, j) for i, j in zip(*np.nonzero(dist <= 4.0))):
        if i not in used_g and j not in used_b: used_g.add(i); used_b.add(j); ds.append(d)
    return {"cells": len(cells), "game": len(g), "observed": len(ob), "matched_within_4m": len(ds), "game_without_observed_tree": len(g) - len(ds), "observed_missing_in_game": len(ob) - len(ds),
            "median_match_m": round(float(np.median(ds)), 1) if ds else None, "median_crown_d_observed": round(float(np.median([t[2] for t in ob])), 1), "median_crown_d_game": round(float(np.median([2 * t[2] for t in g])), 1)}
rep = {"checked_by_eye": compare(set(eye)), "all_covered_cells_raw": compare(allc), "eye_corrections": dict(stats)}
out = {"v": 1, "frame": "local metres as seen on the 2026 aerial; game frame = x + 0.75, y + 1.25", "fields": ["x", "y", "crown_diameter_m", "type", "src: eye (cell read by eye: use as exact positions) | auto (raw pre-pass: density only)"],
       "coverage": {"cells_40m": len(allc), "cells_checked_by_eye": sorted(eye)}, "types": dict(collections.Counter(t[3] for t in trees)), "compare_with_trees_v2": rep, "trees": trees}
json.dump(out, open(O.OBS + "/trees.json", "w"), separators=(",", ":"))
print(len(trees), "trees;", sum(t[4] == "eye" for t in trees), "eye;", out["types"]); print(rep)
