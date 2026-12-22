#!/usr/bin/env python3
"""Street widths: parking and sidewalk widths per road side (2026-12-16 owner decision, from data/measurements/scale-check.md). Re-runnable; run after road_attrs.py and before add_junctions.py.
Road `w` keeps meaning the driving carriageway. New road fields:
  parking      {left, right: {type: none|parallel|angled|perpendicular, width_m}, src: "measured"|"rule"}  (left/right along the road's pts); total asphalt = w + parking
  sidewalk_w   {left, right} metres, 0 where the side has no sidewalk; sidewalk_w_src
  narrowed     true where the rule widths were reduced so nothing overlaps a building (parking dropped last)
Measured (aerial 0.126 m/px, council street; src "measured", applies to pieces within 100 m of the measured point): HaMeyasdim east (955,172): angled parking right 3.6 m, sidewalk/plaza right 8.0;
HaMeyasdim west (707,184): angled parking right 4.5 m, left sidewalk 2.1; HaHistadrut south-east (850,292): right sidewalk 3.5 m. The side is read along the road's pts and checked on the review picture.
Rule (src "rule"): sidewalk width by class (residential, living street, unclassified 2.0; tertiary 2.5; secondary, primary, trunk 3.0; +0.5 within 250 m of the start point (850,195)); parallel parking 2.3 m on ONE side of
residential roads of 5.5 m or more (the side with a sidewalk, by hash when both have one) and, within 250 m of the start point, tertiary roads; none on living streets, service roads, links, roundabouts, bridges.
Generated sidewalks (src generated) are rebuilt from the new widths: offset = asphalt edge + 0.3 m gap + width / 2, clipped by buildings (0.3 m) and the asphalt of other roads, pieces of 3 m or more.
Since the map correction (2026-12-22): with data/base/ present, the measured asphalt between the kerbs (measurements/road-alignment.json, 5+ stations) replaces the class width: w = measured - parking (`w_src: "measured"`,
`w_class` = the old class width); measured sidewalks (kerb to parcel line) win over the rule (src "aerial"), other sidewalks end at the private parcel line; parking rows seen by eye along 40% of a side count (src "seen"); shorter rows are drawn as `marks` (add_street_marks.py) and cut the generated sidewalk, which goes behind the row where there is room.
Report: reports/road_widths.md"""
import collections, hashlib, json, math, os, re, sys
from shapely.geometry import LineString, Point
from shapely.ops import substring, unary_union
from shapely.strtree import STRtree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tilelib as L, seen as SN
CAR = {"motorway", "motorway_link", "trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link", "tertiary", "tertiary_link", "unclassified", "residential", "living_street", "service"}
START = (850.0, 195.0); GAP = 0.3
MEASURED = [  # (way, point, radius, {side: ...})
    ("w37117138", (955, 172), 100, {"parking": {"right": ("angled", 3.6)}, "sw": {"right": 8.0}}),
    ("w1083211446", (707, 184), 100, {"parking": {"right": ("angled", 4.5)}, "sw": {"left": 2.1}}),
    ("w1571343142", (850, 292), 100, {"sw": {"right": 3.5}}),
]
SW_CLASS = {"residential": 2.0, "living_street": 2.0, "unclassified": 2.0, "tertiary": 2.5, "secondary": 3.0, "primary": 3.0, "trunk": 3.0}
def u(s): return int(hashlib.md5((str(s) + "pk").encode()).hexdigest()[:8], 16) / 0xFFFFFFFF
rnd = lambda v: round(float(v), 1)
def lines_of(g):
    if g.is_empty: return []
    return [g] if g.geom_type == "LineString" else [x for x in getattr(g, "geoms", []) if x.geom_type == "LineString"]
def band(ls, a, b, sgn):
    try: return ls.offset_curve(sgn * a), ls.offset_curve(sgn * b)
    except Exception: return None, None

