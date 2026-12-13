#!/usr/bin/env python3
"""Build 256 m JSON tiles from raw OSM + DEM. Usage: build_tiles.py <outdir> [--tiles ix,iy ix,iy ...]
Data (c) OpenStreetMap contributors, ODbL. Terrain: Copernicus DEM GLO-30 (modified)."""
import json, math, os, sys, hashlib, zlib, datetime, collections
import numpy as np, rasterio
from pyproj import Transformer
from shapely.geometry import Polygon, LineString, Point, MultiPolygon, box, shape, mapping
from shapely.ops import linemerge, polygonize, unary_union
from shapely.geometry.polygon import orient
from shapely.strtree import STRtree

HERE = os.path.dirname(os.path.abspath(__file__)); DATA = os.path.join(HERE, ".."); RAW = os.path.join(DATA, "raw")
P = json.load(open(os.path.join(DATA, "config", "params.json")))
O = P["origin"]; TS = P["tile_size"]; DEC = P["coord_decimals"]
fwd = Transformer.from_crs("EPSG:4326", f"+proj=tmerc +lat_0={O['lat']} +lon_0={O['lon']} +k=1 +x_0=0 +y_0=0 +datum=WGS84 +units=m", always_xy=True)
def xy(lon, lat): x, y = fwd.transform(lon, lat); return (x, y)
def rnd(v): return round(v, DEC)
def load(n):
    p = os.path.join(RAW, n + ".json")
    return json.load(open(p))["elements"] if os.path.exists(p) else []
def geom_pts(g): return [xy(p["lon"], p["lat"]) for p in g]
def hid(s): return int(hashlib.md5(str(s).encode()).hexdigest()[:8], 16)
def jitter(osmid, amp):  # deterministic in [-amp, amp]
    return ((hid(osmid) % 2001) / 1000.0 - 1.0) * amp

def assemble(el):
    """OSM way/relation (with geom) -> shapely Polygon/MultiPolygon in local meters, or None."""
    try:
        if el["type"] == "way":
            pts = geom_pts(el.get("geometry", []))
            if len(pts) < 4: return None
            if pts[0] != pts[-1]: pts.append(pts[0])
            pg = Polygon(pts)
        else:
            outers = [LineString(geom_pts(m["geometry"])) for m in el["members"] if m.get("role") in ("outer", "") and m["type"] == "way" and m.get("geometry")]
            inners = [LineString(geom_pts(m["geometry"])) for m in el["members"] if m.get("role") == "inner" and m["type"] == "way" and m.get("geometry")]
            o = list(polygonize(unary_union(outers))); 
            if not o: return None
            pg = unary_union(o)
            i = list(polygonize(unary_union(inners))) if inners else []
            if i: pg = pg.difference(unary_union(i))
        if not pg.is_valid: pg = pg.buffer(0)
        return pg if not pg.is_empty else None
    except Exception: return None

def polys(g):
    if g is None or g.is_empty: return []
    if g.geom_type == "Polygon": return [g]
    if g.geom_type in ("MultiPolygon", "GeometryCollection"): return [p for x in g.geoms for p in polys(x)]
    return []
def lines(g):
    if g is None or g.is_empty: return []
    if g.geom_type == "LineString": return [g]
    if hasattr(g, "geoms"): return [l for x in g.geoms for l in lines(x)]
    return []
def ring_out(r): return [[rnd(x), rnd(y)] for x, y in list(r.coords)[:-1]]
def poly_out(p, ccw=True):
    p = orient(p, 1.0 if ccw else -1.0)
    d = {"ring": ring_out(p.exterior)}
    if p.interiors: d["holes"] = [ring_out(i) for i in p.interiors]
    return d
def line_out(l): return [[rnd(x), rnd(y)] for x, y in l.coords]

# ---------- load ----------
boundary = None
for el in load("boundary"):
    ls = [LineString(geom_pts(m["geometry"])) for m in el["members"] if m.get("geometry")]
    boundary = unary_union(list(polygonize(linemerge(ls)))); 
