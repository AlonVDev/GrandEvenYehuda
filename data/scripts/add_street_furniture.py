#!/usr/bin/env python3
"""Bollards and railings by rule, council street first (owner rule 2026-12-19). Re-runnable, after add_crossings.py / add_plazas.py / road_widths.py. Tile fields (src "rule", guesses):
 bollards[] {x, y, src}: every 3 m along the plaza and pedestrian-area edges that face car-road asphalt (within 3 m), inset 0.3 m; and 2 per crossing end (1.6 m each side of the crossing line, 0.6 m beyond the kerb) for crossings within 300 m of the start point (850,195).
 railings[] {pts, src}: the plaza edges facing car roads (segments of 4 m or more), one polyline each, 0.2 m inside the plaza (plazas only, pedestrian ways get bollards).
Only the commercial centre (within 300 m of the start) gets crossing bollards; plaza and pedestrian edges everywhere get theirs (there are few)."""
import math, os, sys
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import substring, unary_union
from shapely.strtree import STRtree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tilelib as L
CAR = {"motorway", "motorway_link", "trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link", "tertiary", "tertiary_link", "unclassified", "residential", "living_street", "service"}
START = (850.0, 195.0); rnd = lambda v: round(float(v), 1)
def lines_of(g):
    if g.is_empty: return []
    return [g] if g.geom_type == "LineString" else [x for x in getattr(g, "geoms", []) if x.geom_type == "LineString"]
def main():
    idx = L.load_index(); tiles = L.load_tiles(idx)
    asph = unary_union([L.asphalt(r) for T in tiles.values() for r in T["roads"] if r["kind"] in CAR and not r.get("tunnel") and not r.get("bridge")])
    zone = asph.buffer(3.0); nb = nr = 0
    for T in tiles.values(): T["bollards"] = []; T["railings"] = []
    for k, T in tiles.items():
        for a in T["areas"]:
            if a["kind"] not in ("plaza", "pedestrian") or a.get("ring_zone"): continue
            pg = Polygon(a["ring"], a.get("holes") or []).buffer(0)
            edge = pg.exterior.intersection(zone)
            for ln in lines_of(edge):
                if ln.length < 3: continue
                if a["kind"] == "plaza" and ln.length >= 4:
                    inner = pg.buffer(-0.2).exterior; mid = ln.interpolate(0.5, normalized=True)
                    seg = substring(inner, inner.project(Point(ln.coords[0])), inner.project(Point(ln.coords[-1])))
                    if seg.length < ln.length * 3 and seg.length >= 4: T["railings"].append({"pts": [[rnd(x), rnd(y)] for x, y in seg.coords], "src": "rule"}); nr += 1
                    continue
                for d in [i * 3.0 for i in range(int(ln.length // 3) + 1)]:
                    p = ln.interpolate(d); c = pg.centroid; vx, vy = c.x - p.x, c.y - p.y; vl = math.hypot(vx, vy) or 1
                    T["bollards"].append({"x": rnd(p.x + vx / vl * 0.3), "y": rnd(p.y + vy / vl * 0.3), "src": "rule"}); nb += 1
        for c in T["crossings"]:
            if math.hypot(c["x"] - START[0], c["y"] - START[1]) > 300: continue
            a = math.radians(c["ang"]); tx, ty = math.cos(a), math.sin(a); nx, ny = -ty, tx
            for sgn in (1, -1):
                for al in (1.6, -1.6):
                    x = c["x"] + nx * sgn * (c["road_w"] / 2 + 0.6) + tx * al; y = c["y"] + ny * sgn * (c["road_w"] / 2 + 0.6) + ty * al
                    if not asph.contains(Point(x, y)): T["bollards"].append({"x": rnd(x), "y": rnd(y), "src": "rule"}); nb += 1
    L.save_tiles(idx, tiles); print(f"bollards {nb}, railings {nr}")
if __name__ == "__main__": main()