MINW = {True: 3.0, False: 4.5}      # one-way / two-way: the least driving width left beside a parking strip (measured asphalt below that: no strip)
def pw(pk, side): return pk[side]["width_m"] if pk[side]["type"] != "none" else 0.0
def measured():
    """way id -> {W: measured asphalt between the kerbs (parking included), left, right: measured kerb to parcel line} from measurements/road-alignment.json"""
    p = L.D + "/measurements/road-alignment.json"; out = {}
    if not os.path.exists(p): return out
    for r in json.load(open(p))["roads"]:
        q = out.setdefault(r["id"], {"n": 0, "W": 0.0, "left": None, "right": None})
        if r["surface_width_m"] and r["width_stations"] >= 5: q["W"] = (q["W"] * q["n"] + r["surface_width_m"] * r["width_stations"]) / (q["n"] + r["width_stations"]); q["n"] += r["width_stations"]
        for s in ("left", "right"): q[s] = q[s] or r[f"sidewalk_{s}_m"]
    for w, f in SN.FIX.get("roads", {}).items():      # read by eye where the program could not (config/seen_fixes.json)
        if f.get("w"): out[w] = {**out.get(w, {"n": 0, "left": None, "right": None}), "n": 1, "W": f["w"], "eye": True}
    return {k: v for k, v in out.items() if v["n"] or v["left"] or v["right"]}
def seen_parking(roads, marks):
    """parking rows read by eye (observed/street_marks.json) that cover at least 40% of one side of a road: {way id: {side: (type, depth)}}. roads = [(id, record, line)]"""
    cars = [t for t in roads if t[1]["kind"] in CAR and not t[1].get("bridge") and not t[1].get("tunnel")]; T = STRtree([t[2] for t in cars]); tot = collections.defaultdict(list)
    for m in marks:
        if m["type"] != "parking_bays" or m["confidence"] == "guess" or not m.get("length_m"): continue
        p = Point(m["x"] + 0.25, m["y"] + 0.24); best = None
        for j in T.query(p.buffer(9)):
            ls = cars[j][2]; d = ls.distance(p); s = ls.project(p); a, b = ls.interpolate(max(0, s - 2)), ls.interpolate(min(ls.length, s + 2)); h = math.degrees(math.atan2(b.y - a.y, b.x - a.x))
            if d < 9 and d > 1.5 and abs((h - m["heading"] + 90) % 180 - 90) < 25 and (best is None or d < best[0]): best = (d, j, "left" if (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) > 0 else "right")
        if best: tot[(cars[best[1]][0], best[2])].append((m["length_m"], m.get("width_m") or 2.3))
    ln = collections.Counter()
    for t in cars: ln[t[0]] += t[2].length
    out = {}
    for (w, side), v in tot.items():
        if sum(a for a, _ in v) >= 0.4 * ln[w]: dep = sum(a * b for a, b in v) / sum(a for a, _ in v); out.setdefault(w, {})[side] = ("parallel" if dep < 3.4 else "angled" if dep < 4.6 else "perpendicular", rnd(min(max(dep, 2.0), 5.0)))
    return out
def plan(r, ls, MEAS={}, SEEN={}):
    """(driving width, parking per side, its source, sidewalk width per side, its source) of one road piece, before anything is narrowed. `w_class` = the class width of a road that got a measured one."""
    way = r["id"].split("_p")[0]; mid = ls.interpolate(0.5, normalized=True); ss = r.get("sidewalk_sides") or {"left": False, "right": False}; ss = {"left": False, "right": False} if SN.FIX.get("roads", {}).get(way, {}).get("sidewalks") is False else ss; w0 = r.get("w_class", r["w"]); m = MEAS.get(r["id"]) or {}; W = m.get("W") or None
    if r["kind"] == "service" and (W or 0) > 7.5 and not m.get("eye"): W = None      # a yard or car park, not a road
    centre = math.hypot(mid.x - START[0], mid.y - START[1]) < 250
    sw = {s: (SW_CLASS.get(r["kind"].replace("_link", ""), 0.0) + (0.5 if centre else 0.0)) if ss[s] else 0.0 for s in ("left", "right")}
    pk = {"left": {"type": "none", "width_m": 0.0}, "right": {"type": "none", "width_m": 0.0}}; psrc = swsrc = "rule"; round_ = r.get("roundabout")
    if not round_ and w0 >= 5.5 and (r["kind"] == "residential" or (r["kind"] == "tertiary" and centre)):
        opts = [s for s in ("left", "right") if ss[s]] or ["right"]; side = opts[0] if len(opts) == 1 else ("left" if u(way) < 0.5 else "right"); pk[side] = {"type": "parallel", "width_m": 2.3}
    if r["id"] in SEEN and not round_: pk = {s: ({"type": SEEN[r["id"]][s][0], "width_m": SEEN[r["id"]][s][1]} if s in SEEN[r["id"]] else {"type": "none", "width_m": 0.0}) for s in pk}; psrc = "seen"
    for mway, (mx, my), rad, q in MEASURED:
        if way == mway and ls.distance(Point(mx, my)) < rad:
            for side, (t_, w_) in (q.get("parking") or {}).items(): pk[side] = {"type": t_, "width_m": w_}; psrc = "measured"
            for side, w_ in (q.get("sw") or {}).items(): sw[side] = w_; swsrc = "measured"
    if swsrc == "rule":
        for s in ("left", "right"):
            if m.get(s) and ss[s]: sw[s] = min(max(m[s] - GAP, 0.8), 6.0); swsrc = "aerial"      # kerb to parcel line, less the kerb
    w = w0
    if r.get("w_src") == "observed": w = r["w"]
    elif W:
        w = W - pw(pk, "left") - pw(pk, "right")
        if w < MINW[bool(r.get("oneway"))]:
            pk = {s: {"type": "none", "width_m": 0.0} for s in pk}; psrc = "rule"; w = W      # too narrow for a strip beside the lanes
    return w, pk, psrc, sw, swsrc
