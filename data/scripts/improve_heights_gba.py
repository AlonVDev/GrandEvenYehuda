#!/usr/bin/env python3
"""GlobalBuildingAtlas as a weak relative nudge on our rule heights (method B, docs/research/open-buildings-heights.md Addendum 3).
Re-runnable; run after improve_heights.py (which resets heights from rules) and before improve_defaults.py. Needs raw/gba_crop.json
(fetch_gba.py, dev only, never shipped).
1. Join: each building gets the GBA polygon with the best IoU; a match needs IoU >= 0.5.
2. A matched building is an outlier when its GBA height differs from the median of the other matched buildings within 250 m (at least 8 of them)
   by more than 1.2 robust sigma (sigma = IQR / 1.349, at least 0.5 m). Outlier high: +3 m (one floor). Outlier low: -3 m.
3. Locks (never changed): height_src osm or photo, landmarks (tier), apartment blocks (height_rule block / district_block / by_type apartments or type
   apartments/residential), schools and other by_type buildings, 1-floor buildings (h <= 4.6 m), footprints over 400 m2, anything with a spec in data/specs/*.json (not examples),
   and a lowering that would end under 4.2 m.
4. Changed buildings: height_src "guess+gba", gba_h, gba_iou, gba_nudge (+3 or -3, so a re-run starts from the rule height), height_rule gets a suffix,
   floors = max(1, round((h - 0.5) / 3)). Heights are never taken from GBA directly. Records in buildings/ follow."""
import collections, glob, json, os, sys
import numpy as np
from shapely.geometry import Polygon
from shapely.strtree import STRtree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tilelib as L, basemap as BM

STEP, Z, MIN_NB, RADIUS, MIN_IOU = 3.0, 1.2, 8, 250.0, 0.5
LOCK_RULES = ("block", "district_block", "by_type", "photo_facts")

def main():
    path = L.D + "/raw/gba_crop.json"
    if not os.path.exists(path): sys.exit("raw/gba_crop.json missing: run fetch_gba.py")
    G = json.load(open(path))["buildings"]
    gp = [Polygon(g["ring"]).buffer(0) for g in G]; gt = STRtree(gp)
    idx = L.load_index(); tiles = L.load_tiles(idx)
    specs = {os.path.basename(f)[:-5] for f in glob.glob(L.D + "/specs/*.json")}
    B = []
    for k, T in tiles.items():
        for b in T["buildings"]:
            if b.get("height_src") == "guess+gba": b["h"] = round(b["h"] - b.pop("gba_nudge", 0), 1); b["height_src"] = "guess"; b["height_rule"] = b["height_rule"].split(" +gba")[0]; [b.pop(x, None) for x in ("gba_h", "gba_iou")]
            B.append(b)
    R0 = BM.rings() if BM.exists() else {}; pol = [Polygon(R0.get(b["id"], b["ring"])) for b in B]
    match = {}
    for i, p in enumerate(pol):
        if B[i]["id"].startswith("w9000000"): continue      # added from the aerial: locked, and they must not change the guess of their neighbours
        best = (0.0, None)
        for j in gt.query(p):
            u = p.union(gp[j]).area; iou = p.intersection(gp[j]).area / u if u else 0
            if iou > best[0]: best = (iou, j)
        if best[0] >= MIN_IOU: match[i] = best
    ids = list(match); cen = np.array([[pol[i].centroid.x, pol[i].centroid.y] for i in ids]); gh = np.array([G[match[i][1]]["h"] for i in ids])
    stat = collections.Counter(); changed = []
    for n, i in enumerate(ids):
        b = B[i]; d = np.hypot(cen[:, 0] - cen[n, 0], cen[:, 1] - cen[n, 1]); m = (d <= RADIUS) & (d > 0)
        if m.sum() < MIN_NB: stat["too_few_neighbours"] += 1; continue
        med = np.median(gh[m]); q1, q3 = np.percentile(gh[m], [25, 75]); sig = max((q3 - q1) / 1.349, 0.5)
        z = (gh[n] - med) / sig
        if abs(z) <= Z: stat["not_outlier"] += 1; continue
        rule = b.get("height_rule", ""); t = b["type"]; area = pol[i].area
        lock = (b.get("height_src") in ("osm", "photo", "measured") and "osm/photo") or (b.get("tier") == "landmark" and "landmark") or (rule.startswith(LOCK_RULES) and "block/school/by_type") or \
               (t in ("apartments", "residential") and "apartments") or (b["h"] <= 4.6 and "one floor") or (area > 400 and "over 400 m2") or (b["id"] in specs and "spec")
        if lock: stat["locked:" + lock] += 1; continue
        nudge = STEP if z > 0 else -STEP
        if b["h"] + nudge < 4.2: stat["locked:too low"] += 1; continue
        b["gba_nudge"] = nudge; b["h"] = round(b["h"] + nudge, 1); b["height_src"] = "guess+gba"; b["gba_h"] = round(float(gh[n]), 1); b["gba_iou"] = round(match[i][0], 2)
        b["height_rule"] = rule + f" +gba nudge {'up' if nudge > 0 else 'down'} 1 floor (z {z:.1f})"; stat["up" if nudge > 0 else "down"] += 1; changed.append(b)
    credit = "Weak building-height hint: GlobalBuildingAtlas, Zhu et al., ESSD 17, 6647-6668 (2025), heights CC BY-NC 4.0 (private, non-commercial use). https://mediatum.ub.tum.de/1782307"
    idx["attribution"] = [a for a in idx["attribution"] if not a.startswith("Weak building-height hint")] + [credit]
    L.save_tiles(idx, tiles)
    byid = {b["id"]: b for b in B}
    for f in glob.glob(L.D + "/buildings/b_*.json"):
        R = json.load(open(f)); dirty = False
        for r in R["buildings"]:
            tb = byid.get(r["id"])
            if tb is None: continue
            was = "gba_h" in r["height_m"]; now = tb["height_src"] == "guess+gba"
            if not (was or now): continue      # untouched by GBA before and now
            r["height_m"] = {"v": tb["h"], "src": tb["height_src"], "conf": "guess", "rule": tb.get("height_rule")}
            if now:
                r["height_m"]["gba_h"] = tb["gba_h"]; r["height_m"]["gba_iou"] = tb["gba_iou"]
                r["floors"] = {"v": max(1, round((tb["h"] - 0.5) / 3)), "src": "guess", "conf": "guess"}
            elif r["floors"].get("src") == "guess":
                r["floors"] = {"v": max(1, round((tb["h"] - 0.7) / 3.0)) if tb["h"] > 4.5 else 1, "src": "guess", "conf": "guess"}
            dirty = True
        if dirty: json.dump(R, open(f, "w"), ensure_ascii=False, separators=(",", ":"))
    ex = sorted(changed, key=lambda b: -abs(b["gba_h"] - b["h"] + b["gba_nudge"]))[:5]
    print(f"matched IoU>={MIN_IOU}: {len(match)} of {len(B)}; changed {len(changed)}; {dict(stat)}")
    for b in ex: print(" ", b["id"], b["h"] - b["gba_nudge"], "->", b["h"], "gba", b["gba_h"], "iou", b["gba_iou"], b["height_rule"][:60])

if __name__ == "__main__": main()
