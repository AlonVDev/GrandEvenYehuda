#!/usr/bin/env python3
"""Turn the readings by eye (observed/readings/marks.txt) into observed/street_marks.json and observed/extras.json, and compare the crossings with the game's (observed/reports.json).
Re-runnable, read-only on the game data."""
import collections, glob, json, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import obs_common as O
S, CELL, M = 384, 40.0, 2.0; K = (CELL + 2 * M) / S; SX, SY = O.R.SHIFT
KIND = {"X": "crossing_zebra", "H": "crossing_raised", "S": "stop_line", "Y": "giveway_line", "B": "speed_bump", "R": "roundabout", "I": "traffic_island", "U": "bus_bay", "P": "parking_bays", "O": "pool", "K": "sports_court"}
ACROSS = {"X", "H", "S", "Y", "B"}; CONF = {"s": "sure", "l": "likely", "g": "guess"}
def loc(cell, u, v):
    cx, cy = (int(a) for a in cell[1:].split("_")); return cx * CELL - M + u * K, (cy + 1) * CELL + M - v * K
def hd(dx, dy): return math.degrees(math.atan2(dy, dx)) % 180
def adiff(a, b): d = abs(a - b) % 180; return min(d, 180 - d)

marks = []
for ln in open(O.OBS + "/readings/marks.txt"):
    f = ln.split(); n = next((int(x[1:]) for x in f[7:] if x.startswith("+")), None)
    e = "e" in f[8:]                                          # crossing read as true kerb-to-kerb END POINTS (obs_new_add.py)
    cell, k = f[0], f[1]; u1, v1, u2, v2, w = (float(a) for a in f[2:7]); conf = f[7]
    a, b = loc(cell, u1, v1), loc(cell, u2, v2); ln_ = math.dist(a, b)
    if ln_ < 0.5: continue                                   # placeholder notes, not marks
    m = {"k": k, "type": KIND[k], "conf": CONF[conf], "cell": cell}
    if "z" in f[8:]: m["z"] = True                              # second batch (obs_batch2.py): may repeat a mark already read in the same cell
    if k == "R": m.update(x=a[0], y=a[1], heading=None, length_m=2 * ln_, width_m=2 * ln_)     # size = diameter of the central island
    else:
        h = hd(b[0] - a[0], b[1] - a[1]); m.update(x=(a[0] + b[0]) / 2, y=(a[1] + b[1]) / 2, heading=(h + 90) % 180 if k in ACROSS else h, length_m=ln_, width_m=w * K if w else None, a=a, b=b)
        if e: m["e"] = True
    if n: m["bays"] = n
    marks.append(m)

# the same mark read in two overlapping cells: keep the longer reading
rank = {"sure": 0, "likely": 1, "guess": 2}; out = []
for m in sorted(marks, key=lambda m: (not m.get("e"), -m["length_m"], rank[m["conf"]])):
    lim = {"R": 9.0, "O": 4.0, "K": 10.0, "P": 3.5, "I": 3.0}.get(m["k"], 2.8)
    if any(o["k"] == m["k"] and (o["cell"] != m["cell"] or o.get("z") or m.get("z")) and math.hypot(o["x"] - m["x"], o["y"] - m["y"]) <= lim and (m["heading"] is None or adiff(o["heading"], m["heading"]) < 35) for o in out): continue
    out.append(m)
def join(o, m):
    """one strip read in two pieces (cell boundary): same road heading, on one line across the road, overlapping -> their union"""
    if o["k"] != m["k"] or o["k"] not in "XB" or adiff(o["heading"], m["heading"]) >= 25: return False
    a = math.radians(o["heading"]); ux, uy = math.cos(a), math.sin(a); vx, vy = -uy, ux; dx, dy = m["x"] - o["x"], m["y"] - o["y"]
    along, across = dx * ux + dy * uy, dx * vx + dy * vy
    if abs(along) > 1.6 or abs(across) > (o["length_m"] + m["length_m"]) / 2 + 0.3: return False
    lo, hi = min(-o["length_m"] / 2, across - m["length_m"] / 2), max(o["length_m"] / 2, across + m["length_m"] / 2); c = (lo + hi) / 2
    o.update(x=o["x"] + vx * c, y=o["y"] + vy * c, length_m=hi - lo); return True
joined = []
for m in out:
    if not any(join(o, m) for o in joined): joined.append(m)
