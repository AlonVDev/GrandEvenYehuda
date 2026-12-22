#!/usr/bin/env python3
"""Pipeline check of the map correction (docs/plans/alignment.md, "Checks before the push"). Exit 1 on a hard fault, `--count` only prints.
Hard: ids as in data/base, less the `gone` ones, plus the added buildings; protected ids exist; car roads in as many separate pieces as in the base; no light, stop, bollard, pole or tree trunk on asphalt or in a building,
no trunk in a pool; no plot wall more than 0.3 m into asphalt; no new kink; no house or tree at the start point (it lies on the main street, as before); no building over 0.5 m2 on asphalt or on a sidewalk unless config/alignment_overrides.json lists it under "touch_ok" (looked at by eye, with the reason; the same list excuses its plot wall).
Counted: buildings that leave their parcel by over 5% (needs raw/govmap; limit 92 among the buildings with a proposed move)."""
import collections, json, math, os, sys
import numpy as np
from shapely import STRtree
from shapely.geometry import LineString, Point, Polygon
D0 = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [D0, D0 + "/../measurements"]
import tilelib as L, basemap as BM, seen as SN
CAR = {"motorway", "motorway_link", "trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link", "tertiary", "tertiary_link", "unclassified", "residential", "living_street", "service"}
START = Point(850, 195)
def comps(roads):
    par = {}
    def f(a):
        while par.setdefault(a, a) != a: par[a] = par[par[a]]; a = par[a]
        return a
    for r in roads:
        c = [tuple(p) for p in r["pts"]]
        for a, b in zip(c, c[1:]): par[f(a)] = f(b)
    return len({f(a) for a in list(par)})
def kinks(roads):
    """sharp corners per way, with the pieces of a road joined again"""
    out = collections.Counter()
    for r in BM.chains({i: [r] for i, r in enumerate(roads)}):
        p = np.array(r["pts"], float); v = np.diff(p, axis=0); ln = np.hypot(*v.T)
        for i in range(len(v) - 1):
            if min(ln[i], ln[i + 1]) > 1.5: out[r["id"]] += abs((math.degrees(math.atan2(*v[i][::-1]) - math.atan2(*v[i + 1][::-1])) + 180) % 360 - 180) > 60
    return out
