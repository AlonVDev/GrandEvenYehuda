#!/usr/bin/env python3
"""Trim data/chunks, data/buildings and the road graph to the play area (config/playarea.geojson).

Run after build_tiles.py and build_records.py (see build_all.sh); then run build_skyline.py and make_sample.py.
No network except the Copernicus DEM (data/raw/dem.tif, from fetch_dem.py) for ring tiles that do not exist yet.

Rules (owner decisions 2026-12-14):
- Play area P = playarea polygon. Ring zone = P buffered by ring_m (200 m) minus P.
- Inside P: nothing changes (all features kept whole, ids unchanged).
- Ring zone: NO buildings. Kept: roads of every class, sidewalks, traffic signals/crossings, areas (fields, parks,
  woods, water), trees, terrain, and road-furniture POIs (highway:* and public_transport:*). Other POIs are dropped.
- Everything outside P is marked: arrays get `ring: true` on each record (roads/sidewalks/areas/pois/traffic are split
  at the edge of P, so a record is either inside or ring); trees outside P move to `ring_trees` / `ring_trees_v2`.
- Tiles that do not touch P get `ring: true` (index entry and tile). Tiles touching neither P nor the ring are deleted.
- `in_town` in the index now means "tile touches the play area". Every remaining building is inside P, so
  `outside_town` is false everywhere (field kept for compatibility).
- Road graph: edges are clipped at the ring edge (new dead-end nodes get negative ids); an edge entirely outside P has
  `ring: true`; an edge crossing the edge of P has `ring: true, crosses_edge: true`; top-level `ring_nodes` lists nodes outside P.
Not repeatable on already-trimmed data: rebuild first (build_tiles.py, build_records.py) or `git checkout pre-trim -- data`.
"""
import collections, glob, hashlib, json, os, sys, zlib
import numpy as np
from shapely.geometry import LineString, Point, Polygon, box
from shapely.geometry.polygon import orient

D = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
CH = D + "/chunks"
TS = 256
PARAM = json.load(open(D + "/config/params.json")); O = PARAM["origin"]
gj = json.load(open(D + "/config/playarea.geojson"))
feat = [f for f in gj["features"] if f["properties"]["name"] == "playarea"][0]
P = Polygon(feat["properties"]["local_m"])
RING = float(feat["properties"].get("ring_m", 200))
PB = P.buffer(RING, join_style=2)
RZ = PB.difference(P)
idx = json.load(open(CH + "/index.json"))
if "playarea" in idx:
    sys.exit("index.json already has `playarea`: data is trimmed. Rebuild first or `git checkout pre-trim -- data`.")
rnd = lambda v: round(float(v), 1)
tbox = lambda ix, iy: box(ix * TS, iy * TS, (ix + 1) * TS, (iy + 1) * TS)
sha = lambda b: hashlib.sha1(b).hexdigest()[:12]
dump = lambda o: json.dumps(o, separators=(",", ":"), ensure_ascii=False).encode()
ROAD_POI = ("highway:", "public_transport:")

# ---------- helpers ----------
def lines_of(g):
    if g.is_empty: return []
    if g.geom_type == "LineString": return [g]
    return [x for x in getattr(g, "geoms", []) if x.geom_type == "LineString"]

def polys_of(g):
    if g.is_empty: return []
    if g.geom_type == "Polygon": return [g]
    return [x for x in getattr(g, "geoms", []) if x.geom_type == "Polygon"]

def split_line(r, min_len=2.0):
    """Split one road/sidewalk record at P and at the ring edge. Returns records (ring flag set outside P)."""
    ls = LineString(r["pts"])
    if P.contains(ls): return [r]
    key = {(round(x, 1), round(y, 1)): i for i, (x, y) in enumerate(r["pts"])}
    nodes = r.get("nodes"); deck = r.get("deck")
    pieces = [(g, False) for g in lines_of(ls.intersection(P))] + [(g, True) for g in lines_of(ls.intersection(RZ))]
    out = []
    for g, ring in pieces:
        if g.length < min_len: continue
        pts = [[rnd(x), rnd(y)] for x, y in g.coords]
        q = {k: v for k, v in r.items() if k not in ("pts", "nodes", "deck")}
        q["pts"] = pts
        if nodes is not None:
            q["nodes"] = [nodes[key[(x, y)]] if (x, y) in key else None for x, y in pts]
        if deck:
            zs = deck.get("z_cm")
            if zs:
                kv = np.array([[a, b] for a, b in r["pts"]])
                q["deck"] = {**{k: v for k, v in deck.items() if k != "z_cm"},
                             "z_cm": [zs[key[(x, y)]] if (x, y) in key else zs[int(np.argmin(((kv - [x, y]) ** 2).sum(1)))] for x, y in pts]}
        if ring: q["ring"] = True
        out.append(q)
    if len(out) > 1:
        for k, q in enumerate(out): q["id"] = f"{r['id']}_p{k}"
    return out

