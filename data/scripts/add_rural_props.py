#!/usr/bin/env python3
"""Power poles, play equipment, guard rails and field fences by rule (2026-12-21). Re-runnable, after add_lights.py / use_parcels.py. All `src: "rule"`, `conf: "guess"`:
no source says where any of these stand.
 poles[] {id, x, y, yaw, kind plain|mv, line, seq}: `plain` along older residential and living streets within 1200 m of the start point (not Bnei Dror), `mv` along tertiary-and-up
   roads more than 600 m from the start; 37 m / 40 m apart, one side, just inside the outer sidewalk edge (or 0.6 m beyond the asphalt), yaw = the pole's front (lamp side) toward the
   road, degrees counter-clockwise from east. Clear of gates, crossings, lights, trees, buildings, junctions and plots; a wire (consecutive seq) never crosses a building and is
   never longer than 60 m: otherwise a new `line` starts.
 play_equipment[] {type slide|swing, x, y, facing}: one of each in every playground with room (0.8 m inside the edge, 4 m apart, clear of trees).
 guardrails[] {pts}: both edges of trunk roads (road on the right walking along pts), away from junctions and other roads (bridges have their own parapets; no embankment data exists).
 wire_fences[] {pts}: farmland edges within 6 m of a road's asphalt, 0.5 m into the field."""
import collections, hashlib, math, os, re, sys
from shapely.geometry import LineString, MultiLineString, Point, Polygon
from shapely.ops import linemerge, unary_union
from shapely.strtree import STRtree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tilelib as L
CAR = {"motorway", "motorway_link", "trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link", "tertiary", "tertiary_link", "unclassified", "residential", "living_street", "service"}
START = (850.0, 195.0); rnd = lambda v: round(float(v), 1)
def u(s): return int(hashlib.md5(str(s).encode()).hexdigest()[:8], 16) / 0xFFFFFFFF
def lines_of(g):
    if g.is_empty: return []
    return [g] if g.geom_type == "LineString" else [x for x in getattr(g, "geoms", []) if x.geom_type == "LineString"]
