#!/usr/bin/env python3
"""Narrow sidewalks that run into a building (the building stays). Re-runnable, after road_widths.py and before use_parcels.py. A piece whose centre line comes closer to a
building than half its width gets w = max(0.8, 2 * distance); the stretches closer than 0.45 m to a building are cut out. Report: reports/fit_sidewalks.md"""
import os, sys
from shapely.geometry import LineString, Polygon
from shapely.ops import unary_union
from shapely.strtree import STRtree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tilelib as L
rnd = lambda v: round(float(v), 1)
def main():
    idx = L.load_index(); tiles = L.load_tiles(idx)
    bl = [Polygon(b["ring"]).buffer(0) for T in tiles.values() for b in T["buildings"]]; bt = STRtree(bl); narrowed = cut = 0; hit = set()
    for T in tiles.values():
        out = []
        for s in T["sidewalks"]:
            ls = LineString(s["pts"]); near = [j for j in bt.query(ls.buffer(s["w"] / 2))]
            dmin = min((bl[j].distance(ls) for j in near), default=99.0)
            if dmin >= s["w"] / 2 - 0.02: out.append(s); continue
            hit.update(j for j in near if bl[j].distance(ls) < s["w"] / 2 - 0.02); narrowed += 1; s["w"] = max(0.8, round(2 * int(dmin * 10) / 10, 1))
            rest = ls.difference(unary_union([bl[j].buffer(0.45) for j in near]))
            parts = [rest] if rest.geom_type == "LineString" else list(getattr(rest, "geoms", []))
            if len(parts) == 1 and abs(parts[0].length - ls.length) < 0.05: out.append(s); continue
            cut += 1
            for n, p in enumerate(q for q in parts if q.length >= 1.5):
                out.append({**s, "id": f"{s['id']}c{n}", "pts": [[rnd(x), rnd(y)] for x, y in p.coords]})
        T["sidewalks"] = out
    L.save_tiles(idx, tiles)
    msg = f"# Sidewalks fitted to buildings (fit_sidewalks.py)\nSidewalk pieces narrowed: {narrowed} (of which cut through where nearer than 0.45 m: {cut}); buildings involved: {len(hit)}.\n"
    if narrowed: open(L.D + "/reports/fit_sidewalks.md", "w").write(msg)
    print(msg)
if __name__ == "__main__": main()
