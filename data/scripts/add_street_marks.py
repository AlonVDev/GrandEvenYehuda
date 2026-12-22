#!/usr/bin/env python3
"""Street details seen on the aerial -> tiles: speed bumps, stop lines, kerbed traffic islands, marked parking bays. Re-runnable; run after the roads, sidewalks and buildings are final
(aligned), because bumps and stop lines snap to the road and conflicts are left out. Reads observed/street_marks.json, writes the tile field `marks[]`:
 {k: "bump" | "stop" | "island" | "bays", x, y (middle), a (degrees counter-clockwise from east), l (length along a), w (width across it), n? (bays), o? (bump on a one-way road: 1 = traffic
 along a, -1 = against), c? (cut at a tile border: 1 start, 2 end, 3 both)}
Position: aerial frame + ALIGN = the game's map after the alignment (docs/plans/alignment.md; the `game_x`/`game_y` in the file are the old shift and not used).
Corrections by eye (config/seen_fixes.json, bumps measured again in observed/faults.json) come through seen.py. A parking row beats a rule-made sidewalk (cut in road_widths.py).
Left out: bays the road already draws (parking strips) or that lie in a driving lane, on a sidewalk or in a house; islands on a sidewalk (the verge is already raised) or in a house; guesses.
`--dry` only counts, `--list` also prints what is left out and why."""
import collections, json, math, os, sys
from shapely.geometry import LineString, Point, Polygon
from shapely.strtree import STRtree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tilelib as L, seen as SN
from seen import rect, Cover
ALIGN = (0.25, 0.24); BUMP_L = 3.7; T = 256
CAR = {"motorway", "motorway_link", "trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link", "tertiary", "tertiary_link", "unclassified", "residential", "living_street", "service"}
r1 = lambda v: round(float(v), 1)

def direction(g, s):
    a, b = g.interpolate(max(0, s - 1.5)), g.interpolate(min(g.length, s + 1.5)); return math.degrees(math.atan2(b.y - a.y, b.x - a.x))

def pieces(m):
    """cut a long mark where its axis crosses a tile border; bays only between two bays"""
    a = math.radians(m["a"]); u = (math.cos(a), math.sin(a)); h = m["l"] / 2; at = []
    for c, d in ((m["x"], u[0]), (m["y"], u[1])):
        if abs(d) < 1e-6: continue
        lo, hi = sorted((c - d * h, c + d * h))
        for k in range(math.ceil(lo / T), math.floor(hi / T) + 1): at.append((k * T - c) / d)
    if m["k"] == "bays": p = m["l"] / m["n"]; at = [round((s + h) / p) * p - h for s in at]
    cuts = [-h] + sorted({round(s, 3) for s in at if -h + 1 < s < h - 1}) + [h]
    for i, (s0, s1) in enumerate(zip(cuts, cuts[1:])):
        q = dict(m, x=m["x"] + u[0] * (s0 + s1) / 2, y=m["y"] + u[1] * (s0 + s1) / 2, l=s1 - s0); c = (1 if i else 0) + (2 if i < len(cuts) - 2 else 0)
        if m["k"] == "bays": q["n"] = max(1, round((s1 - s0) / (m["l"] / m["n"])))
        if c: q["c"] = c
        yield q

