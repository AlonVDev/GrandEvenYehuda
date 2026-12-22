"""What was read by eye on the 2026 aerial, with every later correction applied: the ONE place where the scripts get marks from (apply_alignment.py, road_widths.py, add_crossings.py, add_street_marks.py ...).
Sources: observed/street_marks.json, observed/faults.json (bumps measured again) and config/seen_fixes.json. Coordinates stay aerial-true; add basemap.PAR for the game."""
import json, math, os
from shapely.geometry import LineString, Polygon
from shapely.strtree import STRtree
import tilelib as L
PAR = (0.25, 0.24)
_p = L.D + "/config/seen_fixes.json"; FIX = json.load(open(_p)) if os.path.exists(_p) else {}
def _bumps():
    p = L.D + "/observed/faults.json"
    return [q for f in json.load(open(p))["faults"] for q in f.get("bumps", [])] if os.path.exists(p) else []
def _middle(m): (x0, y0), (x1, y1) = m["ends"]; m["x"], m["y"], m["length_m"] = (x0 + x1) / 2, (y0 + y1) / 2, math.dist(*m["ends"]); return m
def marks():
    out = []; fx = FIX.get("marks", {}); B = _bumps()
    for m in json.load(open(L.D + "/observed/street_marks.json"))["marks"]:
        f = fx.get(m["id"]) or {}; m = {**m, **{k: v for k, v in f.items() if k not in ("dx", "dy", "why")}}; m["x"] += f.get("dx", 0); m["y"] += f.get("dy", 0)
        if "ends" in f: _middle(m)
        if m["type"] is None: continue
        if m["type"] == "speed_bump" and any(math.dist((m["x"], m["y"]), b["at"]) < (max(m["length_m"] or 0, 10) / 2 if (m["length_m"] or 0) > 9 else 5) for b in B): continue      # measured again below
        out.append(m)
    out += [_middle(dict(m)) for m in FIX.get("extra_marks", [])]
    return [{"id": f"b{i}", "type": "speed_bump", "x": b["at"][0], "y": b["at"][1], "heading": b["road_deg"], "length_m": None, "width_m": None, "confidence": "sure"} for i, b in enumerate(B)] + out      # first: a rough one beside a measured one counts as the same bump
def near(points, x, y, r):
    """is a game-frame point within r of one of the aerial-true `at` points of a list in seen_fixes.json"""
    return any(math.hypot(q["at"][0] + PAR[0] - x, q["at"][1] + PAR[1] - y) <= r for q in FIX.get(points, []))
def rect(m):
    a = math.radians(m["a"]); u = (math.cos(a), math.sin(a))
    return Polygon([(m["x"] + (u[0] * i * m["l"] - u[1] * j * m["w"]) / 2, m["y"] + (u[1] * i * m["l"] + u[0] * j * m["w"]) / 2) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
class Cover:
    """share of a polygon covered by a set of polygons"""
    def __init__(self, geoms): self.g = [g for g in geoms if not g.is_empty]; self.t = STRtree(self.g)
    def share(self, p):
        q = Polygon()
        for i in self.t.query(p): q = q.union(self.g[i].buffer(0).intersection(p))
        return q.area / p.area
CAR = {"motorway", "motorway_link", "trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link", "tertiary", "tertiary_link", "unclassified", "residential", "living_street", "service"}
def bays(tiles):
    """parking rows seen from above that are really drawn: ([{k, id, x, y, a, l, w, n}] in the game frame, {reason: [ids left out]}). Call it once roads and buildings have their final place: a drawn row
    beats a rule-made sidewalk (road_widths.py cuts it) and no plot, tree, light or bollard may stand in it."""
    R = [(r, LineString(r["pts"])) for t in tiles.values() for r in t["roads"] if r["kind"] in CAR and not r.get("tunnel") and not r.get("bridge") and not r.get("ring") and len(r["pts"]) > 1]; strips = []
    for r, g in R:
        for side, sgn in (("left", 1), ("right", -1)):
            w = L.edge_off(r, side) - r["w"] / 2
            if w > 0: strips.append(g.offset_curve(sgn * (r["w"] + w) / 2).buffer(w / 2, cap_style=2))
    lanes, strips, houses = Cover([g.buffer(r["w"] / 2, cap_style=2) for r, g in R]), Cover(strips), Cover([Polygon(b["ring"]).buffer(0) for t in tiles.values() for b in t["buildings"]]); out = []; why = {}
    for o in marks():
        if o["type"] != "parking_bays": continue
        no = lambda s: why.setdefault("bays: " + s, []).append(o["id"])
        if o["confidence"] == "guess" or not o["width_m"] or not o["length_m"] or o["heading"] is None or o["width_m"] < 1: no("a guess, or no size"); continue
        m = {"k": "bays", "id": o["id"], "x": o["x"] + PAR[0], "y": o["y"] + PAR[1], "a": o["heading"], "l": o["length_m"], "w": o["width_m"]}; p = rect(m)
        if houses.share(p) > 0.1: no("in a house"); continue
        if strips.share(p) > 0.3: no("the road already draws them"); continue
        if lanes.share(p) > 0.25: no("in a driving lane"); continue
        n = o.get("bays_counted"); per = m["l"] / n if n else 0; along = not n and m["w"] < 3; m["n"] = n if n and 2.1 <= per <= 3.6 else max(1, round(m["l"] / (6 if along else 2.5)))
        if any(math.dist((k["x"], k["y"]), (m["x"], m["y"])) < 2 for k in out): no("twice in the list"); continue
        out.append(m)
    return out, why
def bay_areas(tiles): return [rect(m) for m in bays(tiles)[0]]
