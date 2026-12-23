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
Since the map correction (2026-12-22), with data/base/ present: the trees start again from their ORIGINAL canopy positions every time, then the trees read by eye on the 2026 aerial (observed/trees.json, src "eye";
aerial-true + 0.25, 0.24 m) are used: a canopy tree within 4 m of one moves onto it and takes its crown, an eye tree with no canopy tree is added. A canopy tree is never removed because no eye tree is near;
only inside `tree_areas` of config/seen_fixes.json (roundabout islands, read tree by tree) do the listed trees replace all others.
(a tree of `tree_areas` may stand on the paving of its island)
Trunks may not stand on asphalt, on a sidewalk, inside a building or in a pool: they move to the nearest free spot. `trees_obs` = one letter per tree of trees_v2: "." not read,
b broadleaf, p palm, c cypress, o olive/grey, n bare, u unsure (add_tree_species.py uses it).
Report: reports/trees_fix_a.md"""
import collections, json, os, sys
import numpy as np, shapely, shapely.ops
from pyproj import Transformer
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union
from shapely.strtree import STRtree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tilelib as L, basemap as BM, seen as SN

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

OBS = {"broadleaf": "b", "palm": "p", "cypress_columnar": "c", "olive_grey": "o", "bare": "n", "unsure": "u"}
def original_and_seen(tiles):
    """trees_v2 = [x, y, r, letter] from the base and the eye readings; returns counts"""
    from scipy.spatial import cKDTree
    base = BM.layer("trees"); T0 = [list(t) + ["."] for v in base.values() for t in v.get("trees_v2", [])]
    eye = [[t[0] + BM.PAR[0], t[1] + BM.PAR[1], round(t[2] / 2, 1), OBS[t[3]]] for t in json.load(open(L.D + "/observed/trees.json"))["trees"] if t[4] == "eye" and not SN.near("no_tree", t[0] + BM.PAR[0], t[1] + BM.PAR[1], 1.5)]
    A, B = cKDTree([t[:2] for t in T0]), cKDTree([t[:2] for t in eye]); pairs = sorted((float(np.hypot(T0[i][0] - eye[j][0], T0[i][1] - eye[j][1])), i, j) for i, q in enumerate(A.query_ball_tree(B, 4.0)) for j in q); ui, uj = set(), set()
    for d, i, j in pairs:
        if i in ui or j in uj: continue
        ui.add(i); uj.add(j); T0[i] = eye[j]
    add = [t for j, t in enumerate(eye) if j not in uj]
    isl = SN.FIX.get("tree_areas", [])      # small places read tree by tree (roundabout islands): these trees and no others
    out_ = lambda t: not any(np.hypot(t[0] - q["at"][0] - BM.PAR[0], t[1] - q["at"][1] - BM.PAR[1]) < q["r"] for q in isl)
    T0 = [t for t in T0 if out_(t)] + [[t[0] + BM.PAR[0], t[1] + BM.PAR[1], t[2], t[3]] for q in isl for t in q["trees"]]; add = [t for t in add if out_(t)]
    for T in tiles.values():
        T["trees_v2"] = []; [T.pop(q, None) for q in ("ring_trees", "ring_trees_v2")]
    for k, v in base.items():
        if v.get("ring_trees_v2"): tiles[k]["ring_trees_v2"] = [list(t) for t in v["ring_trees_v2"]]; tiles[k]["ring_trees"] = []
    PA = Polygon(L.load_index()["playarea"]["polygon"]); shapely.prepare(PA); n = 0
    for t in T0 + [t for t in add if PA.contains(Point(t[0], t[1]))]:
        k = BM.tile_of(t[0], t[1]); n += k in tiles
        if k in tiles: tiles[k]["trees_v2"].append([rnd(t[0]), rnd(t[1]), *t[2:]])
    return {"original": len(T0), "moved onto a seen tree": len(ui), "added": n - len(T0)}

def main():
    idx = L.load_index(); tiles = L.load_tiles(idx); based = original_and_seen(tiles) if BM.exists() else None
    car, sw, bld, pool = [], [], [], []
    for T in tiles.values():
        car += [L.asphalt(r) for r in T["roads"] if r["kind"] in CAR]
        if based: pool += [Polygon(a["ring"]).buffer(0.4) for a in T["areas"] if a["kind"] == "pool"]
        sw += [LineString(r["pts"]).buffer(r["w"] / 2) for r in T["sidewalks"]]
        bld += [Polygon(b["ring"]).buffer(0.3) for b in T["buildings"]]
    if based: pool += SN.bay_areas(tiles)      # nor in a parking row seen from above
    U = unary_union(car + sw + bld + pool).buffer(MARGIN)       # forbidden for trunks (road/sidewalk/building plus margin)
    Uc = unary_union(car + sw + (bld + pool if based else []))                              # the surfaces trunks may not stand on
    U = unary_union([Polygon(g.exterior, [h for h in g.interiors if Polygon(h).area > 4]) for g in getattr(U, "geoms", [U])])      # slivers between a lane and its parking strip are no place for a tree
    Ug = list(getattr(U, "geoms", [U])); Utree = STRtree(Ug); shapely.prepare(Uc); shapely.prepare(U)
    allt = np.array([(t[0], t[1]) for T in tiles.values() for t in (T.get("trees_v2") or [])] or [[0, 0]])
    before = stats(allt, car, sw)
    Ucar = unary_union(car); shapely.prepare(Ucar); isl = {(rnd(t[0] + BM.PAR[0]), rnd(t[1] + BM.PAR[1])) for a in SN.FIX.get("tree_areas", []) for t in a["trees"]} if based else set()      # a tree seen on a small paved island stays there: only asphalt moves it
    moved, far, outq = 0, [], collections.defaultdict(list)
    for k, T in tiles.items():
        for key in ("trees_v2", "ring_trees_v2"):
            src = T.get(key) or []; keep = []
            for x, y, r, *o in src:
                p = Point(x, y)
                if not Uc.contains(p) or ((x, y) in isl and not Ucar.contains(p)): keep.append([x, y, r, *o]); continue
                cand = [Ug[j] for j in Utree.query(p, predicate="within")] or [U]
                bd = cand[0].boundary
                # nearest point on the boundary of the forbidden zone that does not lie in another forbidden piece
                q = shapely.ops.nearest_points(p, bd)[1]
                nx, ny = q.x, q.y
                if U.contains(Point(nx, ny)):   # on a shared border: step a hair outward
                    nx, ny = nx + (nx - x) * 0.02, ny + (ny - y) * 0.02
                if based and Uc.intersects(Point(rnd(nx), rnd(ny))):      # still blocked: the nearest free spot around the old place
                    nx, ny = next(((x + d_ * np.cos(t_), y + d_ * np.sin(t_)) for d_ in np.arange(0.5, 20, 0.5) for t_ in np.arange(0, 2 * np.pi, np.pi / 12) if not U.contains(Point(x + d_ * np.cos(t_), y + d_ * np.sin(t_)))), (nx, ny))
                d = float(np.hypot(nx - x, ny - y)); moved += 1
                if d > MAXMOVE: far.append((round(d, 1), k, round(x), round(y)))
                nk = (int(nx // 256), int(ny // 256))
                rec = [rnd(nx), rnd(ny), r, *o]
                if nk != k and nk in tiles: outq[(nk, key)].append(rec)
                else: keep.append(rec)
            T[key] = keep
    for (nk, key), recs in outq.items(): tiles[nk].setdefault(key, []).extend(recs)
    if based:
        for T in tiles.values(): T["trees_obs"] = "".join(t[3] for t in T["trees_v2"]); T["trees_v2"] = [t[:3] for t in T["trees_v2"]]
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
{f"Before that, from the base: {based}." if based else ""}
`trees_complete`: {len(cov)} of {ntiles} tiles touching the play area (was 63). Not fully covered by the canopy extract: {len(partial)} partly {partial}, {len(nocov)} not at all {nocov}.
Ring-only tiles are not flagged (the ring zone was cut from the old extract; only 25 ring trees exist until the canopy is re-extracted).
"""
    open(L.D + "/reports/trees_fix_a.md", "w").write(rep); print(rep)

if __name__ == "__main__": main()
