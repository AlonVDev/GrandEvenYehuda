#!/usr/bin/env python3
"""Pedestrian crossings (realistic-world plan, map item 3, owner O1). Re-runnable, after add_junctions.py. Tile field `crossings[]`:
 {id, x, y, ang (road direction at the crossing, degrees from +x, counter-clockwise; people cross perpendicular), road (way id), road_w (m, = crossing length),
  kind: "zebra" | "signal", src: "osm" | "osm_footway" | "rule" | "photo", conf: "known" | "inferred" | "guess", why, ring_zone?: true}
Sources, in priority order (a lower-priority crossing within 18 m of a higher one is dropped):
 1. photo: data/photos/crossings.json written by the geographer (hook, see data/README.md): {"v":1,"crossings":[{"x","y","kind":"zebra|signal|none","photo":"<catalogue id>","conf":"sure|likely","note"}]}.
    kind "none" means a photo shows NO crossing there: rule-made ones within 20 m are removed. Positions snap to the nearest car road.
 0. aerial (2026-12-22, above all others): zebras read by eye on the 2026 aerial (data/observed/street_marks.json; aerial-true + 0.25, 0.24 m), put on the moved road at the spot where they were seen.
    A mark with `ends` (both kerb ends read) is used exactly as read (`ends: true`, ang = square to it, road_w = its length). An older mark sits on the middle of the asphalt of the road it lies on:
    place first, direction second, a roundabout ring only when no arm is there. Two halves of one crossing on the same carriageway become one. A rule-made crossing goes only when its road was read there (streets_crossings.json: "read_none_here", or the whole way read) or an observed one stands within 18 m.
    x, y = middle of all the asphalt, road_w = kerb to kerb including parking strips; `off_m` in the report = how far the seen mark lies from our asphalt middle.
 2. osm: traffic[] nodes of kind crossing (OSM node, src osm, conf known).
 3. osm_footway: a footway/cycleway/pedestrian way that crosses a car road (src osm_footway, conf inferred).
 4. rule (all `conf: "guess"`, marked so the owner's photo walk can confirm or delete them): signalised junction legs (kind signal), legs of primary/secondary/tertiary roads at
    junctions (zebra), the nearest car road to a school/kindergarten/college POI within 60 m, the nearest car road to a bus stop or platform within 25 m
    (10 m along the road away from the nearest junction). Roundabout rings and legs shorter than 25 m get none."""
import collections, json, math, os, sys
from pyproj import Transformer
from shapely.geometry import LineString, Point
from shapely.ops import nearest_points
from shapely.strtree import STRtree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tilelib as L, basemap as BM, seen as SN
CAR = {"motorway", "motorway_link", "trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link", "tertiary", "tertiary_link", "unclassified", "residential", "living_street", "service"}
MAIN = {"primary", "secondary", "tertiary", "primary_link", "secondary_link", "tertiary_link"}
rnd = lambda v: round(float(v), 1)
O = json.load(open(L.D + "/config/params.json"))["origin"]
fwd = Transformer.from_crs("EPSG:4326", f"+proj=tmerc +lat_0={O['lat']} +lon_0={O['lon']} +k=1 +x_0=0 +y_0=0 +datum=WGS84 +units=m", always_xy=True)

def along(pts, d):
    """point and tangent angle at arclength d along polyline pts"""
    ls = LineString(pts); d = max(0.0, min(d, ls.length)); p = ls.interpolate(d); q = ls.interpolate(min(ls.length, d + 1.0)); p0 = ls.interpolate(max(0.0, d - 1.0))
    return p.x, p.y, math.degrees(math.atan2(q.y - p0.y, q.x - p0.x))

