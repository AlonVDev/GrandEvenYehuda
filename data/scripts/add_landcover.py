#!/usr/bin/env python3
"""Land cover details (realistic-world plan, map item 7). Re-runnable on trimmed data, after fix_tree_positions.py; reads raw/landcover.json (fetch_landcover.py, optional).
Pieces of one field share an id (suffix _pN is stripped); decisions are per field.
 - Orchards: new areas of kind `orchard` (`src: "rule_orchard"`) laid ON TOP of the farmland field: dense canopy-tree clusters inside farmland (30 m grid, 5+ trees per cell, merged, 4000 m2 or more, 25+ trees). `row_share` = share of neighbour vectors within 10 degrees of `row_dir` (a hex lattice from the k-means split gives about 0.33, real rows more); the orchard test no longer needs rows.
   `row_dir` (degrees from +x counter-clockwise, 0-180: the direction the rows run) and `row_spacing` (m, between rows) come from the neighbour directions of the trees.
   Caveat: the canopy was split into trees by k-means (regular spacing), so row spacing there is partly an artefact.
 - `ploughed` areas (WorldCover crop inside farmland, 1500 m2 or more, outside orchards; `row_dir` = long side of the patch, a guess) and `bare_soil` areas (WorldCover barren,
   800 m2 or more, outside every mapped open area, building and orchard); `src: "worldcover"`. No sand exists in the sources for this town. Needs raw/landcover.json.
 - Sports: pitch/sports areas get `sport_guess` from size and shape (football, basketball, tennis, other; `sport_src: "rule"`); a named pump track is `pumptrack`.
Records keep their old fields; the game ignores the new ones until it reads them."""
import collections, hashlib, json, math, os, re, sys
import numpy as np
from shapely import wkt
from shapely.geometry import MultiPoint, Point, Polygon, box
from shapely.ops import transform, unary_union
from shapely.geometry.polygon import orient
from shapely.strtree import STRtree
from pyproj import Transformer
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tilelib as L
O = json.load(open(L.D + "/config/params.json"))["origin"]
fwd = Transformer.from_crs("EPSG:4326", f"+proj=tmerc +lat_0={O['lat']} +lon_0={O['lon']} +k=1 +x_0=0 +y_0=0 +datum=WGS84 +units=m", always_xy=True)
tf = lambda g: transform(lambda x, y, z=None: fwd.transform(x, y), g)
rnd = lambda v: round(float(v), 1)
base = lambda i: re.sub(r"(_p\d+)+$", "", i)
SOIL = {"crop": "ploughed", "barren": "bare_soil", "grass": "dry_grass", "shrub": "scrub"}
OPEN = {"park", "forest", "pitch", "sports", "parking", "playground", "cemetery", "water", "pool", "grass", "nature", "scrub", "square", "construction", "industrial", "commercial", "education", "religious"}

def polys_of(g):
    if g.is_empty: return []
    return [g] if g.geom_type == "Polygon" else [x for x in getattr(g, "geoms", []) if x.geom_type == "Polygon"]

def rows_of(pts):
    """dominant direction (deg 0-180) and share of neighbour vectors within 10 deg of it; typical row spacing"""
    a = np.array(pts); ang = []; dist = []
    for i in range(len(a)):
        d = np.hypot(*(a - a[i]).T); idx = np.argsort(d)[1:5]
        for j in idx:
            if d[j] <= 14: ang.append(math.degrees(math.atan2(a[j][1] - a[i][1], a[j][0] - a[i][0])) % 180); dist.append(d[j])
    if len(ang) < 30: return None
    ang = np.array(ang); best = (0, 0)
    for c in range(0, 180, 2):
        dd = np.minimum(abs(ang - c), 180 - abs(ang - c)); share = float((dd <= 10).mean())
        if share > best[0]: best = (share, c)
    return best[1], best[0], float(np.median(dist))