def measure(r, ls, MEAS, SEEN):
    """put the measured driving width and the parking on a road record (apply_alignment.py)"""
    if r["kind"] not in CAR or r.get("tunnel") or r.get("bridge"): return
    w, pk, psrc, *_ = plan(r, ls, MEAS, SEEN)
    if (MEAS.get(r["id"]) or {}).get("W"): r["w_class"] = r["w"]; r["w"] = rnd(w); r["w_src"] = "observed" if MEAS[r["id"]].get("eye") else "measured"
    r["parking"] = {**pk, "src": psrc}
def parcel_lines():
    """parcels that carry buildings, or None without the cached parcels"""
    p = L.D + "/raw/govmap/api/identify_all.json"
    if not os.path.exists(p): return None
    sys.path.append(L.D + "/measurements"); from align_lib import parcels
    return [q for q, _ in parcels() if q.area > 5]

def main():
    import basemap as BM
    from shapely.geometry import Polygon
    idx = L.load_index(); tiles = L.load_tiles(idx); bl = [Polygon(b["ring"]).buffer(0.2) for T in tiles.values() for b in T["buildings"]]
    bt = STRtree(bl); stat = collections.Counter(); gens = set(); based = BM.exists(); MEAS = measured() if based else {}
    for v in (BM.layer("sidewalks") if based else {k: T["sidewalks"] for k, T in tiles.items()}).values():
        for s in v:
            m = re.match(r"g((?:w|r)\d+|ov_[0-9a-f-]+)(?:_p\d+)*([lr])", s["id"])
            if s.get("src") == "generated" and m: gens.add((m.group(1), "left" if m.group(2) == "l" else "right"))
    PC = parcel_lines(); held = []
    if PC:      # only parcels that carry a building: open land and street parcels do not limit a sidewalk
        rp = STRtree([Polygon(b["ring"]).buffer(0).representative_point() for T in tiles.values() for b in T["buildings"]]); held = [p for p in PC if len(rp.query(p, predicate="contains"))]
    ht = STRtree(held) if held else None
    def room(ls, a, sgn):
        """typical distance from the asphalt edge to the private parcels along one side, or None"""
        d = []
        for k in range(max(2, int(ls.length / 8))):
            s = (k + 0.5) * ls.length / max(2, int(ls.length / 8)); p, q0, q1 = ls.interpolate(s), ls.interpolate(max(0, s - 1)), ls.interpolate(min(ls.length, s + 1)); tx, ty = q1.x - q0.x, q1.y - q0.y; l_ = math.hypot(tx, ty) or 1; nx, ny = -ty / l_ * sgn, tx / l_ * sgn
            ray = LineString([(p.x + nx * (a - 1.5), p.y + ny * (a - 1.5)), (p.x + nx * (a + 6), p.y + ny * (a + 6))]); h = [ray.intersection(held[j]) for j in ht.query(ray)]; h = [g.distance(Point(ray.coords[0])) - 1.5 for g in h if not g.is_empty]
            if h: d.append(min(h))
        return sorted(d)[len(d) // 2] if len(d) >= 2 else None
    def hits(ls, a, b, sgn):
        o1, o2 = band(ls, a, b, sgn)
        if o1 is None or o1.is_empty or o2 is None or o2.is_empty: return False
        c1 = [p for g in lines_of(o1) for p in g.coords]; c2 = [p for g in lines_of(o2) for p in g.coords][::-1]
        if len(c1) < 2 or len(c2) < 2: return False
        pg = Polygon(c1 + c2).buffer(0)
        return any(bl[j].intersects(pg) and bl[j].intersection(pg).area > 0.5 for j in bt.query(pg))
    # 1. parking and sidewalk widths
    for T in tiles.values():
        for r in T["roads"]:
            r.pop("narrowed", None)
            if r["kind"] not in CAR or r.get("tunnel") or r.get("bridge"): r.pop("parking", None); r.pop("sidewalk_w", None); continue
            ls = LineString(r["pts"]); old = r.get("parking") or {}; seen = {r["id"]: {s: (old[s]["type"], old[s]["width_m"]) for s in ("left", "right") if old[s]["type"] != "none"}} if old.get("src") == "seen" else {}
            w, pk, psrc, sw, swsrc = plan(r, ls, MEAS, seen)
            if r.get("w_src") == "measured": r["w"] = rnd(w)
            if swsrc == "rule" and ht is not None and not r.get("ring"):
                for side, sgn in (("left", 1), ("right", -1)):
                    if sw[side] <= 0: continue
                    q = room(ls, r["w"] / 2 + pw(pk, side), sgn)
                    if q is not None and q - GAP < sw[side] - 0.1: sw[side] = max(1.2, q - GAP); stat["sidewalks cut to the parcel line"] += 1
            # narrow where a building is in the way (never for measured values; parking goes last)
            if psrc != "measured" and swsrc != "measured":
                for side, sgn in (("left", 1), ("right", -1)):
                    if sw[side] <= 0 and pk[side]["type"] == "none": continue
                    def total(): return r["w"] / 2 + pk[side]["width_m"], r["w"] / 2 + pk[side]["width_m"] + GAP + sw[side]
                    a, b = total()
                    if not hits(ls, a, b, sgn): continue
                    for w_ in (1.6, 1.2):
                        if sw[side] > w_: sw[side] = w_; a, b = total()
                        if not hits(ls, a, b, sgn): r["narrowed"] = True; break
                    else:
                        if pk[side]["type"] != "none" and hits(ls, r["w"] / 2, a, sgn) and psrc != "seen": pk[side] = {"type": "none", "width_m": 0.0}; sw[side] = max(sw[side], 1.2) if sw[side] else 0.0; r["narrowed"] = True; a, b = total()
                        if hits(ls, a, b, sgn) and sw[side] > 1.0: sw[side] = 1.0; r["narrowed"] = True
                        elif "narrowed" not in r: r["narrowed"] = True
            r["parking"] = {**pk, "src": psrc}; r["sidewalk_w"] = {"left": rnd(sw["left"]), "right": rnd(sw["right"])}; r["sidewalk_w_src"] = swsrc
            stat["roads"] += 1; stat["narrowed"] += bool(r.get("narrowed")); stat["with parking"] += any(pk[s]["type"] != "none" for s in pk); stat["measured asphalt"] += r.get("w_src") == "measured"; stat["parking " + psrc] += any(pk[s]["type"] != "none" for s in pk); stat["sidewalk widths " + swsrc] += any(sw.values())
    if based:
        import clear_roads; cl = clear_roads.clear(idx, tiles, CAR); bl[:] = [Polygon(b["ring"]).buffer(0.2) for T in tiles.values() for b in T["buildings"]]; bt = STRtree(bl)
    # 2. rebuild the generated sidewalks
    surf = []; surf_way = []
    for T in tiles.values():
        for r in T["roads"]:
            if r["kind"] in CAR and not r.get("tunnel") and not r.get("bridge"): surf.append(L.asphalt(r)); surf_way.append(r["id"].split("_p")[0])
    st = STRtree(surf); BAYS = [g.buffer(0.15, join_style=2) for g in SN.bay_areas(tiles)] if based else []; yt = STRtree(BAYS)      # a parking row seen from above beats a generated sidewalk
    for k, T in tiles.items():
        T["sidewalks"] = [s for s in T["sidewalks"] if s.get("src") != "generated"]; made = 0
        for r in T["roads"]:
            if r["kind"] not in CAR or r.get("tunnel") or r.get("bridge") or "sidewalk_w" not in r: continue
            way = r["id"].split("_p")[0]; ls = LineString(r["pts"])
            for side, sgn in (("left", 1), ("right", -1)):
                w_ = r["sidewalk_w"][side]
                if w_ <= 0 or (way, side) not in gens: continue
                off = L.edge_off(r, side) + GAP + w_ / 2
                try: o = ls.offset_curve(sgn * off)
                except Exception: continue
                if o.is_empty: continue
                cut = unary_union([bl[j] for j in bt.query(o.buffer(0.1))] + [surf[j] for j in st.query(o.buffer(w_ / 2)) if surf_way[j] != way])
                behind = []
                if r["sidewalk_w_src"] != "measured" and BAYS:      # only the hand-measured council-street sidewalks stay: the others are a width on our line, a row is seen
                    hit = [j for j in yt.query(o.buffer(w_ / 2, cap_style=2), predicate="intersects")]; stat["sidewalks cut for a seen parking row"] += bool(hit)
                    for j in hit:      # behind the row, where the parcels leave room
                        e = L.edge_off(r, side); q = room(ls, e, sgn) if ht is not None and not r.get("ring") else None; c = [ls.distance(Point(p)) for p in list(BAYS[j].exterior.coords)[:4]]; t = [ls.project(Point(p)) for p in list(BAYS[j].exterior.coords)[:4]]; free = w_ if q is None else e + q - max(c) - 0.1
                        if min(c) > e + 1.5 or free < 1.2 or max(t) - min(t) < 3: continue
                        nw = rnd(min(w_, free)); b = substring(ls, min(t), max(t)).offset_curve(sgn * (max(c) + 0.1 + nw / 2)); behind += [(nw, g) for g in lines_of(b.difference(unary_union([bl[k] for k in bt.query(b.buffer(nw / 2))] + [surf[k] for k in st.query(b.buffer(nw / 2))])))]
                    cut = unary_union([cut] + [BAYS[j].buffer(w_ / 2, join_style=2) for j in hit])
                for n, piece in enumerate(lines_of(o.difference(cut))):
                    if piece.length < 3.0: continue
                    d = {"id": f"g{r['id']}{side[0]}_{n}", "kind": "sidewalk", "w": w_, "pts": [[rnd(x), rnd(y)] for x, y in piece.coords], "src": "generated"}
                    if r.get("ring"): d["ring"] = True
                    T["sidewalks"].append(d); made += 1
                for n, (nw, piece) in enumerate(behind):
                    if piece.length < 3.0: continue
                    T["sidewalks"].append({"id": f"g{r['id']}{side[0]}b{n}", "kind": "sidewalk", "w": nw, "pts": [[rnd(x), rnd(y)] for x, y in piece.coords], "src": "generated"}); made += 1; stat["sidewalks put behind a row"] += 1
        stat["sidewalk pieces"] += made
    L.save_tiles(idx, tiles)
    rep = f"# Road widths (road_widths.py)\nRoad pieces {stat['roads']}; with parking {stat['with parking']}; sidewalk width narrowed to avoid buildings on {stat['narrowed']}; sidewalks cut for a parking row seen from above {stat['sidewalks cut for a seen parking row']} (put behind the row where the parcels leave room: {stat['sidewalks put behind a row']}); generated sidewalk pieces rebuilt {stat['sidewalk pieces']}.\nPieces with measured asphalt {stat['measured asphalt']}; parking seen by eye {stat['parking seen']}, measured {stat['parking measured']}, by rule {stat['parking rule']}; sidewalk widths from the aerial {stat['sidewalk widths aerial']}, by rule {stat['sidewalk widths rule']} (cut to the parcel line on {stat['sidewalks cut to the parcel line']} sides).\n"
    if based: rep += f"Buildings and asphalt kept apart (clear_roads.py): {cl}.\n"
    open(L.D + "/reports/road_widths.md", "w").write(rep); print(rep)

if __name__ == "__main__": main()
