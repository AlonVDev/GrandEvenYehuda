#!/usr/bin/env python3
"""Move any street light, bus stop or bollard that still lies inside a garden plot, a building or the asphalt of another road (lights on a median stay) to the nearest free spot (outside every plot, the asphalt and the buildings), up to 60 m away (a stop with no road near it can be far).
Re-runnable, last step before check_plots.py. Moved items get `moved: true`; a bollard with no free spot within 3 m is dropped (they are all rule-made)."""
import math, os, sys
from shapely.geometry import Point, Polygon
from shapely.strtree import STRtree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tilelib as L, seen as SN
CAR = {"motorway", "motorway_link", "trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link", "tertiary", "tertiary_link", "unclassified", "residential", "living_street", "service"}
rnd = lambda v: round(float(v), 1)
def main():
    idx = L.load_index(); tiles = L.load_tiles(idx)
    plots = [Polygon(p["ring"], p.get("holes") or []).buffer(0) for T in tiles.values() for p in T["plots"]]
    asph = [L.asphalt(r) for T in tiles.values() for r in T["roads"] if r["kind"] in CAR and not r.get("tunnel") and not r.get("bridge")] + SN.bay_areas(tiles)
    bl = [Polygon(b["ring"]) for T in tiles.values() for b in T["buildings"]]
    pt, at, bt = STRtree(plots), STRtree(asph), STRtree(bl)
    def hits(geoms, tree, p): return any(geoms[j].contains(p) for j in tree.query(p))
    def near(p, d): return any(plots[j].distance(p) < d for j in pt.query(p.buffer(d)))
    moved = {"lights": 0, "bus_stops": 0, "bollards": 0}; stuck = []      # poles are placed clear of plots by add_rural_props.py
    for k, T in tiles.items():
        for key in ("lights", "bus_stops", "bollards"):
            for o in T.get(key, []):
                p = Point(o["x"], o["y"])
                road = o.get("kind") != "median12" and any(asph[j].contains(p) and asph[j].boundary.distance(p) > 0.1 for j in at.query(p))
                if not near(p, 0.1) and not road and not hits(bl, bt, p): continue
                for r in (x * 0.3 for x in range(1, 11 if key == "bollards" else 200)):
                    cand = [(o["x"] + r * math.cos(a * math.pi / 12), o["y"] + r * math.sin(a * math.pi / 12)) for a in range(24)]
                    ok = [c for c in cand if not near(Point(rnd(c[0]), rnd(c[1])), 0.3) and not hits(asph, at, Point(rnd(c[0]), rnd(c[1]))) and not hits(bl, bt, Point(rnd(c[0]), rnd(c[1])))]
                    if ok: o["x"], o["y"] = rnd(ok[0][0]), rnd(ok[0][1]); o["moved"] = True; moved[key] += 1; break
                else:
                    if key == "bollards": o["drop"] = True; moved["bollards dropped"] = moved.get("bollards dropped", 0) + 1
                    else: stuck.append((key, o["x"], o["y"]))
        if any(o.get("drop") for o in T.get("bollards", [])): T["bollards"] = [o for o in T["bollards"] if not o.get("drop")]
    L.save_tiles(idx, tiles); print("moved out of plots:", moved, "| no free spot within 60 m:", len(stuck), stuck[:5])
if __name__ == "__main__": main()