tb = boundary.bounds
M = P["margin_m"]
playable = boundary.buffer(M)
print("town bounds m", [round(v) for v in tb], "area km2", round(boundary.area/1e6, 2))

dem = rasterio.open(os.path.join(RAW, "dem.tif")); demarr = dem.read(1).astype(float)
inv = Transformer.from_crs(f"+proj=tmerc +lat_0={O['lat']} +lon_0={O['lon']} +k=1 +x_0=0 +y_0=0 +datum=WGS84 +units=m", "EPSG:4326", always_xy=True)
def elev_grid(ix, iy):
    n = P["terrain_grid"]; step = TS / (n - 1)
    xs = ix * TS + np.arange(n) * step; ys = iy * TS + np.arange(n) * step
    gx, gy = np.meshgrid(xs, ys)
    return [int(round(v * 100)) for v in elev_m(gx.ravel(), gy.ravel())]
def elev_m(xv, yv):
    lon, lat = inv.transform(xv, yv)
    # bilinear in pixel space
    c, r = ~dem.transform * (np.array(lon), np.array(lat))
    c -= 0.5; r -= 0.5
    c0 = np.clip(np.floor(c).astype(int), 0, demarr.shape[1] - 2); r0 = np.clip(np.floor(r).astype(int), 0, demarr.shape[0] - 2)
    fc = np.clip(c - c0, 0, 1); fr = np.clip(r - r0, 0, 1)
    z = (demarr[r0, c0] * (1 - fc) * (1 - fr) + demarr[r0, c0 + 1] * fc * (1 - fr) + demarr[r0 + 1, c0] * (1 - fc) * fr + demarr[r0 + 1, c0 + 1] * fc * fr)
    return z

# ---------- roads ----------
def road_width(t):
    w = t.get("width")
    try:
        if w: return float(str(w).split()[0].replace("m", ""))
    except ValueError: pass
    if t.get("lanes"):
        try: return max(float(t["lanes"]) * P["lane_width_m"], 3)
        except ValueError: pass
    return P["road_width_m"].get(t["highway"], 4)
roads, sidewalks_osm = [], []
BR = []  # bridge/tunnel pieces, to tell if a bridge crosses another road
for el in load("highways"):
    t = el.get("tags", {}); h = t.get("highway")
    if h in P["skip_highway"] or el["type"] != "way" or len(el.get("geometry", [])) < 2: continue
    ls = LineString(geom_pts(el["geometry"]))
    rec = {"id": f"w{el['id']}", "kind": h, "w": rnd(road_width(t)), "pts": ls}
    for k, o in (("name", "name"), ("name:en", "name_en")):
        if t.get(o if k == "name" else k): rec[k.replace(":", "_")] = t[k]
    if t.get("oneway") in ("yes", "1", "-1"): rec["oneway"] = -1 if t["oneway"] == "-1" else 1
    if t.get("bridge") and t["bridge"] != "no": rec["bridge"] = True
    if t.get("tunnel") and t["tunnel"] != "no": rec["tunnel"] = True
    if t.get("surface"): rec["surface"] = t["surface"]
    try:
        if t.get("layer") and int(t["layer"]) != 0: rec["layer"] = int(t["layer"])
    except ValueError: pass
    rec["_t"] = t
    rec["_nodes"] = el["nodes"]
    if h in ("footway",) and t.get("footway") == "sidewalk": rec["src"] = "osm"; sidewalks_osm.append(rec)
    else: roads.append(rec)
print("roads", len(roads), "osm sidewalks", len(sidewalks_osm))
for r in roads: r["_nid"] = {(round(x, 2), round(y, 2)): n for (x, y), n in zip(r["pts"].coords, r["_nodes"])}
road_tree = STRtree([r["pts"] for r in roads])
for r in roads:  # deck offset (guess): bridge over another road/rail 5.5 m, other bridge 2.5 m, tunnel/culvert -4.5 m
    if r.get("bridge"):
        crosses = any(roads[i]["id"] != r["id"] and not roads[i].get("bridge") and roads[i]["kind"] not in ("path", "footway", "track", "cycleway", "steps") and roads[i]["pts"].crosses(r["pts"]) for i in road_tree.query(r["pts"]))
        r["_dz"] = 5.5 if crosses else 2.5
    elif r.get("tunnel"): r["_dz"] = -4.5

