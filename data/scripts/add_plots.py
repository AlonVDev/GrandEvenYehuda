#!/usr/bin/env python3
"""Approximate plot outlines per building (owner decision D3 = A, for garden walls, fences, gates). Re-runnable on trimmed data.
Method: Voronoi split of the land between buildings (sites every 2.5 m along each footprint), each cell clipped to
  - free land = everything except road surfaces (centreline +- width/2), sidewalks and footways (width/2),
  - at most 25 m from the footprint (open fields and big blocks end there, tagged back),
  - minus every other footprint,
then united with the own footprint and cleaned (0.4 m open/close). Not cadastral parcels: a guess from geometry.
Tile field `plots[]` (assigned by the building centroid's tile, like buildings): {id: building id, ring: [[x,y]..] counter-clockwise, not closed,
holes?: [...], edges: ["street"|"side"|"back", ...] one tag per edge i = ring[i] -> ring[(i+1) % n], area_m2}.
Edge tags: street = lies on the edge of a road/sidewalk surface (within 0.6 m); side = lies on the border with another plot (within 0.6 m); back = the rest
(open land, the 25 m cap)."""
import collections, os, sys
import numpy as np, shapely
from shapely import voronoi_polygons
from shapely.geometry import LineString, MultiPoint, Point, Polygon, box
from shapely.geometry.polygon import orient
from shapely.ops import unary_union
from shapely.strtree import STRtree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tilelib as L
CAP, STEP, NEAR = 25.0, 2.5, 0.6
CARW = {"motorway", "motorway_link", "trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link", "tertiary", "tertiary_link",
        "unclassified", "residential", "living_street", "service", "pedestrian", "footway", "cycleway", "steps"}
rnd = lambda v: round(float(v), 1)
def polys_of(g):
    if g.is_empty: return []
    return [g] if g.geom_type == "Polygon" else [x for x in getattr(g, "geoms", []) if x.geom_type == "Polygon"]

def thin(co, tags, tol=0.2):
    """Douglas-Peucker per run of equal tags (tag k = edge co[k] -> co[k+1]); run ends stay. Edges of a run shorter than 1 m take the tag of the longer neighbour first."""
    n = len(co)
    ln = [Point(co[k]).distance(Point(co[(k + 1) % n])) for k in range(n)]
    tags = list(tags)
    for k in range(n):
        if ln[k] < 1.0 and tags[k - 1] != tags[k]:
            tags[k] = tags[k - 1] if ln[k - 1] >= ln[(k + 1) % n] else tags[(k + 1) % n]
    start = next((k for k in range(n) if tags[k - 1] != tags[k]), 0)          # first edge of a run
    co = co[start:] + co[:start]; tags = tags[start:] + tags[:start]
    out, otags, k = [], [], 0
    while k < n:
        j = k
        while j < n and tags[j] == tags[k]: j += 1
        run = co[k:j + 1] if j < n else co[k:] + [co[0]]
        simp = list(LineString(run).simplify(tol).coords) if len(run) > 2 else run
        for q in range(len(simp) - 1): out.append(simp[q]); otags.append(tags[k])
        k = j
    return out, otags

def join(cells):
    """union of the cells of one building; a Voronoi rounding error (seen once in 2800 buildings) is repaired on a 1 mm grid"""
    try: return unary_union(cells)
    except shapely.errors.GEOSException: return shapely.union_all([shapely.make_valid(c) for c in cells], grid_size=0.001)

