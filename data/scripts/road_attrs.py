#!/usr/bin/env python3
"""Per-road attributes (realistic-world plan, map item 1). Re-runnable on trimmed data, needs chunks/roads_graph.json.
Adds to every road record in tiles:
  lanes        total lanes (both directions). Rule from class and width: one-way = round(w / 3.4); two-way = 2 * max(1, round(w / 3.4 / 2));
               service / living_street / track / path / footway etc. under 5 m: 1 (shared). `lanes_src: "rule"` (OSM lane tags were not kept in the tiles).
  roundabout   true on every piece of a closed car way of 20-250 m perimeter that at least 3 other ways join (a circle, not a loop street);
               `roundabout_c: [cx, cy, r]` centre and mean radius in metres. `roundabout_src: "rule"`.
  sidewalk_sides  {"left": bool, "right": bool} for car roads (left/right in the direction of `pts`): is there a sidewalk within the offset band on that side.
  surface      kept if OSM gave it (`surface_src: "osm"`), else by class: car roads asphalt, pedestrian paving_stones, footway concrete, cycleway asphalt,
               track dirt, path compacted, steps concrete (`surface_src: "rule"`).
"""
import collections, json, math, os, sys
import numpy as np
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union
from shapely.strtree import STRtree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tilelib as L
CAR = {"motorway", "motorway_link", "trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link", "tertiary", "tertiary_link",
       "unclassified", "residential", "living_street", "service"}
SURF = {"pedestrian": "paving_stones", "footway": "concrete", "cycleway": "asphalt", "track": "dirt", "path": "compacted", "steps": "concrete", "construction": "compacted"}
GAP, SW = 0.3, 2.0

def lanes_rule(r):
    w = r["w"]; k = r["kind"]
    if k not in CAR: return 1
    if k in ("service", "living_street", "unclassified") and w < 5.0: return 1
    n = w / 3.4
    return max(1, round(n)) if r.get("oneway") else 2 * max(1, round(n / 2))

def find_roundabouts(path=None):
    G = json.load(open(path or L.CH + "/roads_graph.json")); by = collections.defaultdict(list); nodeways = collections.defaultdict(set)
    for e in G["edges"]:
        by[e["way"]].append(e); nodeways[e["a"]].add(e["way"]); nodeways[e["b"]].add(e["way"])
    out = {}
    for w, es in by.items():
        if es[0]["kind"] not in CAR or any(e.get("ring") for e in es): continue
        pts = [p for e in es for p in e["pts"]]
        closed = es[0]["pts"][0] == es[-1]["pts"][-1] or any(e["a"] == e["b"] for e in es)
        if not closed: continue
        per = sum(e["len"] for e in es)
        if not 20 <= per <= 250: continue
        others = set().union(*[nodeways[e["a"]] | nodeways[e["b"]] for e in es]) - {w}
        if len(others) < 3: continue
        a = np.array(pts); c = a.mean(0); out[w] = [round(float(c[0]), 1), round(float(c[1]), 1), round(float(np.hypot(*(a - c).T).mean()), 1)]
    return out

def main():
    idx = L.load_index(); tiles = L.load_tiles(idx); rb = find_roundabouts()
    sw = [LineString(r["pts"]) for T in tiles.values() for r in T["sidewalks"]]; st = STRtree(sw)
    stat = collections.Counter()
    for T in tiles.values():
        for r in T["roads"]:
            r["lanes"] = lanes_rule(r); r["lanes_src"] = "rule"
            way = r["id"].split("_p")[0]
            if way in rb: r["roundabout"] = True; r["roundabout_c"] = rb[way]; r["roundabout_src"] = "rule"; stat["roundabout pieces"] += 1
            else: r.pop("roundabout", None); r.pop("roundabout_c", None); r.pop("roundabout_src", None)
            if r.get("surface") and r.get("surface_src") != "rule": r["surface_src"] = "osm"
            else:
                r["surface"] = "asphalt" if r["kind"] in CAR else SURF.get(r["kind"], "compacted"); r["surface_src"] = "rule"
            if "sidewalk_sides" in r and r.get("pos"): stat["sidewalk sides from the base"] += 1      # apply_alignment.py brought them from the original map
            elif r["kind"] in CAR and not r.get("tunnel"):
                ls = LineString(r["pts"]); sides = {}
                off = r["w"] / 2 + GAP + SW / 2
                for name, sgn in (("left", 1), ("right", -1)):
                    try: o = ls.offset_curve(off * sgn)
                    except Exception: o = None
                    if o is None or o.is_empty or o.length < 1: sides[name] = False; continue
                    parts = [o] if o.geom_type == "LineString" else list(o.geoms)
                    tot = sum(p.length for p in parts); near = 0.0
                    for p in parts:
                        for d in np.arange(0, p.length, 2.0):
                            q = p.interpolate(d)
                            if any(sw[j].distance(q) <= 1.2 for j in st.query(q.buffer(1.2))): near += min(2.0, p.length - d)
                    sides[name] = bool(near / tot > 0.35)
                r["sidewalk_sides"] = sides; stat["sidewalk " + ("both" if all(sides.values()) else "one" if any(sides.values()) else "none")] += 1
            stat["roads"] += 1
    L.save_tiles(idx, tiles)
    print(dict(stat), "roundabout ways", len(rb), list(rb.items())[:5])

if __name__ == "__main__": main()