def main():
    idx = L.load_index(); tiles = L.load_tiles(idx); obs = SN.marks(); why = collections.defaultdict(list)
    roads = [r for t in tiles.values() for r in t["roads"] if r["kind"] in CAR and not r.get("tunnel") and not r.get("bridge") and not r.get("ring") and len(r["pts"]) > 1]
    lines = [LineString(r["pts"]) for r in roads]; rt = STRtree(lines)
    walks = Cover([LineString(q["pts"]).buffer(q["w"] / 2, cap_style=2) for t in tiles.values() for q in t["sidewalks"] if len(q["pts"]) > 1])
    houses = Cover([Polygon(b["ring"]).buffer(0) for t in tiles.values() for b in t["buildings"]])
    out = []; used = []

    def snap(x, y, heading, reach):
        """car roads near a point, best first: distance, plus a little for service roads and for a road that runs another way than noted (or square to it: some headings are the line's)"""
        p = Point(x, y); c = []
        for i in rt.query(p.buffer(reach)):
            d = lines[i].distance(p)
            if d > reach: continue
            s = lines[i].project(p); a = direction(lines[i], s); off = abs((a - (heading or 0) + 90) % 180 - 90); off = min(off, 90 - off)
            c.append((d + (3 if roads[i]["kind"] == "service" else 0) + off / 15, i, s, a))
        return sorted(c)

    def bump(o, x, y):
        for _, i, s, a in snap(x, y, o["heading"], 8.5):
            q = lines[i].interpolate(s)
            u = (math.cos(math.radians(a)), math.sin(math.radians(a)))
            if any(abs((q.x - b[0]) * u[0] + (q.y - b[1]) * u[1]) < 7 and abs((q.y - b[1]) * u[0] - (q.x - b[0]) * u[1]) < 3 for b in used): continue       # this bump is there already
            used.append((q.x, q.y)); one = roads[i].get("oneway")
            out.append({"k": "bump", "x": q.x, "y": q.y, "a": a % 360, "l": BUMP_L, "w": max(2.5, roads[i]["w"] - 0.5), **({"o": 1 if one > 0 else -1} if one else {})}); return i
        why["bump: no free road within 8.5 m (or the same bump twice)"].append(o["id"])

    # speed bumps first: a stop line within a bump is one of its lines
    todo = []
    for o in obs:
        o["x"] += ALIGN[0]; o["y"] += ALIGN[1]
        if o["type"] in ("speed_bump", "stop_line", "traffic_island"): todo.append(o)
    for o in (o for o in todo if o["type"] == "speed_bump"):
        if (o["length_m"] or 0) > 9:                                                      # one reading over both carriageways of a dual road
            a = math.radians(o["heading"] + 90); d = o["length_m"] / 4
            for s in (-d, d): bump(o, o["x"] + math.cos(a) * s, o["y"] + math.sin(a) * s)
        else: bump(o, o["x"], o["y"])
    for o in (o for o in todo if o["type"] == "stop_line"):
        c = snap(o["x"], o["y"], o["heading"], 8.5)
        if o["confidence"] == "guess" or not c: why["stop line: a guess, or no road"].append(o["id"]); continue
        _, i, s, a = c[0]; r = roads[i]; q = lines[i].interpolate(s); n = (-math.sin(math.radians(a)), math.cos(math.radians(a)))
        if any(math.hypot(q.x - b[0], q.y - b[1]) < 4 for b in used): why["stop line: on a bump"].append(o["id"]); continue
        side = 0 if r.get("oneway") else (1 if (o["x"] - q.x) * n[0] + (o["y"] - q.y) * n[1] > 0 else -1); w = r["w"] - 0.6 if not side else r["w"] / 2 - 0.4
        out.append({"k": "stop", "x": q.x + n[0] * side * r["w"] / 4, "y": q.y + n[1] * side * r["w"] / 4, "a": a % 360, "l": 0.4, "w": w})
    for o in (o for o in todo if o["type"] == "traffic_island"):
        if o["confidence"] == "guess" or not o["width_m"] or not o["length_m"] or o["heading"] is None or o["width_m"] < 1: why["island: a guess, or no size"].append(o["id"]); continue
        m = {"k": "island", "x": o["x"], "y": o["y"], "a": o["heading"], "l": o["length_m"], "w": o["width_m"]}; p = rect(m)
        if houses.share(p) > 0.02: why["island: in a house"].append(o["id"]); continue
        if walks.share(p) > 0.2: why["island: on a sidewalk"].append(o["id"]); continue
        if any(k["k"] == "island" and math.hypot(k["x"] - m["x"], k["y"] - m["y"]) < 2 for k in out): why["twice in the list"].append(o["id"]); continue
        out.append(m)
    rows, no = SN.bays(tiles); why.update(no)      # the same list road_widths.py cut the sidewalks for
    for m in rows:
        if walks.share(rect(m)) > 0.35: why["bays: on a measured sidewalk"].append(m["id"]); continue
        out.append({k: v for k, v in m.items() if k != "id"})

    n = collections.Counter(m["k"] for m in out); changed = set(); new = collections.defaultdict(list)
    for m in out:
        for q in pieces(m) if m["k"] in ("island", "bays") else [m]:
            k = (int(q["x"] // T), int(q["y"] // T)); new[k].append({k2: (r1(v) if k2 in "xyal" or k2 == "w" else v) for k2, v in q.items()})
    for k, t in tiles.items():
        old = t.pop("marks", None)
        if new.get(k): t["marks"] = new[k]
        if t.get("marks") != old: changed.add(k)
    if "--dry" not in sys.argv and changed: L.save_tiles(idx, tiles, changed)
    print("marks", dict(n), "tiles changed", len(changed)); print("left out", {k: len(v) if "--list" not in sys.argv else v for k, v in why.items()})
    if any(k not in tiles for k in new): print("outside the tiles", [k for k in new if k not in tiles])

if __name__ == "__main__": main()