# generated sidewalks
sw = P["sidewalk"]; osm_sw_union = unary_union([r["pts"] for r in sidewalks_osm]).buffer(8) if sidewalks_osm else None
gen = []
for r in roads:
    t = r["_t"]
    if r["kind"] not in sw["generated_for"] or r.get("bridge") or r.get("tunnel"): continue
    if t.get("sidewalk") == "no" or t.get("footway") == "no": continue
    ls = r["pts"]; off = r["w"] / 2 + sw["gap_m"] + sw["width_m"] / 2
    for side in (1, -1):
        try: o = ls.offset_curve(off * side)
        except Exception: continue
        for seg in lines(o):
            if seg.length < 4: continue
            if osm_sw_union is not None and seg.intersection(osm_sw_union).length > seg.length * 0.5: continue
            gen.append({"id": f"g{r['id']}{'l' if side > 0 else 'r'}", "kind": "sidewalk", "w": sw["width_m"], "pts": seg, "src": "generated"})
sidewalks = sidewalks_osm + gen
print("generated sidewalks", len(gen))

# ---------- buildings ----------
named_main = [r["pts"] for r in roads if r["kind"] in ("primary", "secondary", "tertiary", "trunk") and r.get("name")]
main_buf = unary_union(named_main).buffer(35) if named_main else None
PUBLIC = {"school", "college", "kindergarten", "synagogue", "civic", "train_station", "sports_hall", "hospital", "public", "government", "church", "mosque", "university"}
def guess_height(osmid, btype, area):
    g = P["height_guess"]
    if btype in g["by_type"]: base, amp = g["by_type"][btype]
    else:
        for lim, base, amp in g["by_footprint_m2"]:
            if area < lim: break
    return max(2.5, round(base + jitter(osmid, amp), 1))
def num(s):
    try: return float(str(s).replace("m", "").strip())
    except ValueError: return None
buildings = []
for el in load("buildings"):
    t = el.get("tags", {}); pg = assemble(el)
    if pg is None or pg.area < 4: continue
    pgs = polys(pg.simplify(0.15))
    for k, p in enumerate(pgs):
        if p.is_empty or p.area < 4: continue
        oid = f"{el['type'][0]}{el['id']}" + (f"_{k}" if len(pgs) > 1 else "")
        btype = t.get("building", "yes"); area = p.area
        b = {"id": oid, "type": btype}
        h = num(t.get("height")); lv = num(t.get("building:levels"))
        if h: b["h"], b["height_src"] = round(h, 1), "osm"
        elif lv: b["h"], b["height_src"] = round(lv * P["floor_height_m"] + 0.5, 1), "osm"
        else: b["h"], b["height_src"] = guess_height(el["id"], btype, area), "guess"
        if lv: b["levels"] = int(lv)
        rs = t.get("roof:shape")
        if rs: b["roof"], b["roof_src"] = rs, "osm"
        else:
            b["roof"] = "hipped" if btype in ("house", "detached", "semidetached_house", "villa") else "flat"; b["roof_src"] = "guess"
        if t.get("building:colour") or t.get("colour"): b["color"] = t.get("building:colour") or t.get("colour")
        if t.get("roof:colour"): b["roof_color"] = t["roof:colour"]
        nm = t.get("name"); 
        if nm: b["name"] = nm
        if t.get("name:en"): b["name_en"] = t["name:en"]
        if t.get("addr:housenumber"): b["addr"] = (t.get("addr:street", "") + " " + t["addr:housenumber"]).strip()
        c = p.centroid
        if t.get("wikidata") or t.get("historic") or (nm and btype in PUBLIC): b["tier"] = "landmark"
        elif main_buf is not None and main_buf.intersects(c): b["tier"] = "main"
        else: b["tier"] = "rest"
        b["conf"] = "known" if b["height_src"] == "osm" and (rs or t.get("building:colour")) else ("inferred" if b["height_src"] == "osm" else "guess")
        b["outside_town"] = not boundary.contains(c)
        b["_p"] = p; buildings.append(b)
