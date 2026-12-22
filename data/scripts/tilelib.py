"""Shared helpers for post-trim steps (they run on already-built, trimmed data and can be re-run)."""
import hashlib, json, os, zlib
D = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
CH = D + "/chunks"
dump = lambda o: json.dumps(o, separators=(",", ":"), ensure_ascii=False).encode()

def load_index(): return json.load(open(CH + "/index.json"))
def load_tiles(idx):
    """dict (ix, iy) -> tile JSON"""
    return {(e["ix"], e["iy"]): json.load(open(f"{CH}/{e['file']}")) for e in idx["tiles"]}

def counts_of(T):
    c = {k: len(T.get(k, [])) for k in ("roads", "sidewalks", "buildings", "areas", "pois", "traffic", "trees")}
    return c

def save_tiles(idx, tiles, only=None):
    """Write tiles (all, or the keys in `only`) and refresh bytes/gzip/sha1/counts of their index entries."""
    for e in idx["tiles"]:
        k = (e["ix"], e["iy"])
        if only is not None and k not in only: continue
        T = tiles[k]; s = dump(T)
        open(f"{CH}/{e['file']}", "wb").write(s)
        e["bytes"] = len(s); e["gzip_bytes"] = len(zlib.compress(s, 6)); e["sha1"] = hashlib.sha1(s).hexdigest()[:12]
        e["counts"].update(counts_of(T))
    json.dump(idx, open(CH + "/index.json", "w"), indent=1, ensure_ascii=False)

def asphalt(r):
    """Road surface polygon: the driving carriageway (centreline buffered by w / 2) plus the parking strips on the sides that have parking (road_widths.py)."""
    from shapely.geometry import LineString
    ls = LineString(r["pts"]); g = ls.buffer(r["w"] / 2)
    for side, sgn in (("left", 1), ("right", -1)):
        p = (r.get("parking") or {}).get(side)
        if p and p.get("type") not in (None, "none") and p.get("width_m", 0) > 0:
            try: o = 0.05; g = g.union(ls.offset_curve(sgn * (r["w"] / 2 + p["width_m"] / 2 - o / 2)).buffer((p["width_m"] + o) / 2, cap_style=2))      # 5 cm over the lane: strips that only touch it left hairline gaps, and unions of many roads lost area there
            except Exception: pass
    return g

def edge_off(r, side):
    """distance from the centreline to the outer edge of the asphalt on one side (carriageway plus parking)"""
    p = (r.get("parking") or {}).get(side)
    return r["w"] / 2 + (p["width_m"] if p and p.get("type") not in (None, "none") else 0.0)

def save_graph(idx, g):
    """write chunks/roads_graph.json and refresh its index entry (save the index afterwards)"""
    s = dump(g); open(CH + "/roads_graph.json", "wb").write(s)
    idx["graph"] = {"file": "roads_graph.json", "bytes": len(s), "gzip_bytes": len(zlib.compress(s, 6)), "sha1": hashlib.sha1(s).hexdigest()[:12], "nodes": len(g["nodes"]), "edges": len(g["edges"])}

def put_building(tiles, b):
    """add a building to the tile that holds the centre of its outline (the nearest tile when that one does not exist)"""
    from shapely.geometry import Polygon
    c = Polygon(b["ring"]).centroid; k = (int(c.x // 256), int(c.y // 256)); tiles[k if k in tiles else min(tiles, key=lambda t: abs(t[0] - k[0]) + abs(t[1] - k[1]))]["buildings"].append(b)

def regroup_records(tiles):
    """buildings/b_*.json follow the tiles: one record per building, in the file of its tile (records of buildings that are gone are dropped)"""
    import glob
    R = {}
    for f in glob.glob(D + "/buildings/b_*.json"): R.update({r["id"]: r for r in json.load(open(f))["buildings"]}); os.remove(f)
    n = 0
    for (ix, iy), T in tiles.items():
        rs = [R[b["id"]] for b in T["buildings"] if b["id"] in R]; n += len(rs)
        if rs: open(f"{D}/buildings/b_{ix}_{iy}.json", "wb").write(dump({"v": 1, "ix": ix, "iy": iy, "buildings": rs}))
    return n

def crossing_points(tiles):
    """middle and both kerb ends of every crossing (nothing may stand there)"""
    import math
    out = []
    for T in tiles.values():
        for c in T["crossings"]:
            a = math.radians(c["ang"]); h = c["road_w"] / 2 + 0.8; out += [(c["x"], c["y"]), (c["x"] - math.sin(a) * h, c["y"] + math.cos(a) * h), (c["x"] + math.sin(a) * h, c["y"] - math.cos(a) * h)]
    return out