out = joined
# the surveyor's roundabout crossings (observed/faults.json f1: at, walk_deg, length_m). A zebra read with end points within 3 m wins; an older reading within 3 m is replaced by the surveyor's
# an older reading (no end points) of a zebra that was read again with end points goes
ends = [m for m in out if m["k"] == "X" and m.get("e")]
out = [m for m in out if m["k"] != "X" or m.get("e") or not any(math.hypot(m["x"] - o["x"], m["y"] - o["y"]) <= 3.0 for o in ends)]
surveyor = {"added": 0, "already_read_with_ends": 0, "replaced_older": 0}
for rb in json.load(open(O.OBS + "/faults.json"))["faults"][0]["roundabouts"]:
    for c in rb["missing"]:
        x, y = c["at"]; near = [m for m in out if m["k"] == "X" and math.hypot(m["x"] - x, m["y"] - y) <= 3.0]
        if any(m.get("e") for m in near): surveyor["already_read_with_ends"] += 1; continue
        surveyor["replaced_older"] += bool(near); surveyor["added"] += 1
        out = [m for m in out if not any(m is o for o in near)]
        out.append({"k": "X", "type": "crossing_zebra", "conf": "sure" if c["conf"] == "known" else "likely", "cell": f"c{math.floor(x / CELL)}_{math.floor(y / CELL)}", "x": x, "y": y,
                    "heading": (c["walk_deg"] + 90) % 180, "length_m": c["length_m"], "width_m": None, "e": True, "by": "surveyor"})
print("surveyor crossings:", surveyor)
out.sort(key=lambda m: (m["k"], m["y"], m["x"]))
# ids stay stable across rebuilds: a mark keeps the id of the nearest previous mark of its type (within 2.5 m), new ones are numbered after the last
old = [r for f in ("/street_marks.json", "/extras.json") if os.path.exists(O.OBS + f) for r in json.load(open(O.OBS + f)).get("marks" if "marks" in f else "items", [])]
nxt = {p: 1 + max([int(r["id"][1:]) for r in old if r["type"] not in ("pool", "sports_court")] + [-1]) for p in "m"}; used = set()
for d, i, j in sorted((math.hypot(r["x"] - m["x"], r["y"] - m["y"]), i, j) for i, m in enumerate(out) for j, r in enumerate(old) if r["type"] == m["type"] and abs(r["x"] - m["x"]) <= 2.5 and abs(r["y"] - m["y"]) <= 2.5):
    if d <= 2.5 and "id" not in out[i] and j not in used: out[i]["id"] = old[j]["id"]; used.add(j)
last = max([int(r["id"][1:]) for r in old] + [-1])
for m in out:
    if "id" not in m: last += 1; m["id"] = f"m{last}"
def rec(m):
    r = {"id": m["id"], "type": m["type"], "x": round(m["x"], 1), "y": round(m["y"], 1), "game_x": round(m["x"] - SX, 1), "game_y": round(m["y"] - SY, 1),
         "heading": None if m["heading"] is None else round(m["heading"]), "length_m": round(m["length_m"], 1), "width_m": None if not m["width_m"] else round(m["width_m"], 1), "confidence": m["conf"], "cell": m["cell"]}
    if m.get("e"):                                             # walking line, kerb to kerb
        a = math.radians(m["heading"] + 90); dx, dy = math.cos(a) * m["length_m"] / 2, math.sin(a) * m["length_m"] / 2
        r["ends"] = [[round(m["x"] - dx, 2), round(m["y"] - dy, 2)], [round(m["x"] + dx, 2), round(m["y"] + dy, 2)]]
    if "by" in m: r["by"] = m["by"]
    if "bays" in m: r["bays_counted"] = m["bays"]
    return r
done = sorted(set(open(O.OBS + "/readings/cells_done.txt").read().split()))
tiles = len(glob.glob(f"{O.R.ORTHO}/{O.R.LAYER}/{O.R.Z}/*/*.jpg"))
cov = {"cells_read": len(done), "cell_m": CELL, "km2": round(len(done) * CELL * CELL / 1e6, 2), "tiles_on_disk_at_build": tiles, "cells": done}
def car_len(cells_only):
    tot = seen = 0.0
    for r in O.roads():
        p = r["pts"]
        for (x1, y1), (x2, y2) in zip(p, p[1:]):
            d = math.dist((x1, y1), (x2, y2)); n = max(1, int(d / 2))
            for i in range(n):
                t = (i + .5) / n; x, y = x1 + (x2 - x1) * t + SX, y1 + (y2 - y1) * t + SY
                tot += d / n; seen += d / n if f"c{math.floor(x / CELL)}_{math.floor(y / CELL)}" in cells_only else 0
    return round(seen / 1000, 1), round(tot / 1000, 1)