print("buildings", len(buildings), "in town", sum(not b["outside_town"] for b in buildings))

# request 4: cut generated sidewalks where they cross buildings or other roads (side streets, driveways); drop pieces < 3 m.
from shapely.prepared import prep
blk = [b["_p"].buffer(0.3) for b in buildings] + [r["pts"].buffer(r["w"] / 2) for r in roads if r["kind"] in ("service", "residential", "living_street", "unclassified", "tertiary", "secondary", "primary", "tertiary_link", "secondary_link", "primary_link") and not r.get("bridge") and not r.get("tunnel")]
blk_owner = [None] * len(buildings) + [r["id"] for r in roads if r["kind"] in ("service", "residential", "living_street", "unclassified", "tertiary", "secondary", "primary", "tertiary_link", "secondary_link", "primary_link") and not r.get("bridge") and not r.get("tunnel")]
blk_tree = STRtree(blk); cut_gen, n_cut = [], 0
for g in gen:
    parent = g["id"][1:-1]  # g<roadid><l|r>
    hit = [blk[i] for i in blk_tree.query(g["pts"]) if blk_owner[i] != parent and blk[i].intersects(g["pts"])]
    if not hit: cut_gen.append(g); continue
    n_cut += 1
    for k, piece in enumerate(lines(g["pts"].difference(unary_union(hit)))):
        if piece.length >= 3: cut_gen.append({**g, "id": f"{g['id']}_{k}", "pts": piece})
print("generated sidewalks cut:", n_cut, "->", len(cut_gen), "pieces")
gen = cut_gen; sidewalks = sidewalks_osm + gen

# ---------- areas ----------
def area_kind(t):
    for k, vals in (("landuse", None), ("leisure", None), ("natural", None), ("waterway", None)):
        if k in t: 
            v = t[k]
            if k == "leisure": return {"park": "park", "garden": "park", "playground": "playground", "pitch": "pitch", "sports_centre": "sports", "stadium": "sports", "swimming_pool": "pool", "nature_reserve": "nature", "common": "park"}.get(v)
            if k == "landuse": return {"grass": "grass", "meadow": "grass", "recreation_ground": "park", "forest": "forest", "farmland": "farmland", "orchard": "farmland", "vineyard": "farmland", "residential": "residential", "commercial": "commercial", "retail": "commercial", "industrial": "industrial", "cemetery": "cemetery", "construction": "construction", "railway": "railway", "basin": "water", "reservoir": "water", "education": "education", "religious": "religious", "greenfield": "grass", "farmyard": "farmland", "village_green": "park", "military": "military"}.get(v)
            if k == "natural": return {"water": "water", "wood": "forest", "scrub": "scrub", "grassland": "grass", "sand": "sand", "heath": "scrub", "wetland": "water", "bare_rock": "rock", "tree_row": None}.get(v)
    if t.get("amenity") == "parking": return "parking"
    if t.get("place") == "square": return "square"
    return None
areas = []
for el in load("areas"):
    t = el.get("tags", {}); k = area_kind(t)
    if not k or el["type"] == "way" and "waterway" in t and "area" not in t: continue
    pg = assemble(el)
    if pg is None or pg.area < 10: continue
    areas.append({"id": f"{el['type'][0]}{el['id']}", "kind": k, "name": t.get("name"), "_p": pg.simplify(0.3)})
print("areas", len(areas))

# Roof rule (c, owner-approved): unknown ("yes") buildings < 250 m2 and < 10 m inside residential landuse -> red-tile hipped roof (guess).
res = unary_union([a["_p"] for a in areas if a["kind"] == "residential"])
n_red = 0
for b in buildings:
    if b["type"] == "yes" and b["roof_src"] == "guess" and b["_p"].area < 250 and b["h"] < 10 and res.contains(b["_p"].centroid):
        b["roof"], b["roof_color"] = "hipped", "#B5523B"; n_red += 1
print("red-tile hipped roofs (rule c):", n_red)

