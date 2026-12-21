#!/usr/bin/env python3
"""Street-light positions by rule (realistic-world plan, map item 5, owner O5: reviewable, reused for driving). Re-runnable, after add_kerbs.py and the tree fix.
Tile field `lights[]`: {id, x, y, h (pole height m), arms 1|2, facing (degrees, direction the arm points: toward the road for side poles), kind "pole"|"median",
 road (graph edge way id), src "rule" | "osm", conf "guess"}. No OSM street_lamp nodes were kept in the data (none in the town extract), so all are rules:
- residential / living_street / unclassified: 8 m poles, ONE side (the side with a sidewalk, else alternating by road id), about every 30 m;
- tertiary, secondary, primary, trunk: 10 m poles on BOTH sides, about every 35 m, the two sides staggered by half a spacing;
- one-way carriageway pairs of trunk/primary/secondary roads (a median between): double-arm 12 m poles on the median line every 35 m (only the pair's first carriageway makes them), no side poles on that edge;
- service roads, links, paths, bridges, tunnels and ring-zone roads get none.
Each light has `style`: gooseneck (within 500 m of the start point (850,195), and on residential / living / unclassified streets), galvanised (tertiary and up elsewhere), double (median double-arm). Pole centre 0.5 m beyond the kerb line (road width / 2 + 0.5 m from the centreline). Positions are moved by up to 3 m, otherwise dropped, to keep clear of: junction polygons (+2 m),
crossings (3.5 m), driveway gates (3 m), tree trunks (1.8 m), buildings (1 m) and other lights (8 m)."""
import collections, hashlib, json, math, os, sys
import numpy as np
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import nearest_points
from shapely.strtree import STRtree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tilelib as L
rnd = lambda v: round(float(v), 1)
LOW = {"residential": 30.0, "living_street": 30.0, "unclassified": 30.0}
HIGH = {"tertiary": 35.0, "secondary": 35.0, "primary": 35.0, "trunk": 35.0}
def u(s): return int(hashlib.md5(str(s).encode()).hexdigest()[:8], 16) / 0xFFFFFFFF

