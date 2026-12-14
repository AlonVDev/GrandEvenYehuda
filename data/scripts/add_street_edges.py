#!/usr/bin/env python3
"""buildings[].street_edge (generator plan): the footprint edge that faces the nearest car road within 40 m.
`street_edge: {"i": edge index (edge i runs from ring[i] to ring[(i+1) % n]), "road": road id, "d": distance in metres from the edge midpoint to the road
centreline}`, or `null` when no car road is within 40 m. Facing = the outward normal (rings are counter-clockwise) points toward the road. Edges under 1.5 m
are ignored. Re-runnable, on trimmed data. One edge only; long frontages with several edges are the generator's job."""
import collections, os, sys
import numpy as np
from shapely.geometry import LineString, Point
from shapely.ops import nearest_points
from shapely.strtree import STRtree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tilelib as L
CAR = {"motorway", "motorway_link", "trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link", "tertiary", "tertiary_link",
       "unclassified", "residential", "living_street", "service"}
MAXD = 40.0

def main():
    idx = L.load_index(); tiles = L.load_tiles(idx)
    roads = [(r["id"], LineString(r["pts"])) for T in tiles.values() for r in T["roads"] if r["kind"] in CAR]
    rt = STRtree([g for _, g in roads]); n_yes = n_no = 0; kinds = collections.Counter()
    for T in tiles.values():
        for b in T["buildings"]:
            ring = b["ring"]; n = len(ring); best = None
            for i in range(n):
                (x0, y0), (x1, y1) = ring[i], ring[(i + 1) % n]; ln = ((x1 - x0) ** 2 + (y1 - y0) ** 2) ** .5
                if ln < 1.5: continue
                mid = Point((x0 + x1) / 2, (y0 + y1) / 2); nx, ny = (y1 - y0) / ln, -(x1 - x0) / ln
                for j in rt.query(mid.buffer(MAXD)):
                    q = nearest_points(mid, roads[j][1])[1]; d = mid.distance(q)
                    if d > MAXD or (q.x - mid.x) * nx + (q.y - mid.y) * ny <= 0: continue
                    if best is None or d < best[0] - 0.05 or (abs(d - best[0]) <= 0.05 and ln > best[3]): best = (d, i, roads[j][0], ln)
            if best: b["street_edge"] = {"i": best[1], "road": best[2], "d": round(best[0], 1)}; n_yes += 1
            else: b["street_edge"] = None; n_no += 1
    L.save_tiles(idx, tiles)
    print(f"street_edge set on {n_yes} buildings, null on {n_no}")

if __name__ == "__main__": main()
