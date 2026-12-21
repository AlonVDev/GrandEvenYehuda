#!/usr/bin/env python3
"""Pipeline check (also: guard rails face the road, poles of a line keep their side and lamps point at the road): no bus stop, street light, bollard or sidewalk centre line may lie inside a garden plot (plots[].ring minus holes), or walls would cut them off from the
street. Exit 1 if any does. `--count` only prints the numbers. A point counts as inside when it is inside a plot or within 0.1 m of its outline (coordinates are rounded to 0.1 m);
sidewalk centre lines are sampled every 1 m and counted per piece."""
import math, os, sys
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
CAR = {"motorway", "motorway_link", "trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link", "tertiary", "tertiary_link", "unclassified", "residential", "living_street", "service"}
def prop_faults(tiles):
    lines = [LineString(r["pts"]) for T in tiles.values() for r in T["roads"] if r["kind"] in CAR and not r.get("tunnel")]; rt = STRtree(lines)
    def nearest(p):
        j = min(rt.query(p.buffer(60)), key=lambda j: lines[j].distance(p), default=None)
        return None if j is None else lines[j].interpolate(lines[j].project(p))
    rails = 0; n_rails = 0
    for T in tiles.values():
        for g in T.get("guardrails", []):
            ln = LineString(g["pts"]); m = ln.interpolate(0.5, normalized=True); a = ln.interpolate(max(0, ln.length / 2 - 1)); b = ln.interpolate(min(ln.length, ln.length / 2 + 1)); q = nearest(m); n_rails += 1
            rails += q is None or (b.x - a.x) * (q.y - m.y) - (b.y - a.y) * (q.x - m.x) > 0
    poles = [p for T in tiles.values() for p in T.get("poles", [])]; away = 0; at = {(p["line"], p["seq"]): p for p in poles}
    for p in poles:
        q = nearest(Point(p["x"], p["y"]))
        away += q is None or math.cos(math.radians(p["yaw"])) * (q.x - p["x"]) + math.sin(math.radians(p["yaw"])) * (q.y - p["y"]) <= 0
    opposite = sum(1 for (l, s), p in at.items() if (l, s + 1) in at and abs((at[(l, s + 1)]["yaw"] - p["yaw"] + 180) % 360 - 180) > 90)
    return {"guardrails facing away": (rails, n_rails), "pole pairs with opposite yaw": (opposite, len(poles)), "pole lamps away from the road": (away, len(poles))}
if __name__ == "__main__":
    idx = L.load_index(); c = counts(L.load_tiles(idx))
    print("inside a plot:", ", ".join(f"{k} {v[0]}/{v[1]}" for k, v in c.items()))
    f = prop_faults(L.load_tiles(idx)); print("props:", ", ".join(f"{k} {v[0]}/{v[1]}" for k, v in f.items()))
    if "--count" not in sys.argv and any(v[0] for v in list(c.values()) + list(f.values())): sys.exit("check_plots FAILED")