def main():
    idx = L.load_index(); tiles = L.load_tiles(idx)
    G = json.load(open(L.CH + "/roads_graph.json")); edges = {e["id"]: e for e in G["edges"]}
    cars = [(r, LineString(r["pts"])) for T in tiles.values() for r in T["roads"] if r["kind"] in CAR and not r.get("tunnel") and not r.get("bridge")]
    ct = STRtree([g for _, g in cars])
    rbw = {r["id"].split("_p")[0] for T in tiles.values() for r in T["roads"] if r.get("roundabout")}
    def nearest_road(x, y, maxd):
        p = Point(x, y); best = None
        for j in ct.query(p.buffer(maxd)):
            d = cars[j][1].distance(p)
            if d <= maxd and (best is None or d < best[0]): best = (d, j)
        if not best: return None
        r, g = cars[best[1]]; q = nearest_points(p, g)[1]; s = g.project(q); X, Y, a = along(r["pts"], s)
        return r, X, Y, a
    cand = []   # (priority, record)
    def add(pri, x, y, ang, road, w, kind, src, conf, why, **kw):
        cand.append((pri, {"x": rnd(x), "y": rnd(y), "ang": round(ang, 1), "road": road, "road_w": w, "kind": kind, "src": src, "conf": conf, "why": why, **kw}))
    # 0 seen on the aerial
    READ = set(); offs = []; lost = []
    if BM.exists() and os.path.exists(L.D + "/observed/street_marks.json"):
        READ = {w["way"].split("_p")[0] for w in json.load(open(L.D + "/observed/streets_crossings.json"))["ways"] if w["status"] == "read_none_here" or w["read_share"] >= 0.99}
        def fits(m):
            """the car roads a mark can belong to, best first: (cost, road number, metres along, X, Y, road direction, metres left of the middle). Its place counts first, then the noted direction
            (some older marks carry the walking direction instead: costs 1 m); a roundabout ring only when no arm is there."""
            x, y = m["x"] + BM.PAR[0], m["y"] + BM.PAR[1]; p = Point(x, y); out = []
            for j in ct.query(p.buffer(12)):
                r, g = cars[j]; d = g.distance(p); s = g.project(p); X, Y, a = along(r["pts"], s); t = abs((a - m["heading"] + 90) % 180 - 90) if m.get("heading") is not None else 0
                lat = math.cos(math.radians(a)) * (y - Y) - math.sin(math.radians(a)) * (x - X); beyond = max(0.0, d - L.edge_off(r, "left" if lat > 0 else "right")); turn = min(t / 20, 1 + (90 - t) / 20) if "ends" not in m else t / 20
                if d > 12 or beyond > 4.5 or (beyond > 1 and turn > 2): continue
                out.append((2 * beyond + turn + 0.1 * d + (0.5 if r["kind"] == "service" else 0) + (4 if r["id"].split("_p")[0] in rbw else 0), int(j), s, X, Y, a, math.copysign(d, lat)))
            return sorted(out)
        Z = [m for m in SN.marks() if m["type"] == "crossing_zebra" and m["confidence"] != "guess"]; exact = [m for m in Z if m.get("ends")]
        for m in exact:      # both kerb ends were read: used as they are
            (x0, y0), (x1, y1) = m["ends"]; f = fits(m)
            if not f: lost.append((m["id"], round(m["x"]), round(m["y"]), m["confidence"])); continue
            add(0, (x0 + x1) / 2 + BM.PAR[0], (y0 + y1) / 2 + BM.PAR[1], (math.degrees(math.atan2(y1 - y0, x1 - x0)) - 90) % 180, cars[f[0][1]][0]["id"].split("_p")[0], rnd(math.dist((x0, y0), (x1, y1))), "zebra", "aerial", "known" if m["confidence"] == "sure" else "inferred", "seen on the 2026 aerial, both ends read", mark=m["id"], ends=True)
        done = []; seen = []
        for m in Z:
            if m.get("ends") or any(LineString(e["ends"]).distance(Point(m["x"], m["y"])) < 2.5 for e in exact): continue
            f = fits(m)
            if f: seen.append((m, *f[0][1:]))
            else: lost.append((m["id"], round(m["x"]), round(m["y"]), m["confidence"]))
        for m, j, s, X, Y, a, lat in sorted(seen, key=lambda t: (t[0]["confidence"] != "sure", t[0]["id"])):
            if any(j2 == j and abs(s - s2) < 3.5 for j2, s2 in done): continue      # the other half of a crossing with a refuge, on the same carriageway
            half = [t[6] for t in seen if t[1] == j and abs(t[2] - s) < 3.5]; done.append((j, s)); r = cars[j][0]; offs.append(abs(sum(half) / len(half) - (L.edge_off(r, "left") - L.edge_off(r, "right")) / 2))
            add(0, X, Y, a, r["id"].split("_p")[0], r["w"], "zebra", "aerial", "known" if m["confidence"] == "sure" else "inferred", "seen on the 2026 aerial", mark=m["id"])
    # 2 osm
    for T in tiles.values():
        for t in T["traffic"]:
            if t["kind"] != "crossing": continue
            nr = nearest_road(t["x"], t["y"], 15)
            if nr: add(2, nr[1], nr[2], nr[3], nr[0]["id"].split("_p")[0], nr[0]["w"], "signal" if t.get("crossing") == "traffic_signals" else "zebra", "osm", "known", "osm crossing node", node=t.get("node"))
    # 3 footways across car roads
    cg = STRtree([g for _, g in cars]); n_fw = 0
    for T in tiles.values():
        for f in T["roads"]:
            if f["kind"] not in ("footway", "cycleway", "pedestrian"): continue
            fl = LineString(f["pts"])
            for j in cg.query(fl):
                r, g = cars[j]
                if not fl.crosses(g) or r["kind"] in ("service",): continue
                ip = fl.intersection(g)
                pts = [ip] if ip.geom_type == "Point" else list(getattr(ip, "geoms", []))
                for p in pts:
                    if p.geom_type != "Point": continue
                    X, Y, a = along(r["pts"], g.project(p)); add(3, X, Y, a, r["id"].split("_p")[0], r["w"], "zebra", "osm_footway", "inferred", "footway crosses road"); n_fw += 1
    # 4 rules
    swl = [LineString(r["pts"]) for T in tiles.values() for r in T["sidewalks"] + [x for x in T["roads"] if x["kind"] in ("footway", "cycleway", "pedestrian")]]
    swt = STRtree(swl)
    def walk_near(x, y, r=3.5): return any(swl[k].distance(Point(x, y)) <= r for k in swt.query(Point(x, y).buffer(r)))
    def both_sides(x, y, ang, w):
        a = math.radians(ang) + math.pi / 2; d = w / 2 + 1.6
        return walk_near(x + math.cos(a) * d, y + math.sin(a) * d) and walk_near(x - math.cos(a) * d, y - math.sin(a) * d)
    for T in tiles.values():
        for j in T["junctions"]:
            sig = j.get("signal"); mainrule = []; s = 1.2 * max(l["width"] for l in j["legs"]) / 2 + 1
            for l in j["legs"]:
                e = edges.get(l["road"])
                if not e or e["len"] < 25 or l["way"] in rbw: continue
                if sig or l["kind"] in MAIN:
                    st = (math.hypot(e["pts"][0][0] - j["x"], e["pts"][0][1] - j["y"]) < 0.6)
                    pts = e["pts"] if st else e["pts"][::-1]
                    X, Y, a = along(pts, s + (3.0 if sig else 2.5))
                    if sig: add(4, X, Y, a, l["way"], l["width"], "signal", "rule", "guess", "signalised junction leg", **({"ring_zone": True} if j.get("ring_zone") else {}))
                    elif both_sides(X, Y, a, l["width"]): mainrule.append((-l["width"], X, Y, a, l["way"], l["width"], j))
            for _, X, Y, a, way, w, jj in sorted(mainrule)[:1 if len(j["legs"]) == 3 else 2]:      # 1 per three-way junction, 2 per four-way: the widest legs with a walkway on both sides
                add(5, X, Y, a, way, w, "zebra", "rule", "guess", "main-road junction leg (walkway on both sides)", **({"ring_zone": True} if jj.get("ring_zone") else {}))
    for T in tiles.values():
        for p in T["pois"]:
            if p.get("ring"): continue
            k = p["kind"]
            if k in ("amenity:school", "amenity:kindergarten", "amenity:college"):
                nr = nearest_road(p["x"], p["y"], 60)
                if nr and nr[0]["kind"] not in ("primary", "trunk", "motorway", "trunk_link") and nr[0]["kind"] != "service": add(6, nr[1], nr[2], nr[3], nr[0]["id"].split("_p")[0], nr[0]["w"], "zebra", "rule", "guess", "near school or kindergarten")
            elif k in ("public_transport:platform", "highway:bus_stop"):
                nr = nearest_road(p["x"], p["y"], 25)
                if nr and nr[0]["kind"] in ("residential", "tertiary", "secondary", "primary", "unclassified", "living_street"):
                    r = nr[0]; g = LineString(r["pts"]); s0 = g.project(Point(nr[1], nr[2])); sh = 10.0 if s0 < g.length / 2 else -10.0
                    X, Y, a = along(r["pts"], s0 + sh); add(7, X, Y, a, r["id"].split("_p")[0], r["w"], "zebra", "rule", "guess", "near bus stop")
    # 1 photo hook
    ph = L.D + "/photos/crossings.json"; none_pts = []
    if os.path.exists(ph):
        for c in json.load(open(ph)).get("crossings", []):
            x, y = (c["x"], c["y"]) if "x" in c else fwd.transform(c["lon"], c["lat"])
            if c.get("kind") == "none": none_pts.append((x, y)); continue
            nr = nearest_road(x, y, 20)
            if nr: add(1, nr[1], nr[2], nr[3], nr[0]["id"].split("_p")[0], nr[0]["w"], c.get("kind", "zebra"), "photo", "known" if c.get("conf") == "sure" else "inferred", "photo " + str(c.get("photo", "")), **({"note": c["note"]} if c.get("note") else {}))
    cand = [(p, r) for p, r in cand if not any(math.hypot(r["x"] - x, r["y"] - y) <= 20 for x, y in none_pts) or r["src"] == "photo"]
    cand = [(p, r) for p, r in cand if r["src"] not in ("rule", "osm_footway") or not SN.near("no_crossing", r["x"], r["y"], 6)]
    cand.sort(key=lambda t: (t[0], not t[1].get("ends"), t[1]["x"], t[1]["y"])); kept = []
    for pri, r in cand:
        if any(math.hypot(r["x"] - k["x"], r["y"] - k["y"]) <= (18 if pri >= 3 or kp < pri else 2.5 if r.get("ends") and k.get("ends") else 4) for kp, k in kept): continue    # OSM and photo crossings only drop duplicates (4 m)
        kept.append((pri, r))
    drop = [r for p, r in kept if r["src"] == "rule" and r["road"] in READ]; kept = [(p, r) for p, r in kept if not (r["src"] == "rule" and r["road"] in READ)]
    sig = [r for _, r in cand if r["kind"] == "signal"]
    for p, r in kept:      # a seen zebra on a signalised leg keeps the lights
        if p == 0 and any(s["road"] == r["road"] and math.hypot(s["x"] - r["x"], s["y"] - r["y"]) < 12 for s in sig): r["kind"] = "signal"
    if BM.exists():      # the middle of the asphalt, kerb to kerb
        for _, r in kept:
            if r.get("ends"): continue      # as it was read
            nr = nearest_road(r["x"], r["y"], 3)
            if not nr: continue
            l_, rr = L.edge_off(nr[0], "left"), L.edge_off(nr[0], "right"); a = math.radians(nr[3]); o = (l_ - rr) / 2; r["x"], r["y"], r["road_w"] = rnd(nr[1] - math.sin(a) * o), rnd(nr[2] + math.cos(a) * o), rnd(l_ + rr)
    for T in tiles.values(): T["crossings"] = []
    kept = [r for _, r in kept]
    for i, r in enumerate(kept):
        tk = (int(r["x"] // 256), int(r["y"] // 256))
        if tk in tiles: r["id"] = f"x{i}"; tiles[tk]["crossings"].append(r)
    L.save_tiles(idx, tiles)
    c = collections.Counter((r["src"], r["why"]) for r in kept)
    print(len(kept), dict(c))
    if offs:
        offs.sort(); msg = f"# Crossings (add_crossings.py)\n{len(kept)} crossings: {collections.Counter(r['src'] for r in kept).most_common()}. Seen on the aerial: {sum(bool(r.get('ends')) for r in kept)} with both ends read, used as read, and {len(offs)} put on the middle of their road (marks with no road beside them: {len(lost)} {lost[:12]}). Distance of the seen mark from the middle of our asphalt: median {offs[len(offs) // 2]:.2f} m, 90% within {offs[int(len(offs) * .9)]:.2f} m. Rule-made ones removed because their road was read and has none: {len(drop)}.\n"
        open(L.D + "/reports/crossings.md", "w").write(msg); print(msg)

if __name__ == "__main__": main()