def split_area(a):
    ring = Polygon(a["ring"], a.get("holes") or []).buffer(0)
    out = []
    for geom, flag in ((ring.intersection(P), False), (ring.intersection(RZ), True)):
        for pg in polys_of(geom):
            if pg.area < 2: continue
            pg = orient(pg, 1.0)
            q = {k: v for k, v in a.items() if k not in ("ring", "holes")}
            q["ring"] = [[rnd(x), rnd(y)] for x, y in list(pg.exterior.coords)[:-1]]
            if pg.interiors: q["holes"] = [[[rnd(x), rnd(y)] for x, y in list(i.coords)[:-1]] for i in pg.interiors]
            if flag: q["ring_zone"] = True   # (`ring` is already the polygon ring in area records)
            out.append(q)
    if len(out) > 1:
        for k, q in enumerate(out): q["id"] = f"{a['id']}_p{k}"
    return out

def pt_zone(x, y):
    p = Point(x, y)
    return "in" if P.contains(p) else ("ring" if PB.contains(p) else None)

# ---------- terrain for ring tiles that do not exist yet ----------
_dem = None
def elev_grid(ix, iy):
    global _dem
    import rasterio
    from pyproj import Transformer
    if _dem is None:
        src = rasterio.open(D + "/raw/dem.tif")
        inv = Transformer.from_crs(f"+proj=tmerc +lat_0={O['lat']} +lon_0={O['lon']} +k=1 +x_0=0 +y_0=0 +datum=WGS84 +units=m", "EPSG:4326", always_xy=True)
        _dem = (src, src.read(1).astype(float), inv)
    src, arr, inv = _dem
    n = PARAM["terrain_grid"]; step = TS / (n - 1)
    gx, gy = np.meshgrid(ix * TS + np.arange(n) * step, iy * TS + np.arange(n) * step)
    lon, lat = inv.transform(gx.ravel(), gy.ravel())
    c, r = ~src.transform * (np.array(lon), np.array(lat)); c -= 0.5; r -= 0.5
    c0 = np.clip(np.floor(c).astype(int), 0, arr.shape[1] - 2); r0 = np.clip(np.floor(r).astype(int), 0, arr.shape[0] - 2)
    fc = np.clip(c - c0, 0, 1); fr = np.clip(r - r0, 0, 1)
    z = arr[r0, c0] * (1 - fc) * (1 - fr) + arr[r0, c0 + 1] * fc * (1 - fr) + arr[r0 + 1, c0] * (1 - fc) * fr + arr[r0 + 1, c0 + 1] * fc * fr
    return [int(round(v * 100)) for v in z]