def main():
    idx = L.load_index(); tiles = L.load_tiles(idx)
    G = json.load(open(L.CH + "/roads_graph.json")); edges = [e for e in G["edges"] if e["drive"] and not e.get("ring") and not e.get("bridge") and not e.get("tunnel")]
    sides = collections.defaultdict(lambda: [0, 0])
    for T in tiles.values():
        for r in T["roads"]:
            ss = r.get("sidewalk_sides")
            if ss: w = r["id"].split("_p")[0]; sides[w][0] += ss["left"]; sides[w][1] += ss["right"]
    offs = {}
    for T in tiles.values():
        for r in T["roads"]:
            if r["kind"] in LOW or r["kind"] in HIGH: offs.setdefault(r["id"].split("_p")[0], {1: L.edge_off(r, "left") + 0.5, -1: L.edge_off(r, "right") + 0.5})
    junc = STRtree([Polygon(j["ring"]).buffer(2.0) for T in tiles.values() for j in T["junctions"]])
    jp = [Polygon(j["ring"]).buffer(2.0) for T in tiles.values() for j in T["junctions"]]
    cross = [(c["x"], c["y"]) for T in tiles.values() for c in T["crossings"]]
    gates = [(p["gate"]["x"], p["gate"]["y"]) for T in tiles.values() for p in T["plots"] if p.get("gate")]
    trees = [(t[0], t[1]) for T in tiles.values() for t in (T.get("trees_v2") or [])]
    blds = [Polygon(b["ring"]).buffer(1.0) for T in tiles.values() for b in T["buildings"]]
    pts = lambda xy: STRtree([Point(a, b) for a, b in xy]) if xy else None
    pc, pg, ptr = pts(cross), pts(gates), pts(trees); bt = STRtree(blds)
    def near(tree, xy, p, r):
        return tree is not None and any(math.hypot(xy[j][0] - p[0], xy[j][1] - p[1]) <= r for j in tree.query(Point(p).buffer(r)))
    def ok(p):
        q = Point(p)
        if any(jp[j].contains(q) for j in junc.query(q)): return False
        if near(pc, cross, p, 3.5) or near(pg, gates, p, 3.0) or near(ptr, trees, p, 1.8): return False
        return not any(blds[j].contains(q) for j in bt.query(q))
    # carriageway pairs for medians
    one = [e for e in edges if e.get("oneway") and e["kind"] in ("trunk", "primary", "secondary")]
    ot = STRtree([LineString(e["pts"]) for e in one]); medians = {}; used = set()
    for i, e in enumerate(one):
        ls = LineString(e["pts"]); mid = ls.interpolate(0.5, normalized=True)
        for j in ot.query(mid.buffer(30)):
            g = one[j]
            if g["id"] == e["id"] or g["id"] in used or e["id"] in used: continue
            a = np.array(e["pts"][-1]) - np.array(e["pts"][0]); b = np.array(g["pts"][-1]) - np.array(g["pts"][0])
            if a @ b >= 0: continue                                # must run the opposite way
            d = LineString(g["pts"]).distance(mid)
            if 3 <= d <= 30: medians[e["id"]] = LineString(g["pts"]); used.add(e["id"]); used.add(g["id"]); break
    lights = []; tag = collections.Counter(); placed = []
    def style_of(e, kind, xy):
        if kind == "median": return "double"
        if math.hypot(xy[0] - 850.0, xy[1] - 195.0) < 500 or e["kind"] in LOW: return "gooseneck"      # old centre and residential streets: green curved
        return "galvanised"      # main roads: galvanised poles
    CLEAR = (855.0, 196.0, 9.0)      # keep the first view of the game free: start point (850,195), camera about 8.5 m east of it
    def in_clear(p): return math.hypot(p[0] - CLEAR[0], p[1] - CLEAR[1]) <= CLEAR[2]
    def place(e, ls, s, side_sgn, off, h, arms, kind, target=None):
        first = ls.interpolate(s); shift = (9, -9, 10, -10, 11, -11, 12, -12) if in_clear((first.x, first.y)) else ()
        for dd in shift or (0, 1, -1, 2, -2, 3, -3):
            ss = s + dd
            if not 0 <= ss <= ls.length: continue
            p = ls.interpolate(ss); q = ls.interpolate(min(ls.length, ss + 1)); p0 = ls.interpolate(max(0, ss - 1))
            tx, ty = q.x - p0.x, q.y - p0.y; tl = math.hypot(tx, ty) or 1; nx, ny = -ty / tl, tx / tl      # left normal
            if kind == "median":
                t = nearest_points(p, target)[1]; xy = ((p.x + t.x) / 2, (p.y + t.y) / 2); face = math.degrees(math.atan2(ny, nx))
            else:
                o_ = off[side_sgn] if isinstance(off, dict) else off; xy = (p.x + nx * o_ * side_sgn, p.y + ny * o_ * side_sgn); face = math.degrees(math.atan2(-ny * side_sgn, -nx * side_sgn))
            if in_clear(xy) or not ok(xy) or any(math.hypot(xy[0] - a, xy[1] - b) < 8.0 for a, b in placed[-400:] if abs(a - xy[0]) < 9 and abs(b - xy[1]) < 9): continue
            placed.append(xy); lights.append({"x": rnd(xy[0]), "y": rnd(xy[1]), "h": h, "arms": arms, "facing": round(face, 1), "kind": kind, "style": style_of(e, kind, xy), "road": e["way"], "src": "rule", "conf": "guess"}); tag[kind + str(h)] += 1; return
        tag["dropped"] += 1
    for e in sorted(edges, key=lambda e: e["id"]):
        k = e["kind"]; ls = LineString(e["pts"]); off = offs.get(e["way"], {1: e["w"] / 2 + 0.5, -1: e["w"] / 2 + 0.5})
        if e["id"] in medians:
            sp = 35.0; s = 10 + u(e["id"]) * sp
            while s < ls.length - 10: place(e, ls, s, 0, 0, 12, 2, "median", medians[e["id"]]); s += sp
            continue
        if e["id"] in used: continue
        if k in LOW:
            sp = LOW[k]; w = e["way"]; l, r_ = sides.get(w, (0, 0)); sgn = 1 if l > r_ else -1 if r_ > l else (1 if u(w) < 0.5 else -1)
            if l == 0 and r_ == 0 and e["w"] < 4.5: continue
            s = 8 + u(e["id"]) * sp
            while s < ls.length - 8: place(e, ls, s, sgn, off, 8, 1, "pole"); s += sp
        elif k in HIGH:
            sp = HIGH[k]
            for sgn in (1, -1):
                s = 8 + u(e["id"]) * sp + (sp / 2 if sgn < 0 else 0)
                while s < ls.length - 8: place(e, ls, s, sgn, off, 10, 1, "pole"); s += sp
    for T in tiles.values(): T["lights"] = []
    for i, lt in enumerate(lights):
        tk = (int(lt["x"] // 256), int(lt["y"] // 256))
        if tk in tiles: lt["id"] = f"L{i}"; tiles[tk]["lights"].append(lt)
    L.save_tiles(idx, tiles); print(len(lights), dict(tag))

if __name__ == "__main__": main()