def main():
    idx = L.load_index(); tiles = L.load_tiles(idx); stat = collections.Counter()
    fields = collections.defaultdict(list)
    for k, T in tiles.items():
        for a in T["areas"]:
            if a["kind"] == "farmland": fields[base(a["id"])].append((k, a))
    trees = [(t[0], t[1]) for T in tiles.values() for t in (T.get("trees_v2") or [])] + [(t[0], t[1]) for T in tiles.values() for t in (T.get("ring_trees_v2") or [])]
    tp = STRtree([Point(x, y) for x, y in trees])
    lc = []; lcp = None
    path = L.D + "/raw/landcover.json"
    if os.path.exists(path):
        lc = [(tf(wkt.loads(r["wkt"])), r["subtype"]) for r in json.load(open(path))["polys"]]; lcp = STRtree([g for g, _ in lc])
    farm = unary_union([Polygon(a["ring"], a.get("holes") or []).buffer(0) for pcs in fields.values() for _, a in pcs]) if fields else Polygon()
    for T in tiles.values(): T["areas"] = [a for a in T["areas"] if a.get("src") not in ("worldcover", "rule_orchard")]
    for pcs in fields.values():
        for _, a in pcs:
            for key in ("row_dir", "row_dir_src", "row_spacing", "soil", "soil_src", "cover"): a.pop(key, None)
    ids = lambda pre, g: pre + hashlib.md5(f"{g.centroid.x:.0f},{g.centroid.y:.0f}".encode()).hexdigest()[:8]
    def put(g, rec):      # split a polygon over the tiles it touches
        for e in idx["tiles"]:
            tb = box(e["ix"] * 256, e["iy"] * 256, (e["ix"] + 1) * 256, (e["iy"] + 1) * 256)
            for pg in polys_of(g.intersection(tb)):
                if pg.area < 20: continue
                d = dict(rec); d["ring"] = [[rnd(x), rnd(y)] for x, y in list(orient(pg, 1.0).exterior.coords)[:-1]]
                if pg.interiors: d["holes"] = [[[rnd(x), rnd(y)] for x, y in list(i.coords)[:-1]] for i in pg.interiors]
                if len(idx["tiles"]) and (e["ix"], e["iy"]) in tiles: tiles[(e["ix"], e["iy"])]["areas"].append(d)
    # orchards: dense, row-like tree clusters inside farmland (30 m grid, >= 5 trees per cell, merged, >= 4000 m2, >= 25 trees, row share >= 0.4)
    cells = collections.defaultdict(list)
    for x, y in trees:
        if farm.contains(Point(x, y)): cells[(int(x // 30), int(y // 30))].append((x, y))
    dense = unary_union([box(i * 30, j * 30, i * 30 + 30, j * 30 + 30) for (i, j), v in cells.items() if len(v) >= 5]) if cells else Polygon()
    for g in polys_of(dense.buffer(6).buffer(-4).intersection(farm)):
        if g.area < 4000: continue
        inside = [t for t in trees if g.contains(Point(*t))]
        if len(inside) < 25: continue
        r = rows_of(inside)
        if not r: continue
        rec = {"id": ids("orc_", g), "kind": "orchard", "row_dir": r[0], "row_dir_src": "rule", "row_share": round(r[1], 2), "row_spacing": round(r[2], 1), "trees": len(inside), "src": "rule_orchard"}
        put(g, rec); stat["orchards"] += 1; stat["orchards with clear rows (share >= 0.4)"] += r[1] >= 0.4
    # ploughed fields and bare soil from WorldCover (10 m)
    if lc:
        PA = Polygon(idx["playarea"]["polygon"]).buffer(idx["playarea"]["ring_m"], join_style=2)
        orchards = unary_union([Polygon(a["ring"]).buffer(0) for T in tiles.values() for a in T["areas"] if a["kind"] == "orchard"])
        mapped = unary_union([Polygon(a["ring"]).buffer(0) for T in tiles.values() for a in T["areas"] if a["kind"] in OPEN]); bld = unary_union([Polygon(b["ring"]) for T in tiles.values() for b in T["buildings"]])
        for g, sub in lc:
            if sub not in ("barren", "crop") or not g.intersects(PA): continue
            g = g.intersection(PA)
            if sub == "crop": g = g.intersection(farm).difference(orchards)
            else: g = g.difference(mapped).difference(bld).difference(orchards)
            for pg in polys_of(g):
                if pg.area < (1500 if sub == "crop" else 800): continue
                co = list(pg.minimum_rotated_rectangle.exterior.coords); e = max(range(4), key=lambda i: math.hypot(co[i + 1][0] - co[i][0], co[i + 1][1] - co[i][1]))
                rec = {"id": ids("wc_", pg), "kind": "ploughed" if sub == "crop" else "bare_soil", "src": "worldcover"}
                if sub == "crop": rec["row_dir"] = round(math.degrees(math.atan2(co[e + 1][1] - co[e][1], co[e + 1][0] - co[e][0])) % 180); rec["row_dir_src"] = "rule"
                put(pg, rec); stat[rec["kind"] + " patches"] += 1
    # sports guess
    for T in tiles.values():
        for a in T["areas"]:
            if a["kind"] not in ("pitch", "sports"): continue
            pg = Polygon(a["ring"]); mr = pg.minimum_rotated_rectangle; co = list(mr.exterior.coords)
            s1, s2 = math.hypot(co[1][0] - co[0][0], co[1][1] - co[0][1]), math.hypot(co[2][0] - co[1][0], co[2][1] - co[1][1]); lo, hi = min(s1, s2), max(s1, s2); area = pg.area
            if a.get("name") and "פאמפ" in a["name"]: sp = "pumptrack"
            elif area >= 3500 and 1.3 <= hi / max(lo, 1) <= 2.2: sp = "football"
            elif 300 <= area <= 560 and 1.4 <= hi / max(lo, 1) <= 2.2: sp = "basketball"
            elif 560 < area <= 900 and 1.6 <= hi / max(lo, 1) <= 2.4: sp = "tennis"
            else: sp = "other"
            a["sport_guess"] = sp; a["sport_src"] = "rule"; stat["sport " + sp] += 1
    L.save_tiles(idx, tiles); print(dict(stat))

if __name__ == "__main__": main()
