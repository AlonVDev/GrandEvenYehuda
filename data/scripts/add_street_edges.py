#!/usr/bin/env python3
"""buildings[].street_edge (generator plan): the footprint edge that faces the nearest car road within 40 m.
`street_edge: {"i": edge index (edge i runs from ring[i] to ring[(i+1) % n]), "road": road id, "d": distance in metres from the edge midpoint to the road
centreline}`, or `null` when no car road is within 40 m. Facing = the outward normal (rings are counter-clockwise) points toward the road. Edges under 5 m are ignored when the building has an edge of 5 m or more (chamfers, notches); among facing edges within 2 m of the nearest one the longest wins. A spec's `main_facade.edge` (data/specs/<id>.json) overrides the choice (`src: "spec"`). Re-runnable, on trimmed data. One edge only; long frontages with several edges are the generator's job."""
import collections, glob, json, os, sys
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
    rt = STRtree([g for _, g in roads]); n_yes = n_no = n_spec = 0; kinds = collections.Counter()
    main = {}
    for f in glob.glob(L.D + "/specs/*.json"):
        sp = json.load(open(f))
        if sp.get("main_facade") and "edge" in sp["main_facade"]: main[sp["id"]] = sp["main_facade"]["edge"]
    for T in tiles.values():
        for b in T["buildings"]:
            ring = b["ring"]; n = len(ring); best = None; cands = []
            lens = [((ring[(i + 1) % n][0] - ring[i][0]) ** 2 + (ring[(i + 1) % n][1] - ring[i][1]) ** 2) ** .5 for i in range(n)]
            minlen = 5.0 if max(lens) >= 5.0 else 1.5
            for i in range(n):
                (x0, y0), (x1, y1) = ring[i], ring[(i + 1) % n]; ln = lens[i]
                if ln < minlen: continue
                mid = Point((x0 + x1) / 2, (y0 + y1) / 2); nx, ny = (y1 - y0) / ln, -(x1 - x0) / ln
                for j in rt.query(mid.buffer(MAXD)):
                    q = nearest_points(mid, roads[j][1])[1]; d = mid.distance(q)
                    if d > MAXD or (q.x - mid.x) * nx + (q.y - mid.y) * ny <= 0: continue
                    cands.append((d, i, roads[j][0], ln))
            if cands:
                dmin = min(c[0] for c in cands); best = max((c for c in cands if c[0] <= dmin + 2.0), key=lambda c: (c[3], -c[0]))
            if b["id"] in main and main[b["id"]] < n:
                i = main[b["id"]]; (x0, y0), (x1, y1) = ring[i], ring[(i + 1) % n]; mid = Point((x0 + x1) / 2, (y0 + y1) / 2)
                j = min(rt.query(mid.buffer(MAXD * 3)), key=lambda j: roads[j][1].distance(mid), default=None)
                b["street_edge"] = {"i": i, "road": roads[j][0] if j is not None else (best[2] if best else None), "d": round(roads[j][1].distance(mid), 1) if j is not None else None, "src": "spec"}; n_yes += 1; n_spec += 1
            elif best: b["street_edge"] = {"i": best[1], "road": best[2], "d": round(best[0], 1)}; n_yes += 1
            else: b["street_edge"] = None; n_no += 1
    L.save_tiles(idx, tiles)
    print(f"street_edge set on {n_yes} buildings ({n_spec} from specs), null on {n_no}")

if __name__ == "__main__": main()