# ---------- tiles ----------
old_files = {t["file"] for t in idx["tiles"]}
before = collections.Counter(); after = collections.Counter(); cls_count = collections.Counter()
entries = []; kept_ids = set(); new_tiles = []; gz_before = sum(t["gzip_bytes"] for t in idx["tiles"])
TAGS = ("roads", "sidewalks", "buildings", "areas", "pois", "traffic", "trees")
for e in idx["tiles"]:
    path = f"{CH}/{e['file']}"; T = json.load(open(path)); tb = tbox(e["ix"], e["iy"])
    for k in TAGS: before[k] += len(T[k])
    in_p = P.intersection(tb).area > 1
    in_pb = PB.intersection(tb).area > 1
    if not in_pb:
        os.remove(path); cls_count["dropped"] += 1; continue
    cls_count["clipped" if in_p and not P.contains(tb) else "kept" if in_p else "ring"] += 1
    T["buildings"] = [b for b in T["buildings"] if P.contains(Polygon(b["ring"]).centroid)]
    for b in T["buildings"]: b["outside_town"] = False; kept_ids.add(b["id"])
    roads = []; [roads.extend(split_line(r)) for r in T["roads"]]; T["roads"] = roads
    sw = []; [sw.extend(split_line(r)) for r in T["sidewalks"]]; T["sidewalks"] = sw
    ar = []; [ar.extend(split_area(a)) for a in T["areas"]]; T["areas"] = ar
    pois = []
    for p in T["pois"]:
        z = pt_zone(p["x"], p["y"])
        if z == "in": pois.append(p)
        elif z == "ring" and p["kind"].startswith(ROAD_POI): pois.append({**p, "ring": True})
    T["pois"] = pois
    tr = []
    for t in T.get("traffic", []):
        z = pt_zone(t["x"], t["y"])
        if z: tr.append({**t, "ring": True} if z == "ring" else t)
    T["traffic"] = tr
    tv2 = T.get("trees_v2") or []; use_v2 = len(tv2) == len(T["trees"])
    ti, tin, tv_in, tv_ring = [], [], [], []
    ring_trees, ring_trees_v2 = [], []
    for i, t in enumerate(T["trees"]):
        z = pt_zone(t[0], t[1])
        if z == "in": tin.append(t); tv_in.append(tv2[i]) if use_v2 else None
        elif z == "ring": ring_trees.append(t); ring_trees_v2.append(tv2[i]) if use_v2 else None
    T["trees"] = tin
    if "trees_v2" in T: T["trees_v2"] = tv_in
    if ring_trees: T["ring_trees"] = ring_trees; T["ring_trees_v2"] = ring_trees_v2 if use_v2 else []
    if not in_p: T["ring"] = True
    T.pop("empty", None)
    if not (T["roads"] or T["buildings"] or T["areas"] or T["pois"] or T["trees"] or ring_trees): T["empty"] = True
    for k in TAGS: after[k] += len(T[k])
    after["ring_trees"] += len(ring_trees)
    s = dump(T); open(path, "wb").write(s)
    entries.append({"ix": e["ix"], "iy": e["iy"], "file": e["file"], "bytes": len(s), "gzip_bytes": len(zlib.compress(s, 6)), "sha1": sha(s),
                    "counts": {k: len(T[k]) for k in TAGS}, "in_town": bool(in_p), "ring": not in_p, "empty": bool(T.get("empty"))})