# ---------- POIs & trees ----------
def poi_kind(t):
    for k in ("amenity", "shop", "tourism", "historic", "leisure", "office", "man_made", "public_transport", "highway"):
        if k in t:
            if k == "highway" and t[k] != "bus_stop": continue
            if k == "leisure" and t[k] in ("pitch", "park", "garden", "playground"): continue
            return f"{k}:{t[k]}"
    return None
pois = []
for el in load("pois"):
    t = el.get("tags", {}); k = poi_kind(t)
    if not k: continue
    if el["type"] == "node": x, y = xy(el["lon"], el["lat"])
    else:
        c = el.get("center");
        if not c: continue
        x, y = xy(c["lon"], c["lat"])
    if not playable.contains(Point(x, y)): continue
    r = {"id": f"{el['type'][0]}{el['id']}", "kind": k, "x": rnd(x), "y": rnd(y)}
    if t.get("name"): r["name"] = t["name"]
    if t.get("name:en"): r["name_en"] = t["name:en"]
    pois.append(r)
traffic = []  # request 3: signals, crossings, stops, give-ways (OSM nodes)
for el in load("traffic"):
    t = el.get("tags", {}); k = t.get("highway") or ("level_crossing" if t.get("railway") else None)
    if not k: continue
    x, y = xy(el["lon"], el["lat"])
    if not playable.contains(Point(x, y)): continue
    d = {"id": f"n{el['id']}", "kind": k, "x": rnd(x), "y": rnd(y), "node": el["id"]}
    if t.get("crossing"): d["crossing"] = t["crossing"]
    if t.get("traffic_signals:direction") or t.get("direction"): d["dir"] = t.get("traffic_signals:direction") or t["direction"]
    traffic.append(d)
print("traffic nodes", len(traffic))
trees = []
for el in load("trees"):
    x, y = xy(el["lon"], el["lat"])
    if playable.contains(Point(x, y)): trees.append((x, y))
# Survey of Israel canopy -> individual trees (x, y, radius); see canopy_trees.py. Falls back to OSM tree nodes (r=2.5) if the canopy file is missing.
trees = [(x, y, 2.5) for x, y in trees]
cp = os.path.join(RAW, "canopy_town.json")
if os.path.exists(cp):
    sys.path.insert(0, HERE); import canopy_trees
    allt = canopy_trees.build(cp); bu = STRtree([b["_p"] for b in buildings]); keep = []
    for x, y, r in allt:
        pt = Point(x, y)
        if not playable.contains(pt): continue
        if any(buildings[i]["_p"].contains(pt) for i in bu.query(pt)): continue  # canopy centre on a roof: ML error or overhang
        keep.append((x, y, r))
    print("canopy trees", len(allt), "kept", len(keep), "(dropped on roofs or outside playable area)"); trees = keep
print("pois", len(pois), "trees", len(trees))

# trees_complete rule: tile is mostly inside the town boundary (>=50% of its area) and mostly built-up (residential/commercial/industrial/education/religious landuse or buildings >= 40% of its area).
BUILT = unary_union([a["_p"] for a in areas if a["kind"] in ("residential", "commercial", "industrial", "education", "religious", "sports")] + [b["_p"] for b in buildings])
# ---------- tile it ----------
def tile_range():
    minx, miny, maxx, maxy = playable.bounds
    return range(math.floor(minx / TS), math.floor(maxx / TS) + 1), range(math.floor(miny / TS), math.floor(maxy / TS) + 1)
def build_idx(items, key):
    return STRtree([key(i) for i in items])
