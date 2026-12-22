#!/usr/bin/env python3
"""Kerb lines (realistic-world plan, map item 4). Re-runnable, after add_crossings.py and add_gates.py. Tile field `kerbs[]`:
 {id, road (road id), side "left"|"right" (along the road's pts), pts [[x,y]..], drops [[s0, s1, kind]..], ring?: true}
`pts` = the road edge offset by half the road width; the parts inside the surface of any OTHER car road are cut away, so side-street and driveway-road mouths are open gaps
(corner rounding is the game's job). `drops` = lowered stretches, metres along `pts`: kind "crossing" (3.5 m centred on the crossing line of crossings[] on this road)
and "driveway" (5 m at a plot gate, plots[].gate). Cars roads only; bridges and tunnels have none."""
import collections, math, os, sys
from shapely.geometry import LineString, Point
from shapely.ops import substring, unary_union
from shapely.strtree import STRtree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tilelib as L
CAR = {"motorway", "motorway_link", "trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link", "tertiary", "tertiary_link", "unclassified", "residential", "living_street", "service"}
rnd = lambda v: round(float(v), 1)
def lines_of(g):
    if g.is_empty: return []
    return [g] if g.geom_type == "LineString" else [x for x in getattr(g, "geoms", []) if x.geom_type == "LineString"]

def main():
    idx = L.load_index(); tiles = L.load_tiles(idx)
    roads = [(r, LineString(r["pts"])) for T in tiles.values() for r in T["roads"] if r["kind"] in CAR and not r.get("tunnel") and not r.get("bridge")]
    surf = [L.asphalt(r).buffer(-0.05) for r, g in roads]; st = STRtree(surf)
    cross = [c for T in tiles.values() for c in T["crossings"]]; gates = [p["gate"] for T in tiles.values() for p in T["plots"] if p.get("gate")]
    n = collections.Counter()
    for T in tiles.values():
        T["kerbs"] = []
        for r in T["roads"]:
            if r["kind"] not in CAR or r.get("tunnel") or r.get("bridge"): continue
            ls = LineString(r["pts"]); way = r["id"].split("_p")[0]
            for side, sgn in (("left", 1), ("right", -1)):
                try: o = ls.offset_curve(L.edge_off(r, side) * sgn)
                except Exception: continue
                if o.is_empty: continue
                cut = unary_union([surf[j] for j in st.query(o.buffer(0.1)) if roads[j][0]["id"].split("_p")[0] != way])
                for k, piece in enumerate(lines_of(o.difference(cut))):
                    if piece.length < 2.0: continue
                    drops = []
                    for c in cross:
                        if c["road"] != way: continue
                        q = Point(c["x"], c["y"])
                        if piece.distance(q) > max(L.edge_off(r, side), c["road_w"] / 2) + 1.2: continue
                        s = piece.project(q); drops.append([rnd(max(0, s - 1.75)), rnd(min(piece.length, s + 1.75)), "crossing"])
                    drops.sort()
                    rec = {"id": f"{r['id']}{side[0]}{k}", "road": r["id"], "side": side, "pts": [[rnd(x), rnd(y)] for x, y in piece.coords], "drops": drops}
                    if r.get("ring"): rec["ring"] = True
                    T["kerbs"].append(rec); n["kerbs"] += 1; n["drops_crossing"] += len(drops); 
    allk = [(k, LineString(k["pts"])) for T in tiles.values() for k in T["kerbs"]]; kt = STRtree([g for _, g in allk])
    for gt in gates:     # each gate lowers only the nearest kerb piece
        q = Point(gt["x"], gt["y"]); best = None
        for j in kt.query(q.buffer(8.0)):
            d = allk[j][1].distance(q)
            if d <= 8.0 and (best is None or d < best[0]): best = (d, j)
        if best:
            k, g = allk[best[1]]; s = g.project(q); k["drops"].append([rnd(max(0, s - 2.5)), rnd(min(g.length, s + 2.5)), "driveway"]); k["drops"].sort(); n["drops_driveway"] += 1
    L.save_tiles(idx, tiles); print(dict(n))

if __name__ == "__main__": main()
