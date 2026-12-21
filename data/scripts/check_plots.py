#!/usr/bin/env python3
"""Pipeline check: no bus stop, street light, bollard or sidewalk centre line may lie inside a garden plot (plots[].ring minus holes), or walls would cut them off from the
street. Exit 1 if any does. `--count` only prints the numbers. A point counts as inside when it is inside a plot or within 0.1 m of its outline (coordinates are rounded to 0.1 m);
sidewalk centre lines are sampled every 1 m and counted per piece."""
import os, sys
from shapely.geometry import LineString, Point, Polygon
from shapely.strtree import STRtree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tilelib as L
def plot_geoms(tiles):
    g = [Polygon(p["ring"], p.get("holes") or []).buffer(0) for T in tiles.values() for p in T["plots"]]
    return g, STRtree(g)
TOL = 0.1          # a point ON an outline counts as inside: walls are built on the line, and other point-in-polygon tests call it inside
def inside(g, t, p): return any(g[j].distance(p) < TOL for j in t.query(p.buffer(TOL)))
def counts(tiles):
    g, t = plot_geoms(tiles); out = {}
    for key in ("bus_stops", "lights", "bollards", "poles"):
        items = [o for T in tiles.values() for o in T.get(key, [])]
        out[key] = (sum(inside(g, t, Point(o["x"], o["y"])) for o in items), len(items))
    sw = [s for T in tiles.values() for s in T["sidewalks"]]; bad = 0
    for s in sw:
        ls = LineString(s["pts"]); n = max(1, int(ls.length))
        bad += any(inside(g, t, ls.interpolate(ls.length * i / n)) for i in range(n + 1))
    out["sidewalks"] = (bad, len(sw)); return out
if __name__ == "__main__":
    idx = L.load_index(); c = counts(L.load_tiles(idx))
    print("inside a plot:", ", ".join(f"{k} {v[0]}/{v[1]}" for k, v in c.items()))
    if "--count" not in sys.argv and any(v[0] for v in c.values()): sys.exit("check_plots FAILED: things inside garden plots")