def write_tile(ix, iy, outdir, trees_idx):
    bx = box(ix * TS, iy * TS, (ix + 1) * TS, (iy + 1) * TS)
    if not playable.intersects(bx): return None
    T = {"v": 1, "ix": ix, "iy": iy, "bounds": [ix * TS, iy * TS, (ix + 1) * TS, (iy + 1) * TS]}
    def cl_lines(items, extra):
        out = []
        for r in items:
            if not r["pts"].intersects(bx): continue
            for seg in lines(r["pts"].intersection(bx)):
                if seg.length < 0.5: continue
                d = {"id": r["id"], "kind": r["kind"], "w": r["w"]}
                for k in extra:
                    if k in r: d[k] = r[k]
                d["pts"] = line_out(seg)
                if "_nid" in r:  # OSM node ids parallel to pts; null where the tile edge cut the road
                    d["nodes"] = [r["_nid"].get((round(x, 2), round(y, 2))) for x, y in seg.coords]
                if "_dz" in r:
                    xs_, ys_ = zip(*seg.coords); g = elev_m(np.array(xs_), np.array(ys_))
                    d["deck"] = {"dz_m": r["_dz"], "z_cm": [int(round((v + r["_dz"]) * 100)) for v in g], "src": "guess"}
                out.append(d)
        return out
    T["roads"] = cl_lines(roads, ["name", "name_en", "oneway", "bridge", "tunnel", "surface", "layer"])
    T["sidewalks"] = cl_lines(sidewalks, ["src"])
    bl = []
    for b in buildings:
        c = b["_p"].centroid
        if bx.bounds[0] <= c.x < bx.bounds[2] and bx.bounds[1] <= c.y < bx.bounds[3]:
            d = {k: v for k, v in b.items() if k != "_p"}; d.update(poly_out(b["_p"])); bl.append(d)
    T["buildings"] = bl
    al = []
    for a in areas:
        if not a["_p"].intersects(bx): continue
        for p in polys(a["_p"].intersection(bx)):
            if p.area < 5: continue
            d = {"id": a["id"], "kind": a["kind"]}
            if a.get("name"): d["name"] = a["name"]
            d.update(poly_out(p)); al.append(d)
    T["areas"] = al
    T["pois"] = [p for p in pois if bx.bounds[0] <= p["x"] < bx.bounds[2] and bx.bounds[1] <= p["y"] < bx.bounds[3]]
    tt = [t for t in trees if bx.bounds[0] <= t[0] < bx.bounds[2] and bx.bounds[1] <= t[1] < bx.bounds[3]]
    T["traffic"] = [d for d in traffic if bx.bounds[0] <= d["x"] < bx.bounds[2] and bx.bounds[1] <= d["y"] < bx.bounds[3]]
    T["trees"] = [[rnd(x), rnd(y)] for x, y, r in tt]
    T["trees_v2"] = [[rnd(x), rnd(y), round(r, 1)] for x, y, r in tt]
    if os.path.exists(os.path.join(RAW, "canopy_town.json")) and bx.intersection(boundary).area >= 0.5 * bx.area and bx.intersection(BUILT).area >= 0.4 * bx.area:
        T["trees_complete"] = True
    T["terrain"] = {"n": P["terrain_grid"], "cm": elev_grid(ix, iy)}
    return T

DRIVE = {"motorway", "motorway_link", "trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link", "tertiary", "tertiary_link", "unclassified", "residential", "living_street", "service"}
def build_graph(outdir):
    """roads_graph.json: whole-town road graph. Junction = OSM node shared by 2+ ways or a way end. Edges follow travel direction for one-way roads."""
    use = collections.Counter()
    for r in roads:
        for n in set(r["_nodes"]): use[n] += 1
    nodes, edges = {}, []
    for r in roads:
        co = list(r["pts"].coords); ids = r["_nodes"]; cut = [0]
        for i in range(1, len(ids) - 1):
            if use[ids[i]] > 1 or ids[i] == ids[0]: cut.append(i)
        cut.append(len(ids) - 1)
        for k, (a, b) in enumerate(zip(cut, cut[1:])):
            if a == b: continue
            pts = co[a:b + 1]; na, nb = ids[a], ids[b]; ow = r.get("oneway", 0)
            if ow == -1: pts = pts[::-1]; na, nb = nb, na
            if not boundary.buffer(M + 100).intersects(LineString(pts)): continue
            e = {"id": f"{r['id']}_{k}", "way": r["id"], "a": na, "b": nb, "len": rnd(LineString(pts).length), "kind": r["kind"], "w": r["w"], "drive": r["kind"] in DRIVE,
                 "pts": [[rnd(x), rnd(y)] for x, y in pts]}
            if ow: e["oneway"] = 1
            for key in ("name", "layer", "bridge", "tunnel"):
                if key in r: e[key] = r[key]
            edges.append(e); nodes[na] = pts[0]; nodes[nb] = pts[-1]
    ctl = {d["node"]: d["kind"] for d in traffic}
    g = {"v": 1, "frame": "same local frame as tiles", "nodes": [[n, rnd(x), rnd(y)] + ([ctl[n]] if n in ctl else []) for n, (x, y) in sorted(nodes.items())], "edges": edges}
    s = json.dumps(g, separators=(",", ":"), ensure_ascii=False).encode(); open(os.path.join(outdir, "roads_graph.json"), "wb").write(s)
    return {"file": "roads_graph.json", "bytes": len(s), "gzip_bytes": len(zlib.compress(s, 6)), "sha1": hashlib.sha1(s).hexdigest()[:12], "nodes": len(nodes), "edges": len(edges)}