def main():
    idx = L.load_index(); tiles = L.load_tiles(idx)
    B = [(k, b) for k, T in tiles.items() for b in T["buildings"]]
    fp = [Polygon(b["ring"], b.get("holes") or []).buffer(0) for _, b in B]
    surf = unary_union([L.asphalt(r) if r["kind"] not in ("pedestrian", "footway", "cycleway", "steps") else LineString(r["pts"]).buffer(r["w"] / 2) for T in tiles.values() for r in T["roads"] if r["kind"] in CARW] +
                       [LineString(r["pts"]).buffer(r["w"] / 2) for T in tiles.values() for r in T["sidewalks"]])
    x0, y0, x1, y1 = surf.bounds; C = 64.0      # the surface in 64 m pieces and its edge in short segments: asking the whole town per plot took minutes
    pieces = [q for q in (shapely.clip_by_rect(surf, x, y, x + C, y + C) for x in np.arange(x0, x1, C) for y in np.arange(y0, y1, C)) if not q.is_empty]; surf_t = STRtree(pieces)
    near_surf = lambda g: unary_union([pieces[j] for j in surf_t.query(g)])
    segs = [np.stack([c[:-1], c[1:]], 1) for l in shapely.get_parts(surf.boundary) for c in [shapely.get_coordinates(l)]]; sb = STRtree(shapely.linestrings(np.concatenate(segs)))
    sites, owner = [], []
    for i, p in enumerate(fp):
        ring = p.exterior
        for d in np.arange(0, ring.length, STEP): q = ring.interpolate(d); sites.append((q.x, q.y)); owner.append(i)
    pts = shapely.points(np.array(sites))
    env = box(*[v for v in (min(s[0] for s in sites) - 100, min(s[1] for s in sites) - 100, max(s[0] for s in sites) + 100, max(s[1] for s in sites) + 100)])
    cells = list(voronoi_polygons(shapely.multipoints(pts), extend_to=env).geoms)
    st = STRtree(pts); cell_of = collections.defaultdict(list)
    for c in cells:
        for j in st.query(c, predicate="contains"): cell_of[owner[j]].append(c); break
    bt = STRtree(fp); plots = {}
    for i, p in enumerate(fp):
        if i not in cell_of: continue
        cell = join(cell_of[i]).intersection(p.buffer(CAP))
        for j in bt.query(cell):
            if j != i: cell = cell.difference(fp[j])
        cell = cell.difference(near_surf(cell))
        cell = unary_union([x for x in polys_of(cell) if x.intersects(p.buffer(0.5))] + [p])
        g = cell.buffer(-0.4).buffer(0.8).buffer(-0.4)           # drop slivers and spikes
        g = unary_union([g, p]) if not g.is_empty else p
        g = max(polys_of(g), key=lambda x: x.intersection(p).area, default=p)
        plots[i] = orient(g, 1.0)
    pt = STRtree([plots[i] for i in plots]); keys = list(plots)
    out = collections.defaultdict(list); tagcount = collections.Counter(); bad_road = bad_bld = overlap = 0
    for i in keys:
        g = plots[i]; others = [keys[j] for j in pt.query(g.buffer(NEAR)) if keys[j] != i]
        tags = []; co = list(g.exterior.coords)[:-1]
        for a in range(len(co)):
            s = LineString([co[a], co[(a + 1) % len(co)]]); m = s.interpolate(0.5, normalized=True)
            if len(sb.query(m, predicate="dwithin", distance=NEAR)): tag = "street"
            elif any(plots[o].distance(m) <= NEAR for o in others): tag = "side"
            else: tag = "back"
            tags.append(tag); tagcount[tag] += 1
        co, tags = thin(co, tags)
        rec = {"id": B[i][1]["id"], "ring": [[rnd(x), rnd(y)] for x, y in co], "edges": tags, "area_m2": round(g.area)}
        if g.interiors: rec["holes"] = [[[rnd(x), rnd(y)] for x, y in list(h.coords)[:-1]] for h in g.interiors]
        out[B[i][0]].append(rec)
        ns = near_surf(g)
        if g.intersection(ns).area > 1.0 + fp[i].intersection(ns).area: bad_road += 1
        if any(g.intersection(fp[j]).area > 0.5 for j in bt.query(g) if j != i): bad_bld += 1
        overlap += sum(1 for o in others if g.intersection(plots[o]).area > 2.0)
    for k, T in tiles.items(): T["plots"] = out.get(k, [])
    L.save_tiles(idx, tiles)
    for e in idx["tiles"]: e["counts"]["plots"] = len(tiles[(e["ix"], e["iy"])]["plots"])
    import json; json.dump(idx, open(L.CH + "/index.json", "w"), indent=1, ensure_ascii=False)
    a = np.array([plots[i].area for i in keys])
    print(f"plots {len(keys)} of {len(B)} buildings; edge tags {dict(tagcount)}; area m2 median {np.median(a):.0f} p10 {np.percentile(a,10):.0f} p90 {np.percentile(a,90):.0f}; "
          f"plots over a road/sidewalk surface (>1 m2 beyond own footprint) {bad_road}; over another building {bad_bld}; pairs overlapping >2 m2 {overlap // 2}")

if __name__ == "__main__": main()