cov["car_road_km_read"], cov["car_road_km_total"] = car_len(set(done))
street = [m for m in out if m["k"] not in "OK"]; extra = [m for m in out if m["k"] in "OK"]
meta = {"v": 1, "frame": "local metres as seen on the 2026 aerial (tile georeferencing, no shift); game_x/game_y = same point in the current game frame (x - SHIFT: x + 0.25, y + 0.24); ends = the two kerb ends of the walking line (crossings, where recorded)", "heading": "degrees from +x (east), counter-clockwise, 0-179; crossings/lines/bumps: direction of the ROAD", "method": "read by eye", "coverage": cov}
json.dump({**meta, "marks": [rec(m) for m in street]}, open(O.OBS + "/street_marks.json", "w"), separators=(",", ":"))
json.dump({**{k: v for k, v in meta.items() if k != "coverage"}, "coverage": {"see": "street_marks.json (road cells only: pools and courts away from roads are not listed)"}, "items": [rec(m) for m in extra]}, open(O.OBS + "/extras.json", "w"), separators=(",", ":"))

# crossings: join the two halves either side of a refuge island into one site
sites = []
for m in [m for m in street if m["k"] in "XH"]:
    for s in sites:
        a = math.radians(s["heading"]); dx, dy = m["x"] - s["x"], m["y"] - s["y"]
        if adiff(s["heading"], m["heading"]) < 30 and abs(dx * math.cos(a) + dy * math.sin(a)) < 3 and abs(-dx * math.sin(a) + dy * math.cos(a)) < 10:
            n = s["n"]; s.update(x=(s["x"] * n + m["x"]) / (n + 1), y=(s["y"] * n + m["y"]) / (n + 1), n=n + 1); break
    else: sites.append({"x": m["x"], "y": m["y"], "heading": m["heading"], "n": 1, "conf": m["conf"]})
game = [c for f in glob.glob(O.L.CH + "/c_*.json") for c in json.load(open(f)).get("crossings", [])]
ds = set(done); g_in = [c for c in game if f"c{math.floor((c['x'] + SX) / CELL)}_{math.floor((c['y'] + SY) / CELL)}" in ds]
pairs = sorted((math.hypot(c["x"] + SX - s["x"], c["y"] + SY - s["y"]), i, j) for i, c in enumerate(g_in) for j, s in enumerate(sites))
used_g, used_s, match = set(), set(), {}
for d, i, j in pairs:                                                    # one observed site per game crossing, nearest first
    if d > 18: break
    if i not in used_g and j not in used_s: used_g.add(i); used_s.add(j); match[i] = (j, d)
by = collections.defaultdict(collections.Counter)
for i, c in enumerate(g_in):
    st = "not_on_aerial" if i not in match else ("real_within_8m" if match[i][1] <= 8 else "real_8_to_18m_off"); by[c["src"]][st] += 1; by["all"][st] += 1
rep = {"game_crossings_total": len(game), "game_crossings_in_read_cells": len(g_in), "observed_crossing_sites": len(sites), "by_game_source": {k: dict(v) for k, v in by.items()},
       "observed_missing_from_game": len(sites) - len(used_s), "median_match_m": round(sorted(d for _, d in match.values())[len(match) // 2], 1) if match else None,
       "game_not_on_aerial": [{"id": c.get("id"), "game_x": c["x"], "game_y": c["y"], "src": c["src"], "why": c["why"]} for i, c in enumerate(g_in) if i not in match],
       "missing_from_game": [{"x": round(s["x"], 1), "y": round(s["y"], 1), "game_x": round(s["x"] - SX, 1), "game_y": round(s["y"] - SY, 1), "road_heading": round(s["heading"])} for j, s in enumerate(sites) if j not in used_s]}
json.dump(rep, open(O.OBS + "/crossings_compare.json", "w"), separators=(",", ":"))
print(collections.Counter(m["type"] for m in out)); print({k: v for k, v in rep.items() if not isinstance(v, list)}); print({k: v for k, v in cov.items() if k != "cells"})