def main():
    outdir = os.path.abspath(sys.argv[1]); os.makedirs(outdir, exist_ok=True)
    only = None
    if "--tiles" in sys.argv:
        only = [tuple(int(v) for v in s.split(",")) for s in sys.argv[sys.argv.index("--tiles") + 1:]]
    xr, yr = tile_range()
    cand = only or [(ix, iy) for ix in xr for iy in yr]
    entries = []
    for ix, iy in cand:
        T = write_tile(ix, iy, outdir, None)
        if not T: continue
        if not (T["roads"] or T["buildings"] or T["areas"] or T["pois"] or T["trees"]):
            T["empty"] = True
        s = json.dumps(T, separators=(",", ":"), ensure_ascii=False).encode()
        fn = f"c_{ix}_{iy}.json"; open(os.path.join(outdir, fn), "wb").write(s)
        entries.append({"ix": ix, "iy": iy, "file": fn, "bytes": len(s), "gzip_bytes": len(zlib.compress(s, 6)), "sha1": hashlib.sha1(s).hexdigest()[:12],
                        "counts": {k: len(T[k]) for k in ("roads", "sidewalks", "buildings", "areas", "pois", "trees", "traffic")},
                        "in_town": boundary.intersects(box(*T["bounds"])), "empty": bool(T.get("empty"))})
    idx = {
        "version": 1, "format": "even-yehuda-tiles",
        "generated": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "osm_snapshot": open(os.path.join(RAW, "fetched_at.txt")).read().strip() if os.path.exists(os.path.join(RAW, "fetched_at.txt")) else None,
        "origin": {"lat": O["lat"], "lon": O["lon"]}, "frame": "local tmerc meters, +X east, +Y north, Z up (terrain.cm in centimeters above sea level)",
        "tile_size": TS, "terrain_grid": P["terrain_grid"],
        "town_bounds": [rnd(v) for v in tb], "town_polygon": [[rnd(x), rnd(y)] for x, y in list(polys(boundary)[0].exterior.coords)],
        "margin_m": M,
        "attribution": [
            "Map data (c) OpenStreetMap contributors, licensed under the Open Database License (ODbL) 1.0. https://www.openstreetmap.org/copyright",
            "Tree canopy: Survey of Israel (the Mapping Center of Israel), National Tree Canopy dataset from 2021 aerial photos (published 2023), via data.gov.il under its terms of use; used and modified by this project, not endorsed by the State of Israel. https://data.gov.il/dataset/nationalcanopytrees",
            "Contains modified Copernicus DEM GLO-30 data (c) European Union / ESA, provided free of charge. https://doi.org/10.5270/ESA-c5d3d65"],
        "graph": build_graph(outdir) if not only else None, "tiles": entries}
    json.dump(idx, open(os.path.join(outdir, "index.json"), "w"), indent=1, ensure_ascii=False)
    print("tiles", len(entries), "total MB", round(sum(e["bytes"] for e in entries) / 1e6, 1), "gzip MB", round(sum(e["gzip_bytes"] for e in entries) / 1e6, 1))
main()
