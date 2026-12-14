#!/usr/bin/env python3
"""Trees fix A, data side (owner decision 2026-12-14). Re-runnable, runs on trimmed data.
1. Trunks whose centre is on a car-road or sidewalk surface (road width / 2, sidewalk width / 2) move to the nearest point
   0.6 m beyond the union of road surfaces, sidewalks and building footprints (so never into a building or another road).
   Radius is kept. A tree that crosses into another existing tile moves to that tile's list. Trees on footways and
   tracks stay. Moves over 8 m are listed in the report (they are kept).
2. `trees_complete: true` on every tile touching the play area where the canopy extract covers the whole tile (canopy
   was extracted for the old town boundary + 500 m inside the lat/lon box of extract_canopy.py). Ring-only tiles are not
   flagged: the ring zone was cut from the old extract and holds only a few trees until the canopy is re-extracted.
   Tiles touching the play area that are not fully covered get `trees_complete` removed and are listed in the report.
Report: reports/trees_fix_a.md"""
import collections, json, os, sys
import numpy as np, shapely, shapely.ops
from pyproj import Transformer
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union
from shapely.strtree import STRtree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tilelib as L

CAR = {"motorway", "motorway_link", "trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link", "tertiary", "tertiary_link",
       "unclassified", "residential", "living_street", "service"}
MARGIN, MAXMOVE = 0.6, 8.0
O = json.load(open(L.D + "/config/params.json"))["origin"]
fwd = Transformer.from_crs("EPSG:4326", f"+proj=tmerc +lat_0={O['lat']} +lon_0={O['lon']} +k=1 +x_0=0 +y_0=0 +datum=WGS84 +units=m", always_xy=True)
rnd = lambda v: round(float(v), 1)

def stats(trees, surf_car, surf_sw):
    """(on car road, on sidewalk only) counts"""
    if not len(trees): return 0, 0
    P = shapely.points(trees[:, 0], trees[:, 1])
    car = set(STRtree(surf_car).query(P, predicate="within")[0]) if surf_car else set()
    sw = set(STRtree(surf_sw).query(P, predicate="within")[0]) if surf_sw else set()
    return len(car), len(sw - car)

def main():
    idx = L.load_index(); tiles = L.load_tiles(idx)
    car, sw, bld = [], [], []
    for T in tiles.values():
        car += [LineString(r["pts"]).buffer(r["w"] / 2) for r in T["roads"] if r["kind"] in CAR]
        sw += [LineString(r["pts"]).buffer(r["w"] / 2) for r in T["sidewalks"]]
        bld += [Polygon(b["ring"]).buffer(0.3) for b in T["buildings"]]
    U = unary_union(car + sw + bld).buffer(MARGIN)       # forbidden for trunks (road/sidewalk/building plus margin)
    Uc = unary_union(car + sw)                              # the surfaces trunks may not stand on
    Utree = STRtree([g for g in getattr(U, "geoms", [U])]); Ug = list(getattr(U, "geoms", [U]))
    allt = np.array([(t[0], t[1]) for T in tiles.values() for t in (T.get("trees_v2") or [])] or [[0, 0]])
    before = stats(allt, car, sw)
    moved, far, outq = 0, [], collections.defaultdict(list)
    for k, T in tiles.items():
        for key in ("trees_v2", "ring_trees_v2"):
            src = T.get(key) or []; keep = []
            for x, y, r in src:
                p = Point(x, y)
                if not Uc.contains(p): keep.append([x, y, r]); continue
                cand = [g for g in Ug if g.contains(p)] or [U]
                bd = cand[0].boundary
                # nearest point on the boundary of the forbidden zone that does not lie in another forbidden piece
                q = shapely.ops.nearest_points(p, bd)[1]
                nx, ny = q.x, q.y
                if U.contains(Point(nx, ny)):   # on a shared border: step a hair outward
                    nx, ny = nx + (nx - x) * 0.02, ny + (ny - y) * 0.02
                d = float(np.hypot(nx - x, ny - y)); moved += 1
                if d > MAXMOVE: far.append((round(d, 1), k, round(x), round(y)))
                nk = (int(nx // 256), int(ny // 256))
                rec = [rnd(nx), rnd(ny), r]
                if nk != k and nk in tiles: outq[(nk, key)].append(rec)
                else: keep.append(rec)
            T[key] = keep
    for (nk, key), recs in outq.items(): tiles[nk].setdefault(key, []).extend(recs)
    for T in tiles.values():          # rebuild the plain position arrays from the v2 arrays (same order)
        T["trees"] = [[a, b] for a, b, _ in T.get("trees_v2", [])]
        if "ring_trees_v2" in T: T["ring_trees"] = [[a, b] for a, b, _ in T["ring_trees_v2"]]
        if "ring_trees" in T and not T.get("ring_trees"): T.pop("ring_trees"); T.pop("ring_trees_v2", None)
    # canopy coverage: old town polygon + 500 m, inside the lat/lon box of extract_canopy.py
    (x0, y0), (x1, y1) = fwd.transform(34.8590, 32.2370), fwd.transform(34.9030, 32.2985)
    C = Polygon(idx["town_polygon"]).buffer(500).intersection(box(x0, y0, x1, y1))
    PA = Polygon(idx["playarea"]["polygon"]); cov, partial, nocov = [], [], []
    for e in idx["tiles"]:
        T = tiles[(e["ix"], e["iy"])]; tb = box(e["ix"] * 256, e["iy"] * 256, (e["ix"] + 1) * 256, (e["iy"] + 1) * 256)
        if not e["in_town"]: T.pop("trees_complete", None); continue
        part = tb.intersection(C).area / tb.area
        if part >= 0.999: T["trees_complete"] = True; cov.append((e["ix"], e["iy"]))
        else:
            T.pop("trees_complete", None); (partial if part > 0 else nocov).append((e["ix"], e["iy"], round(part, 2)))
    allt = np.array([(t[0], t[1]) for T in tiles.values() for t in (T.get("trees_v2") or [])] or [[0, 0]])
    after = stats(allt, car, sw)
    L.save_tiles(idx, tiles)
    ntiles = sum(1 for e in idx["tiles"] if e["in_town"])
    rep = f"""# Trees fix A (data/scripts/fix_tree_positions.py)
Trunks on a car-road surface: {before[0]} -> {after[0]}; on a sidewalk only: {before[1]} -> {after[1]}. Moved: {moved} (radius kept, to 0.6 m beyond roads, sidewalks and buildings). Moves over {MAXMOVE:.0f} m: {len(far)} {sorted(far, reverse=True)[:10]}.
`trees_complete`: {len(cov)} of {ntiles} tiles touching the play area (was 63). Not fully covered by the canopy extract: {len(partial)} partly {partial}, {len(nocov)} not at all {nocov}.
Ring-only tiles are not flagged (the ring zone was cut from the old extract; only 25 ring trees exist until the canopy is re-extracted).
"""
    open(L.D + "/reports/trees_fix_a.md", "w").write(rep); print(rep)

if __name__ == "__main__": main()