def tile_of(x, y): return (int(x // 256), int(y // 256))

def main():
    idx = L.load_index(); tiles = L.load_tiles(idx)
    for T in tiles.values():
        T["poles"] = []; T["play_equipment"] = []; T["guardrails"] = []; T["wire_fences"] = []
    roads = [r for T in tiles.values() for r in T["roads"] if r["kind"] in CAR and not r.get("tunnel")]
    asph = unary_union([L.asphalt(r) for r in roads if not r.get("bridge")])
    plots = [Polygon(p["ring"], p.get("holes") or []).buffer(0) for T in tiles.values() for p in T["plots"]]
    blds = [Polygon(b["ring"]) for T in tiles.values() for b in T["buildings"]]
    junc = [Polygon(j["ring"]).buffer(1.5) for T in tiles.values() for j in T["junctions"]]
    pt, bt, jt = STRtree(plots), STRtree(blds), STRtree(junc)
    def pts_tree(xy): return (STRtree([Point(*p) for p in xy]), xy) if xy else None
    gates = pts_tree([(p["gate"]["x"], p["gate"]["y"]) for T in tiles.values() for p in T["plots"] if p.get("gate")])
    cross = pts_tree([(c["x"], c["y"]) for T in tiles.values() for c in T["crossings"]])
    lights = pts_tree([(l["x"], l["y"]) for T in tiles.values() for l in T["lights"]])
    trees = pts_tree([(t[0], t[1]) for T in tiles.values() for t in T.get("trees_v2", [])])
    def near(tr, p, r):
        if tr is None: return False
        return any(math.hypot(tr[1][j][0] - p.x, tr[1][j][1] - p.y) <= r for j in tr[0].query(p.buffer(r)))
    def clear(p):
        if any(plots[j].distance(p) < 0.15 for j in pt.query(p.buffer(0.15))): return False
        if any(blds[j].distance(p) < 0.6 for j in bt.query(p.buffer(0.6))) or any(junc[j].contains(p) for j in jt.query(p)): return False
        if asph.contains(p): return False
        return not (near(gates, p, 2.5) or near(cross, p, 4.0) or near(lights, p, 2.5) or near(trees, p, 1.2))
    car_lines = [LineString(r["pts"]) for r in roads]; car_way = [r["id"].split("_p")[0] for r in roads]; rt = STRtree(car_lines)
    def toward_road(p, way):
        """unit vector from p to the nearest car-road centreline, or None when another road is nearer than the pole's own (between carriageways, at a junction)"""
        near_ = [(car_lines[j].distance(p), j) for j in rt.query(p.buffer(40))]
        own = [t for t in near_ if car_way[t[1]] == way]
        if not own: return None
        d_own, j = min(own)
        if min(near_)[0] < d_own - 0.01: return None
        q = car_lines[j].interpolate(car_lines[j].project(p)); vx, vy = q.x - p.x, q.y - p.y; n_ = math.hypot(vx, vy)
        return (vx / n_, vy / n_) if n_ > 0.1 else None
    def wire_ok(a, b):
        w = LineString([a, b])
        return w.length <= 60 and not any(blds[j].distance(w) < 0.5 for j in bt.query(w.buffer(0.5)))
    # ---- poles
    ways = collections.defaultdict(list)
    for r in roads:
        if not r.get("ring") and not r.get("bridge"): ways[r["id"].split("_p")[0]].append(r)
    hoods = [(Polygon(a["ring"]).buffer(0), a.get("name")) for T in tiles.values() for a in T["areas"] if a["kind"] == "residential" and a.get("name") == "בני דרור"]
    n_pole = 0; lines = 0; stats = collections.Counter()
    for way in sorted(ways):
        rs = ways[way]; kind = rs[0]["kind"]
        merged = lines_of(linemerge(MultiLineString([r["pts"] for r in rs if len(r["pts"]) > 1]))) if len(rs) > 1 else [LineString(rs[0]["pts"])]
        for part, ls in enumerate(merged):
            mid = ls.interpolate(0.5, normalized=True); d = math.hypot(mid.x - START[0], mid.y - START[1])
            if ls.length < 70: continue
            if kind in ("residential", "living_street") and d < 1200 and not any(g.contains(mid) for g, _ in hoods): ptype, step = "plain", 37.0
            elif kind in ("tertiary", "secondary", "primary") and d > 600: ptype, step = "mv", 40.0
            else: continue
            side = "left" if u(way) < 0.5 else "right"; sgn = 1 if side == "left" else -1
            r0 = rs[0]; sw = (r0.get("sidewalk_w") or {}).get(side, 0.0)
            off = L.edge_off(r0, side) + (0.3 + sw - 0.35 if sw > 0.8 else 0.6)
            run = []      # (pole, along) of the current line
            def flush():
                nonlocal lines, n_pole
                if len(run) >= 2:
                    lines += 1
                    for q, rec in enumerate(run):
                        rec.update({"seq": q, "line": f"pl{lines}", "id": f"pl{lines}_{q}"}); tiles[tile_of(rec["x"], rec["y"])]["poles"].append(rec); n_pole += 1; stats[rec["kind"]] += 1
                run.clear()
            s = 6 + u(way + str(part)) * 8
            while s < ls.length - 3:
                got = None
                for dd in (0, 2, -2, 4, -4, 6, -6):
                    ss = s + dd
                    if not 0 <= ss <= ls.length: continue
                    p = ls.interpolate(ss); a = ls.interpolate(max(0, ss - 1)); b = ls.interpolate(min(ls.length, ss + 1))
                    tx, ty = b.x - a.x, b.y - a.y; tl = math.hypot(tx, ty) or 1; nx, ny = -ty / tl * sgn, tx / tl * sgn
                    q = Point(p.x + nx * off, p.y + ny * off)
                    q = Point(rnd(q.x), rnd(q.y)); v = toward_road(q, way)
                    if v and tile_of(q.x, q.y) in tiles and clear(q): got = {"x": q.x, "y": q.y, "yaw": round(math.degrees(math.atan2(v[1], v[0])), 1), "kind": ptype, "src": "rule", "conf": "guess"}; break
                if got:
                    turn_ = run and abs((got["yaw"] - run[-1]["yaw"] + 180) % 360 - 180) > 90      # the line turned back on itself: no cable across
                    if run and (turn_ or not wire_ok((run[-1]["x"], run[-1]["y"]), (got["x"], got["y"]))): flush()
                    run.append(got)
                else: flush()
                s += step
            flush()
    # ---- play equipment
    grounds = collections.defaultdict(list)
    for k, T in tiles.items():
        for a in T["areas"]:
            if a["kind"] == "playground": grounds[re.sub(r"(_p\d+)+$", "", a["id"])].append(Polygon(a["ring"], a.get("holes") or []).buffer(0))
    n_play = collections.Counter()
    for gid in sorted(grounds):
        g = unary_union(grounds[gid]).buffer(-0.8)
        if g.is_empty: n_play["too small"] += 1; continue
        x0, y0, x1, y1 = g.bounds; cand = []
        for i in range(int((x1 - x0) / 1.0) + 1):
            for j in range(int((y1 - y0) / 1.0) + 1):
                p = Point(rnd(x0 + i), rnd(y0 + j))
                if g.contains(p) and not near(trees, p, 1.2) and not any(blds[b].distance(p) < 1.0 for b in bt.query(p.buffer(1.0))) and not asph.contains(p): cand.append(p)
        if not cand: n_play["no room"] += 1; continue
        c = g.centroid; a = min(cand, key=lambda p: u(gid + f"{p.x},{p.y}"))
        far = [p for p in cand if p.distance(a) >= 4.0]
        items = [("slide", a)] + ([("swing", min(far, key=lambda p: u(gid + f"s{p.x},{p.y}")))] if far else [])
        for typ, p in items:
            if tile_of(p.x, p.y) in tiles:
                tiles[tile_of(p.x, p.y)]["play_equipment"].append({"type": typ, "x": p.x, "y": p.y, "facing": round(math.degrees(math.atan2(c.y - p.y, c.x - p.x)) % 360, 1), "src": "rule", "conf": "guess"}); n_play[typ] += 1
    # ---- guard rails on trunk roads, wire fences on farmland next to roads
    jall = unary_union(junc) if junc else Polygon()
    def add_lines(key, geom, minlen=8.0):
        n = 0
        for ln in lines_of(geom):
            if ln.length < minlen: continue
            mid = ln.interpolate(0.5, normalized=True); k = tile_of(mid.x, mid.y)
            if k not in tiles: continue
            tiles[k][key].append({"pts": [[rnd(x), rnd(y)] for x, y in ln.simplify(0.3).coords], "src": "rule", "conf": "guess"}); n += 1
        return n
    n_rail = 0
    other = asph
    for r in roads:
        if r["kind"] != "trunk" or r.get("bridge") or r.get("ring"): continue
        ls = LineString(r["pts"])
        for side, sgn in (("left", 1), ("right", -1)):
            try: o = ls.offset_curve(sgn * (L.edge_off(r, side) + 0.6))
            except Exception: continue
            cut = o.difference(jall.buffer(3)).difference(other)
            for ln in lines_of(cut):
                m = ln.interpolate(0.5, normalized=True); a_ = ln.interpolate(max(0, ln.length / 2 - 1)); b_ = ln.interpolate(min(ln.length, ln.length / 2 + 1))
                q = ls.interpolate(ls.project(m))
                jn = min(rt.query(m.buffer(40)), key=lambda j: car_lines[j].distance(m), default=None)
                if jn is None or car_way[jn] != r["id"].split("_p")[0]: continue      # another road is nearer: a rail facing one of them turns its back on the other
                if (b_.x - a_.x) * (q.y - m.y) - (b_.y - a_.y) * (q.x - m.x) > 0: ln = LineString(list(ln.coords)[::-1])      # the rail face is on the right of pts: put the road there
                n_rail += add_lines("guardrails", ln)
    n_fence = 0
    zone = asph.buffer(6.0)
    for k, T in tiles.items():
        for a in T["areas"]:
            if a["kind"] != "farmland" or a.get("ring_zone"): continue
            g = Polygon(a["ring"], a.get("holes") or []).buffer(-0.5)
            if g.is_empty: continue
            for pg in ([g] if g.geom_type == "Polygon" else list(g.geoms)):
                n_fence += add_lines("wire_fences", pg.exterior.intersection(zone).difference(asph.buffer(0.8)).difference(jall))
    L.save_tiles(idx, tiles)
    print(f"poles {n_pole} on {lines} lines {dict(stats)}; play {dict(n_play)} in {len(grounds)} playgrounds; guardrail pieces {n_rail}; wire fence pieces {n_fence}")

if __name__ == "__main__": main()