# ring tiles that do not exist yet: terrain only (no OSM or canopy data was fetched for them)
have = {(e["ix"], e["iy"]) for e in entries} | {(t["ix"], t["iy"]) for t in idx["tiles"]}
xr = range(int(PB.bounds[0] // TS) - 1, int(PB.bounds[2] // TS) + 2); yr = range(int(PB.bounds[1] // TS) - 1, int(PB.bounds[3] // TS) + 2)
for ix in xr:
    for iy in yr:
        if (ix, iy) in have or PB.intersection(tbox(ix, iy)).area <= 1: continue
        if not os.path.exists(D + "/raw/dem.tif"): sys.exit(f"missing ring tile {ix},{iy} and data/raw/dem.tif is absent: run scripts/fetch_dem.py")
        T = {"v": 1, "ix": ix, "iy": iy, "bounds": [ix * TS, iy * TS, (ix + 1) * TS, (iy + 1) * TS], "roads": [], "sidewalks": [], "buildings": [], "areas": [],
             "pois": [], "traffic": [], "trees": [], "trees_v2": [], "terrain": {"n": PARAM["terrain_grid"], "cm": elev_grid(ix, iy)}, "ring": True, "empty": True}
        s = dump(T); fn = f"c_{ix}_{iy}.json"; open(f"{CH}/{fn}", "wb").write(s); new_tiles.append((ix, iy))
        entries.append({"ix": ix, "iy": iy, "file": fn, "bytes": len(s), "gzip_bytes": len(zlib.compress(s, 6)), "sha1": sha(s),
                        "counts": {k: 0 for k in TAGS}, "in_town": False, "ring": True, "empty": True})
        cls_count["ring"] += 1; cls_count["ring_new_terrain_only"] += 1
entries.sort(key=lambda e: (e["ix"], e["iy"]))

# ---------- road graph ----------
G = json.load(open(CH + "/roads_graph.json")); nid = {n[0]: n for n in G["nodes"]}
new_edges = []; nodes = {}; synth = -1; ne_before = len(G["edges"])
def node_at(pt):
    global synth
    n = synth; synth -= 1; nodes[n] = [n, rnd(pt[0]), rnd(pt[1])]; return n
for ed in G["edges"]:
    ls = LineString(ed["pts"])
    if P.contains(ls):
        new_edges.append(ed); nodes[ed["a"]] = nid[ed["a"]]; nodes[ed["b"]] = nid[ed["b"]]; continue
    pcs = lines_of(ls.intersection(PB))
    for k, g in enumerate(pcs):
        if g.length < 2: continue
        pts = [[rnd(x), rnd(y)] for x, y in g.coords]
        a0 = np.hypot(pts[0][0] - ed["pts"][0][0], pts[0][1] - ed["pts"][0][1]) < 0.3
        b0 = np.hypot(pts[-1][0] - ed["pts"][-1][0], pts[-1][1] - ed["pts"][-1][1]) < 0.3
        if a0: na = ed["a"]; nodes[na] = nid[na]
        else: na = node_at(pts[0])
        if b0: nb = ed["b"]; nodes[nb] = nid[nb]
        else: nb = node_at(pts[-1])
        q = dict(ed); q["pts"] = pts; q["a"] = na; q["b"] = nb; q["len"] = rnd(LineString(pts).length)
        if len(pcs) > 1: q["id"] = f"{ed['id']}_p{k}"
        gg = LineString(pts)
        if not P.contains(gg):
            q["ring"] = True
            if P.intersects(gg) and gg.intersection(P).length > 0.5: q["crosses_edge"] = True
        new_edges.append(q)
ring_nodes = sorted(n for n, v in nodes.items() if not P.buffer(0.5).contains(Point(v[1], v[2])))
G2 = {"v": 1, "frame": G["frame"], "nodes": [nodes[k] for k in sorted(nodes)], "ring_nodes": ring_nodes, "edges": new_edges}
gs = dump(G2); open(CH + "/roads_graph.json", "wb").write(gs)
graph = {"file": "roads_graph.json", "bytes": len(gs), "gzip_bytes": len(zlib.compress(gs, 6)), "sha1": sha(gs), "nodes": len(nodes), "edges": len(new_edges)}

# ---------- per-building records ----------
rec_n = collections.Counter(); stat = collections.Counter()
for f in glob.glob(D + "/buildings/b_*.json"):
    R = json.load(open(f)); R["buildings"] = [b for b in R["buildings"] if b["id"] in kept_ids]
    if not R["buildings"]: os.remove(f); rec_n["files_removed"] += 1; continue
    for b in R["buildings"]: stat[(b["tier"], b["visual"])] += 1
    open(f, "wb").write(dump(R)); rec_n["records"] += len(R["buildings"])

# ---------- index ----------
idx["tiles"] = entries; idx["graph"] = graph
idx["playarea"] = {"polygon": [[x, y] for x, y in list(P.exterior.coords)[:-1]], "bounds": [rnd(v) for v in P.bounds], "ring_m": RING,
                   "source": "config/playarea.geojson", "area_km2": round(P.area / 1e6, 3),
                   "note": "Inside = play area. Records/tiles marked ring are the terrain/road/nature strip outside it (no buildings)."}
idx["margin_m"] = RING
idx["note_town_polygon"] = "town_polygon/town_bounds are the old municipal boundary (OSM relation 1395619), kept for reference; the play area is `playarea`."
idx.pop("skyline", None)  # rebuilt by build_skyline.py
json.dump(idx, open(CH + "/index.json", "w"), indent=1, ensure_ascii=False)

# ---------- report ----------
gz_after = sum(e["gzip_bytes"] for e in entries)
tl = sum(1 for e in entries if e["in_town"])
rep = f"""# Play-area trim (data/scripts/trim_to_playarea.py)
Play area {P.area/1e6:.2f} km2 (config/playarea.geojson), ring {RING:.0f} m (no buildings; roads, sidewalks, signals, nature, trees and terrain kept).
Tiles: before {len(old_files)}, after {len(entries)} = kept whole {cls_count['kept']}, clipped {cls_count['clipped']}, ring-only {cls_count['ring']} (of which {cls_count['ring_new_terrain_only']} new terrain-only from the DEM), dropped {cls_count['dropped']}.
Features before -> after (inside P plus ring): {', '.join(f'{k} {before[k]} -> {after[k]}' for k in TAGS)}; trees in ring zone {after['ring_trees']} (included in the ring_trees arrays, not in `trees`).
Road graph: edges {ne_before} -> {len(new_edges)}, nodes {len(nid)} -> {len(nodes)}, ring nodes {len(ring_nodes)}.
Chunk gzip: {gz_before/1e6:.2f} MB -> {gz_after/1e6:.2f} MB (graph {graph['gzip_bytes']/1e3:.0f} KB).
Per-building records kept: {rec_n['records']} (files removed {rec_n['files_removed']}). Tier/visual in the play area: {dict((f'{t}/{v}', n) for (t, v), n in sorted(stat.items()))}.
Ring tiles with no OSM/canopy data (new from the DEM): {new_tiles}; they show terrain only until an OSM fetch is approved.
"""
os.makedirs(D + "/reports", exist_ok=True); open(D + "/reports/playarea_coverage.md", "w").write(rep); print(rep)