def run():
    idx = L.load_index(); T = L.load_tiles(idx); hard, info = {}, {}; get = lambda k: [o for t in T.values() for o in t.get(k, [])]
    ov = json.load(open(L.D + "/config/alignment_overrides.json")) if os.path.exists(L.D + "/config/alignment_overrides.json") else {}; ok = ov.get("touch_ok", {})
    B, R0 = get("buildings"), BM.game(); J = json.load(open(L.D + "/specs/added/outlines.json")); add, gone = ({a["id"] for a in J[k]} for k in ("add", "gone")); roads = get("roads")
    ids = collections.Counter(b["id"] for b in B); want = {b["id"] for b in R0["buildings"]} - gone | add
    hard["building ids missing, extra or double"] = [i for i in set(ids) ^ want] + [i for i, n in ids.items() if n > 1]
    way = lambda rs: {r["id"].split("_p")[0] for r in rs}; hard["road ways missing or extra"] = sorted(way(roads) ^ (way(R0["roads"]) - {w for w, f in SN.FIX.get("roads", {}).items() if f.get("gone")} | {a["id"] for a in SN.FIX.get("add_roads", [])}))
    have = set(ids) | {p["id"] for p in get("pois")}; hard["protected ids not in the tiles"] = [i for i in json.load(open(L.CH + "/protected_ids.json"))["ids"] if i not in have]
    car, car0 = ([r for r in q if r["kind"] in CAR] for q in (roads, R0["roads"])); n1, n0 = comps(car), comps(car0); hard["separate road pieces more than before"] = list(range(max(0, n1 - n0))); info["separate road pieces"] = f"{n1} (before {n0})"
    k1, k0 = kinks(car), kinks(car0); w1, w0 = collections.Counter(), collections.Counter(); [w1.update({i.split("_p")[0]: n}) for i, n in k1.items()]; [w0.update({i.split("_p")[0]: n}) for i, n in k0.items()]
    hard["ways with a new kink over 60 degrees"] = [i for i in w1 if w1[i] > w0[i]]
    A = [L.asphalt(r) for r in car if not r.get("bridge") and not r.get("tunnel")]; G = [Polygon(b["ring"]).buffer(0) for b in B]; W = [LineString(s["pts"]).buffer(s["w"] / 2, cap_style="flat") for s in get("sidewalks")]; pools = [Polygon(a["ring"]).buffer(0) for a in get("areas") if a["kind"] == "pool"]
    tA, tG, tW, tP = map(STRtree, (A, G, W, pools)); deep = lambda p, geoms, tree, m=0.1: any(geoms[j].contains(p) and geoms[j].boundary.distance(p) > m for j in tree.query(p, predicate="within"))
    for k in ("lights", "bus_stops", "bollards", "poles"):
        hard[f"{k} on asphalt or in a building"] = [(o.get("id"), o["x"], o["y"]) for o in get(k) if o.get("style") != "median" and not str(o.get("kind", "")).startswith("median") and (deep(Point(o["x"], o["y"]), A, tA) or deep(Point(o["x"], o["y"]), G, tG))]
    tr = [Point(t[0], t[1]) for t in get("trees_v2")]; hard["tree trunks on asphalt"] = [(p.x, p.y) for p in tr if deep(p, A, tA)]; hard["tree trunks in a building or pool"] = [(p.x, p.y) for p in tr if deep(p, G, tG) or deep(p, pools, tP)]
    bad = []
    for p in get("plots"):
        g = LineString(p["ring"] + p["ring"][:1])
        if any(g.intersection(A[j].buffer(-0.3)).length > 0.5 for j in tA.query(g)) and p["id"] not in ok: bad.append(p["id"])
    hard["plot walls in asphalt"] = bad; t = {}
    for b, g in zip(B, G):
        for nm, Z, Q in (("road", A, tA), ("sidewalk", W, tW)):
            a = sum(g.intersection(Z[j]).area for j in Q.query(g))
            if a > 0.5: t.setdefault(nm, []).append((b["id"], round(a, 1)))
    for nm in ("road", "sidewalk"): v = t.get(nm, []); info[f"buildings touching a {nm}"] = f"{len(v)}, of which looked at and accepted {sum(i in ok for i, _ in v)}"; hard[f"buildings touching a {nm}, not looked at"] = [x for x in v if x[0] not in ok]
    info["start point to the road edge (minus = on the road) / nearest building"] = f"{min(a.distance(START) or -a.boundary.distance(START) for a in A):.1f} m / {min(g.distance(START) for g in G):.1f} m"; hard["start point blocked"] = [1] if min(g.distance(START) for g in G) < 1 or min(p.distance(START) for p in tr) < 1 else []
    try:
        from align_lib import parcels
        P = [p for p, _ in parcels() if p.area > 5]; tq = STRtree(P); mv = {b["id"] for b in json.load(open(L.D + "/measurements/alignment-moves.json"))["buildings"] if b["move"] is not None} - {r["id"] for r in json.load(open(L.D + "/specs/added/outlines.json"))["replace"]}
        out = lambda g: 1 - max((g.intersection(P[j]).area for j in tq.query(g)), default=0) / g.area > 0.05
        lv = [b["id"] for b, g in zip(B, G) if out(g)]; g0 = {b["id"]: Polygon(b["ring"]).buffer(0) for b in R0["buildings"]}; m = [i for i in lv if i in mv]
        info["buildings leaving their parcel by over 5%"] = f"{len(lv)} (before {sum(out(g) for g in g0.values())}); among those with a proposed move {len(m)} (before {sum(out(g0[i]) for i in mv if i in g0)})"; hard["over 92 moved buildings leave their parcel"] = m if len(m) > 92 else []
    except (ImportError, FileNotFoundError) as e: info["parcels"] = f"not checked ({e})"
    info["tiles"] = f"{sum(e['bytes'] for e in idx['tiles']) / 1e6:.2f} MB, gzip {sum(e['gzip_bytes'] for e in idx['tiles']) / 1e6:.2f} MB, largest gzip {max(e['gzip_bytes'] for e in idx['tiles']) / 1e3:.0f} kB"
    return hard, info
if __name__ == "__main__":
    hard, info = run()
    for k, v in info.items(): print(f"{k}: {v}")
    for k, v in hard.items(): print(f"{'FAIL' if v else 'ok  '} {k}: {len(v)}{' ' + str(v[:8]) if v else ''}")
    if "--count" not in sys.argv and any(hard.values()): sys.exit("check_alignment FAILED")
