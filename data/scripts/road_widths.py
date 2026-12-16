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
Report: reports/road_widths.md"""
import collections, hashlib, json, math, os, re, sys
from shapely.geometry import LineString, Point
from shapely.ops import unary_union
from shapely.strtree import STRtree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tilelib as L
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

def main():
    idx = L.load_index(); tiles = L.load_tiles(idx); bl = []
    for T in tiles.values(): bl += [__import__("shapely.geometry", fromlist=["Polygon"]).Polygon(b["ring"]).buffer(0.2) for b in T["buildings"]]
    bt = STRtree(bl); stat = collections.Counter()
    gens = set()
    for T in tiles.values():
        for s in T["sidewalks"]:
            m = re.match(r"g((?:w|r)\d+)(?:_p\d+)*([lr])", s["id"])
            if s.get("src") == "generated" and m: gens.add((m.group(1), "left" if m.group(2) == "l" else "right"))
    def hits(ls, a, b, sgn):
        o1, o2 = band(ls, a, b, sgn)
        if o1 is None or o1.is_empty or o2 is None or o2.is_empty: return False
        poly = unary_union([o1, o2]).convex_hull if False else None
        from shapely.geometry import Polygon
        c1 = [p for g in lines_of(o1) for p in g.coords]; c2 = [p for g in lines_of(o2) for p in g.coords][::-1]
        if len(c1) < 2 or len(c2) < 2: return False
        pg = Polygon(c1 + c2).buffer(0)
        return any(bl[j].intersects(pg) and bl[j].intersection(pg).area > 0.5 for j in bt.query(pg))
    # 1. parking and sidewalk widths
    for T in tiles.values():
        for r in T["roads"]:
            r.pop("narrowed", None)
            if r["kind"] not in CAR or r.get("tunnel") or r.get("bridge"): r.pop("parking", None); r.pop("sidewalk_w", None); continue
            way = r["id"].split("_p")[0]; ls = LineString(r["pts"]); mid = ls.interpolate(0.5, normalized=True); ss = r.get("sidewalk_sides") or {"left": False, "right": False}
            dist = math.hypot(mid.x - START[0], mid.y - START[1]); centre = dist < 250
            sw = {s: (SW_CLASS.get(r["kind"].replace("_link", ""), 0.0) + (0.5 if centre else 0.0)) if ss[s] else 0.0 for s in ("left", "right")}
            pk = {"left": {"type": "none", "width_m": 0.0}, "right": {"type": "none", "width_m": 0.0}}; psrc = swsrc = "rule"
            if not r.get("roundabout") and r["w"] >= 5.5 and (r["kind"] == "residential" or (r["kind"] == "tertiary" and centre)):
                opts = [s for s in ("left", "right") if ss[s]] or ["right"]; side = opts[0] if len(opts) == 1 else ("left" if u(way) < 0.5 else "right"); pk[side] = {"type": "parallel", "width_m": 2.3}
            for mway, (mx, my), rad, m in MEASURED:
                if way == mway and ls.distance(Point(mx, my)) < rad:
                    for side, (t_, w_) in (m.get("parking") or {}).items(): pk[side] = {"type": t_, "width_m": w_}; psrc = "measured"
                    for side, w_ in (m.get("sw") or {}).items(): sw[side] = w_; swsrc = "measured"
            # narrow where a building is in the way (never for measured values; parking goes last)
            if psrc == "rule" and swsrc == "rule":
                for side, sgn in (("left", 1), ("right", -1)):
                    if sw[side] <= 0 and pk[side]["type"] == "none": continue
                    def total(): return r["w"] / 2 + pk[side]["width_m"], r["w"] / 2 + pk[side]["width_m"] + GAP + sw[side]
                    a, b = total()
                    if not hits(ls, a, b, sgn): continue
                    for w_ in (1.6, 1.2):
                        if sw[side] > w_: sw[side] = w_; a, b = total()
                        if not hits(ls, a, b, sgn): r["narrowed"] = True; break
                    else:
                        if pk[side]["type"] != "none": pk[side] = {"type": "none", "width_m": 0.0}; sw[side] = max(sw[side], 1.2) if sw[side] else 0.0; r["narrowed"] = True; a, b = total()
                        if hits(ls, a, b, sgn) and sw[side] > 1.0: sw[side] = 1.0; r["narrowed"] = True
                        elif "narrowed" not in r: r["narrowed"] = True
            r["parking"] = {**pk, "src": psrc}; r["sidewalk_w"] = {"left": rnd(sw["left"]), "right": rnd(sw["right"])}; r["sidewalk_w_src"] = swsrc
            stat["roads"] += 1; stat["narrowed"] += bool(r.get("narrowed")); stat["with parking"] += any(pk[s]["type"] != "none" for s in pk)
    # 2. rebuild the generated sidewalks
    cars = [(r, asphalt) for r, asphalt in []]
    surf = []; surf_way = []
    for T in tiles.values():
        for r in T["roads"]:
            if r["kind"] in CAR and not r.get("tunnel") and not r.get("bridge"): surf.append(L.asphalt(r)); surf_way.append(r["id"].split("_p")[0])
    st = STRtree(surf)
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
                for n, piece in enumerate(lines_of(o.difference(cut))):
                    if piece.length < 3.0: continue
                    d = {"id": f"g{r['id']}{side[0]}_{n}", "kind": "sidewalk", "w": w_, "pts": [[rnd(x), rnd(y)] for x, y in piece.coords], "src": "generated"}
                    if r.get("ring"): d["ring"] = True
                    T["sidewalks"].append(d); made += 1
        stat["sidewalk pieces"] += made
    L.save_tiles(idx, tiles)
    rep = f"# Road widths (road_widths.py)\nRoad pieces {stat['roads']}; with parking {stat['with parking']}; sidewalk width narrowed to avoid buildings on {stat['narrowed']}; generated sidewalk pieces rebuilt {stat['sidewalk pieces']}.\n"
    open(L.D + "/reports/road_widths.md", "w").write(rep); print(rep)

if __name__ == "__main__": main()
