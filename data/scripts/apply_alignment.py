#!/usr/bin/env python3
"""Map correction (docs/plans/alignment.md): tiles = data/base/ (frozen original geometry) + the current measurements/alignment-moves.json. First step of the build from the base; safe to run
again at any time and with newer moves: nothing is read from the present tiles except the building records (height, roof, colour ...), which are kept by id.
- Roads: one move per road point, so junctions stay joined. A second small solve then (a) puts a road that is measured and has parking on one side with its LANES where they are (the measured
  middle is the middle of all the asphalt), (b) sets every roundabout as one rigid circle, on the island seen on the aerial when there is one. Way pieces are cut again at the tile borders.
- Buildings: own move ("sure", "likely"), else the neighbours' move; houses that touch move together. config/alignment_overrides.json (verdicts by eye) wins.
- Where nothing was measured the move fades out: full up to 150 m from a measurement, none from 350 m on (tested against the parcels: the town-wide mean is no better than no move there).
- Pools, pitches, playgrounds, parking lots move like the buildings round them; big land-use areas stay. POIs move with their building, bus platforms and signals with their road.
`pos` on roads and buildings: "aerial" = measured, "area" = follows its surroundings (a guess), "osm" = not moved yet. Roads get the measured asphalt (`w`, `parking`, see road_widths.py).
Then run insert_outlines.py and the rest of build_all.sh. Report: reports/alignment.md"""
import collections, json, math, os, re, sys
import numpy as np
from scipy import sparse
from scipy.sparse.csgraph import connected_components
from scipy.sparse.linalg import spsolve
from scipy.spatial import cKDTree
from shapely.geometry import LineString, Point, Polygon, box
from shapely.geometry.polygon import orient
from shapely.ops import unary_union
from shapely.affinity import translate
from shapely.strtree import STRtree
sys.path[:0] = [os.path.dirname(os.path.abspath(__file__)), os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "measurements")]
import tilelib as L, basemap as BM, road_widths as RW, seen as SN
from align_report import network
FULL, NONE = 150.0, 350.0; fade = lambda d: np.clip((NONE - np.asarray(d, float)) / (NONE - FULL), 0, 1)
SMALL = {"pool", "pitch", "sports", "playground", "parking"}; RAW = ("id", "kind", "w", "bridge", "layer", "tunnel", "name", "name_en", "oneway", "ring", "src")
rnd = BM.rnd

def correct(X, links, sta, fixed):
    """smooth extra move per node: sta = [(x, y, nx, ny, wanted metres along n)], fixed = {node: (dx, dy)}"""
    A = np.array(links); a, b = X[A[:, 0]], X[A[:, 1]]; ln = np.maximum(np.hypot(*(b - a).T), 1.0); n, e = len(X), len(A)
    S = sparse.csr_matrix((np.concatenate([np.ones(2 * e), -np.ones(2 * e)]), (np.tile(np.arange(2 * e), 2), np.concatenate([2 * A[:, 0], 2 * A[:, 0] + 1, 2 * A[:, 1], 2 * A[:, 1] + 1]))), (2 * e, 2 * n))
    M = S.T @ sparse.diags(np.tile(1 / (0.35 ** 2 * np.maximum(ln, 3) / 15), 2)) @ S + sparse.identity(2 * n) * 0.05; rhs = np.zeros(2 * n)
    if sta:
        T = STRtree([LineString([p, q]) for p, q in zip(a, b)]); Q = np.array(sta); j = T.nearest([Point(p) for p in Q[:, :2]])
        t = np.clip(((Q[:, :2] - a[j]) * (b[j] - a[j])).sum(1) / ln[j] ** 2, 0, 1); m = len(Q)
        H = sparse.csr_matrix((np.stack([(1 - t) * Q[:, 2], (1 - t) * Q[:, 3], t * Q[:, 2], t * Q[:, 3]], 1).ravel(), (np.repeat(np.arange(m), 4), np.stack([2 * A[j, 0], 2 * A[j, 0] + 1, 2 * A[j, 1], 2 * A[j, 1] + 1], 1).ravel())), (m, 2 * n))
        M = M + H.T @ H * 3.0; rhs = rhs + H.T @ Q[:, 4] * 3.0
    w = np.zeros(2 * n)
    for i, (dx, dy) in fixed.items(): w[2 * i] = w[2 * i + 1] = 1e4; rhs[2 * i] += 1e4 * dx; rhs[2 * i + 1] += 1e4 * dy
    return spsolve((M + sparse.diags(w)).tocsc(), rhs).reshape(-1, 2)

def main():
    idx = L.load_index(); tiles = L.load_tiles(idx); MV = json.load(open(L.D + "/measurements/alignment-moves.json")); AL = json.load(open(L.D + "/measurements/road-alignment.json"))["roads"]
    OV = json.load(open(L.D + "/config/alignment_overrides.json"))["buildings"] if os.path.exists(L.D + "/config/alignment_overrides.json") else {}
    MARKS = SN.marks(); LINES = {w: LineString(np.array(f["line"]) + BM.PAR) for w, f in SN.FIX.get("roads", {}).items() if f.get("line")}; stat = collections.Counter(); PINS = SN.FIX.get("points", [])
    # ---- road points
    base = BM.layer("roads"); G = BM.game(); X, node, links, ids = network(G); N = np.array([[n[1], n[2], n[3], n[4], n[5]] for n in MV["road_nodes"]]); far, near = cKDTree(N[:, :2]).query(X)
    osm = {n[0]: i for i, n in enumerate(MV["road_nodes"]) if n[0] is not None}; near = np.array([osm.get(i, k) for i, k in zip(ids, near)])
    if np.hypot(*(N[near, :2] - X).T).max() > 0.3: sys.exit("alignment-moves.json was not measured from data/base: run measurements/align_all.sh")
    dist = N[near, 4]; F = fade(dist); mv = N[near, 2:4] * F[:, None]
    xy_node = cKDTree(X)
    # ---- parking seen by eye, widths, lanes
    chains = BM.chains(base); MEAS = RW.measured()
    def nodes_of(c): return xy_node.query(np.array(c["pts"]))[1]
    for c in chains: c["n"] = nodes_of(c); c["mv"] = LineString(np.array(c["pts"]) + mv[c["n"]])
    seen = RW.seen_parking([(c["id"], c["r"], c["mv"]) for c in chains], MARKS)
    prof = collections.defaultdict(list)
    for r in AL:
        P = r["profile"]
        for q, z in enumerate(P):
            if z[6] is None: continue
            a, b = P[max(0, q - 1)], P[min(len(P) - 1, q + 1)]; tx, ty = b[0] - a[0], b[1] - a[1]; l_ = math.hypot(tx, ty)
            if l_ > 0.5: prof[r["id"]].append((z[0], z[1], ty / l_, -tx / l_))
    sta = []
    for r in (r for v in base.values() for r in v):
        if r["id"] not in prof or r["kind"] not in RW.CAR: continue
        ls = LineString(r["pts"]); w, pk, *_ = RW.plan(r, ls, MEAS, seen); o = (RW.pw(pk, "left") - RW.pw(pk, "right")) / 2      # to the right when the parking is on the left
        for x, y, nx, ny in prof[r["id"]]:
            if ls.distance(Point(x, y)) < 0.3: sta.append((x, y, nx, ny, o if r["id"] in MEAS else 0.0))
        stat["road pieces with lanes set beside a parking strip"] += abs(o) > 0.1 and r["id"] in MEAS
    # ---- roundabouts: rigid, on the island seen from above
    from road_attrs import find_roundabouts
    RB = find_roundabouts(BM.B + "/roads_graph.json"); fixed = {}; island = {}
    for way, (cx, cy, rad) in RB.items():
        ns = sorted({int(i) for c in chains if c["id"].split("_p")[0] == way for i in c["n"]})
        if not ns or rad > 25: continue
        m0 = mv[ns].mean(0); t = m0; c1 = np.array([cx, cy]) + m0; best = min(((math.hypot(m["x"] + BM.PAR[0] - c1[0], m["y"] + BM.PAR[1] - c1[1]), m) for m in MARKS if m["type"] == "roundabout"), key=lambda q: q[0], default=(99, None))
        if best[0] < 8: t = np.array([best[1]["x"] + BM.PAR[0] - cx, best[1]["y"] + BM.PAR[1] - cy]); island[way] = best[1]["length_m"]; stat["roundabouts placed on the seen island"] += 1
        for i in ns: fixed[i] = tuple(t - mv[i])
        stat["roundabouts"] += 1
    if PINS:      # single road points read by eye (seen_fixes.json "points"): the middle of the driving lanes there
        pd, pj = xy_node.query([q["base"] for q in PINS])
        if pd.max() > 0.3: sys.exit("seen_fixes.json: a pinned road point is not in data/base")
        for q, i in zip(PINS, pj):
            if int(i) in fixed: continue      # a roundabout stays one rigid circle
            fixed[int(i)] = tuple(np.array(q["at"]) + BM.PAR - X[i] - mv[i]); dist[i] = 0; stat["road points put where they were read by eye"] += 1
    for c in chains:      # roads whose middle was read by eye (config/seen_fixes.json): their points go onto that line, junctions included
        g_ = LINES.get(c["id"].split("_p")[0])
        if g_:      # the line is the middle of the asphalt; with parking on one side the lanes (our road points) lie beside it
            if g_.project(Point(c["mv"].coords[0])) > g_.project(Point(c["mv"].coords[-1])): g_ = g_.reverse()
            _, pk, *_ = RW.plan(c["r"], LineString(c["pts"]), MEAS, seen); o = (RW.pw(pk, "right") - RW.pw(pk, "left")) / 2
            if abs(o) > 0.05: g_ = g_.offset_curve(o)      # to the left when the parking is on the right
        for i in c["n"] if g_ else ():
            p = Point(X[i]); s = g_.project(p)
            if (0 < s < g_.length or p.distance(g_) < 12) and int(i) not in fixed: q = g_.interpolate(s); fixed[int(i)] = (q.x - X[i][0] - mv[i][0], q.y - X[i][1] - mv[i][1]); dist[i] = 0; stat["road points put on a line read by eye"] += 1
    mv = mv + correct(X, links, sta, fixed)
    Q = np.asarray(X, float) + mv; g_ = np.round(Q / BM.TS) * BM.TS; mv = mv + np.where(np.abs(Q - g_) < 0.7, g_ - Q, 0.0)      # a point next to a tile border goes onto it: a sliver of road beyond the border would be dropped and open the joint
    if os.environ.get("ROAD_POINTS"): np.savez(os.environ["ROAD_POINTS"], base=X, now=np.asarray(X, float) + mv); return      # for reading by eye: original and present place of every road point, nothing written
    # ---- write the roads
    for T in tiles.values(): T["roads"] = []; T["sidewalks"] = []
    cutline = {}; st_of = {r["id"]: r["status"] for r in AL}
    for c in chains:
        pts = (np.array(c["pts"]) + mv[c["n"]]).tolist(); d = dist[c["n"]].min(); pos = "aerial" if st_of.get(c["id"], "").startswith("measured") or c["id"].split("_p")[0] in LINES else "area" if F[c["n"]].max() > 0.02 else "osm"; stat["road ways " + pos] += 1
        way = c["id"].split("_p")[0]; fx = SN.FIX.get("roads", {}).get(way, {})
        if fx.get("gone"): stat["road ways taken out (seen: no longer there)"] += 1; continue
        if fx.get("keep_to"):      # the rest of the road is built over
            g_ = LineString(pts); s = g_.project(Point(np.array(fx["keep_to"]) + BM.PAR)); n_ = sum(g_.project(Point(p)) < s - 0.3 for p in pts); q = g_.interpolate(s); pts = pts[:n_] + [[q.x, q.y]]; c["nodes"] = c["nodes"][:n_] + [None]; cutline[way] = (g_, s)
        z = c["z"] and [float(v) for v in c["z"]]; pcs = BM.split(pts, [c["nodes"]] + ([z] if z else []))
        long_ = [p for p in pcs if LineString(p[1]).length >= 0.5 and p[0] in tiles]
        for k, p, ex in (long_ or [q for q in pcs if q[0] in tiles][:1]):
            p, *ex = BM.clean(p, *ex)
            if len(p) < 2: continue
            src = c["of"].get(k) or min(c["of"].values(), key=lambda r: LineString(r["pts"]).distance(Point(p[len(p) // 2]))); r = {q: c["r"][q] for q in RAW if q in c["r"]}; r["pts"] = p
            if c["r"].get("nodes"): r["nodes"] = ex[0]
            if z: r["deck"] = {**c["r"]["deck"], "z_cm": [round(v) for v in ex[1]]}
            if c["r"].get("surface_src") == "osm": r["surface"], r["surface_src"] = c["r"]["surface"], "osm"
            if "sidewalk_sides" in src: r["sidewalk_sides"] = src["sidewalk_sides"]
            r["pos"] = pos; RW.measure(r, LineString(src["pts"]), MEAS, seen)
            if r["id"].split("_p")[0] in island and r["id"].split("_p")[0] in RB:
                w = 2 * (RB[r["id"].split("_p")[0]][2] - 0.3 - island[r["id"].split("_p")[0]] / 2)
                if 3.5 <= w <= 9: r["w_class"] = r.get("w_class", r["w"]); r["w"] = rnd(w); r["w_src"] = "observed"
            tiles[k]["roads"].append(r)
    for a in SN.FIX.get("add_roads", []):      # carriageways seen from above that the map lacks (ids of our own, w91...)
        ln = (np.array(a["line"], float) + BM.PAR).tolist(); at_ = {i: k for k, i in enumerate(ids) if i is not None}
        for q, n in ((0, a["a"]), (-1, a["b"])): ln[q] = (np.asarray(X[at_[n]], float) + mv[at_[n]]).tolist()
        for k, p, _ in BM.split(ln):
            p, = BM.clean(p)
            if k in tiles and len(p) > 1: tiles[k]["roads"].append({**{q: a[q] for q in RAW if q in a}, "pts": p, "sidewalk_sides": a["sidewalk_sides"], "w_src": "observed", "w_class": a["w"], "pos": "aerial"}); stat["road pieces added (seen from above)"] += 1
    move_at = lambda xy: mv[xy_node.query(np.atleast_2d(np.asarray(xy, float)))[1]]
    for v in BM.layer("sidewalks").values():
        for s in v:
            if s.get("src") == "generated": continue
            for k, p, _ in BM.split((np.array(s["pts"]) + move_at(s["pts"])).tolist()):
                p, = BM.clean(p)
                if k in tiles and len(p) > 1: tiles[k]["sidewalks"].append({**s, "pts": p})
    # ---- road graph
    g = json.load(open(BM.B + "/roads_graph.json")); at = {i: k for k, i in enumerate(ids) if i is not None}; wmeas = {}
    for T in tiles.values():
        for r in T["roads"]:
            if "w_class" in r: wmeas[r["id"].split("_p")[0]] = r["w"]
    def m_of(nid, x, y): return mv[at[nid]] if nid in at else move_at((x, y))[0]
    for n in g["nodes"]: d = m_of(n[0], n[1], n[2]); n[1], n[2] = rnd(n[1] + d[0]), rnd(n[2] + d[1])
    npos = {n[0]: n[1:3] for n in g["nodes"]}; ends_ = {}
    for e in g["edges"]:
        p = np.array(e["pts"]) + move_at(e["pts"]); p[0], p[-1] = npos[e["a"]], npos[e["b"]]; e["pts"], = BM.clean(p.tolist()); e["len"] = rnd(LineString(e["pts"]).length) if len(e["pts"]) > 1 else e["len"]
        if len(e["pts"]) < 2: e["pts"] = [npos[e["a"]], npos[e["b"]]]
        if e["way"] in wmeas: e["w"] = wmeas[e["way"]]
    keep = []
    for e in g["edges"]:
        if SN.FIX.get("roads", {}).get(e["way"], {}).get("gone"): continue
        if e["way"] in cutline:
            ln_, s = cutline[e["way"]]; sa, sb = ln_.project(Point(e["pts"][0])), ln_.project(Point(e["pts"][-1]))
            if min(sa, sb) >= s - 0.5: continue
            if max(sa, sb) > s: q = ln_.interpolate(s); q = [rnd(q.x), rnd(q.y)]; b_ = sb > sa; p = [p for p in e["pts"] if ln_.project(Point(p)) < s - 0.3]; e["pts"] = p + [q] if b_ else [q] + p; e["len"] = rnd(LineString(e["pts"]).length); ends_[e["b" if b_ else "a"]] = q
        keep.append(e)
    for a in SN.FIX.get("add_roads", []):      # its ends hang on two nodes of the road graph
        p = [[rnd(x + BM.PAR[0]), rnd(y + BM.PAR[1])] for x, y in a["line"]]; p[0], p[-1] = npos[a["a"]], npos[a["b"]]; keep.append({"id": a["id"] + "_0", "way": a["id"], "a": a["a"], "b": a["b"], "len": rnd(LineString(p).length), "kind": a["kind"], "w": a["w"], "drive": True, **({"name": a["name"]} if a.get("name") else {}), "pts": p, **({"oneway": 1} if a.get("oneway") else {})})
    if len(keep) != len(g["edges"]) or SN.FIX.get("add_roads"): used = {e[k] for e in keep for k in ("a", "b")}; g["edges"] = keep; g["nodes"] = [[n[0], *ends_.get(n[0], n[1:3]), *n[3:]] for n in g["nodes"] if n[0] in used]
    L.save_graph(idx, g)
    # ---- buildings
    Bb = [b for v in BM.layer("buildings").values() for b in v]; P = [Polygon(b["ring"]).buffer(0) for b in Bb]; C = np.array([p.centroid.coords[0] for p in P]); ids_b = [b["id"] for b in Bb]
    unknown = sorted(set(OV) - set(ids_b))
    if unknown: sys.exit(f"alignment_overrides.json: ids that are not in data/base: {unknown}")
    PM = {b["id"]: b for b in MV["buildings"]}; ctr = {i: c for i, c in zip(ids_b, C)}
    sure = [i for i in ids_b if PM[i]["from"] == "sure"]; kt = cKDTree([ctr[i] for i in sure]); sm = np.array([PM[i]["move"] for i in sure])
    def local(xy):
        d, j = kt.query(np.atleast_2d(xy), 8); return np.median(sm[j], 1) * fade(d[:, 3])[:, None]
    loc = local(C); own = np.zeros((len(Bb), 2)); src = []
    for i, b in enumerate(Bb):
        m = PM[b["id"]]; o = OV.get(b["id"], {})
        if o.get("move"): own[i] = o["move"]; src.append("aerial")
        elif m["move"] is None: own[i] = loc[i]; src.append("area" if np.abs(loc[i]).max() > 0.05 else "osm")
        else: own[i] = m["move"]; src.append("aerial" if m["from"] in ("sure", "likely") else "area")
    bt = STRtree(P); pr = [(i, int(j)) for i, p in enumerate(P) for j in bt.query(p.buffer(0.3)) if j > i and p.distance(P[j]) < 0.3]
    _, lab = connected_components(sparse.csr_matrix((np.ones(len(pr)), tuple(np.array(pr).T)), (len(P), len(P))), directed=False); grp = collections.defaultdict(list)
    for i, l_ in enumerate(lab): grp[l_].append(i)
    for q in grp.values():
        if len(q) == 1: continue
        good = [i for i in q if OV.get(ids_b[i], {}).get("move")] or [i for i in q if PM[ids_b[i]]["from"] == "sure"] or [i for i in q if src[i] == "aerial"]; w = np.array([P[i].area ** 0.5 for i in (good or q)])
        m = (own[good or q] * w[:, None]).sum(0) / w.sum(); stat["buildings moved in touching groups"] += len(q)
        for i in q: own[i] = m; src[i] = "aerial" if good else src[i]
    rec = {b["id"]: b for T in tiles.values() for b in T["buildings"]}; bmove = {i: m for i, m in zip(ids_b, own)}
    keep = [b for b in rec.values() if b["id"] not in ctr]      # our own added buildings: aerial-true, insert_outlines.py looks after them
    for T in tiles.values(): T["buildings"] = []
    for i, b in enumerate(Bb):
        if b["id"] not in rec: rec[b["id"]] = {"tier": "rest", "type": "yes", "h": 6.7, "height_src": "guess", "roof": "flat", "roof_src": "guess", "conf": "guess", "outside_town": False, **b}      # taken out as "gone" before (insert_outlines.py): its look comes from the rules again
        r = rec[b["id"]]; f = lambda q: [[rnd(x + own[i][0]), rnd(y + own[i][1])] for x, y in q]; r["ring"] = f(b["ring"]); r["pos"] = src[i]; stat["buildings " + src[i]] += 1
        if b.get("holes"): r["holes"] = [f(h) for h in b["holes"]]
        L.put_building(tiles, r)
    for b in keep: L.put_building(tiles, b)
    # ---- small areas, POIs, signals
    areas = BM.layer("areas"); small = collections.defaultdict(list)
    for T in tiles.values(): T["areas"] = [a for a in T["areas"] if a.get("src") in ("worldcover", "rule_orchard", "derived")]
    for k, v in areas.items():
        for a in v:
            if a["kind"] in SMALL and a.get("src") != "overture": small[a["id"]].append(a)
            else: tiles[k]["areas"].append(dict(a))
    for q in small.values():
        g_ = unary_union([Polygon(a["ring"], a.get("holes") or []).buffer(0.06, join_style=2) for a in q]).buffer(-0.06, join_style=2) if len(q) > 1 else Polygon(q[0]["ring"], q[0].get("holes") or []).buffer(0)
        g_ = translate(g_, *local(g_.centroid.coords[0])[0]); stat["small areas moved"] += 1; x0, y0, x1, y1 = g_.bounds
        for ix in range(int(x0 // 256), int(x1 // 256) + 1):
            for iy in range(int(y0 // 256), int(y1 // 256) + 1):
                if (ix, iy) not in tiles: continue
                c = g_.intersection(box(ix * 256, iy * 256, ix * 256 + 256, iy * 256 + 256))
                for pg in ([c] if c.geom_type == "Polygon" else [z for z in getattr(c, "geoms", []) if z.geom_type == "Polygon"]):
                    if pg.area < 2: continue
                    pg = orient(pg, 1.0); a = {z: v for z, v in q[0].items() if z not in ("ring", "holes", "deck_z")}; a["ring"] = [[rnd(x), rnd(y)] for x, y in list(pg.exterior.coords)[:-1]]
                    if pg.interiors: a["holes"] = [[[rnd(x), rnd(y)] for x, y in list(h.coords)[:-1]] for h in pg.interiors]
                    a["ring"] = [q for n, q in enumerate(a["ring"]) if q != a["ring"][n - 1]]; tiles[(ix, iy)]["areas"].append(a)
    for T in tiles.values(): T["pois"] = []; T["traffic"] = []
    for v in BM.layer("points").values():
        for key in ("pois", "traffic"):
            for p in v.get(key, []):
                q = Point(p["x"], p["y"]); d = (0, 0)
                if key == "traffic": d = m_of(p.get("node"), p["x"], p["y"])
                elif p["kind"] in ("public_transport:platform", "highway:bus_stop"): d = move_at((p["x"], p["y"]))[0] if xy_node.query([p["x"], p["y"]])[0] > 60 else road_move(q, chains, mv)
                else:
                    j = min(bt.query(q.buffer(15)), key=lambda j: P[j].distance(q), default=None)
                    d = own[j] if j is not None and P[j].distance(q) <= 15 else local((p["x"], p["y"]))[0] if p["kind"] == "amenity:parking" else (0, 0)
                p = {**p, "x": rnd(p["x"] + d[0]), "y": rnd(p["y"] + d[1])}; tiles.get(BM.tile_of(p["x"], p["y"]), tiles[min(tiles)])[key].append(p)
    credit = "Positions, roofs, road marks and parcels: (c) Survey of Israel (the Mapping Center of Israel), GovMap, aerial photo of 2026, used with permission. https://www.govmap.gov.il"
    old = [a for a in idx["attribution"] if not a.startswith("Positions, roofs, road marks")]; idx["attribution"] = old[:1] + [credit] + old[1:]
    L.save_tiles(idx, tiles); L.regroup_records(tiles)
    # ---- checks that belong here
    A = np.array(links); bend = kinks(chains, mv); jump = np.hypot(*(mv[A[:, 0]] - mv[A[:, 1]]).T); ln = np.hypot(*(X[A[:, 0]] - X[A[:, 1]]).T); stat["neighbouring road points within 15 m that move over 1.5 m differently"] = int(((jump > 1.5) & (ln < 15)).sum()); stat["new kinks"] = len(bend)
    rep = "# Map correction (apply_alignment.py)\n" + "".join(f"- {k}: {v}\n" for k, v in sorted(stat.items())) + (f"- kinks at {bend[:12]}\n" if bend else "") + f"- median road point move {np.median(np.hypot(*mv.T)):.2f} m, median building move {np.median(np.hypot(*own.T)):.2f} m\n"
    open(L.D + "/reports/alignment.md", "w").write(rep); print(rep)

_seg = None
def road_move(q, chains, mv):
    """move of the nearest car road at the spot beside a point"""
    global _seg
    if _seg is None: s = [(c, i) for c in chains if c["r"]["kind"] in RW.CAR - {"service"} for i in range(len(c["pts"]) - 1)]; _seg = (s, STRtree([LineString(c["pts"][i:i + 2]) for c, i in s]))
    c, i = _seg[0][_seg[1].nearest(q)]; a, b = np.array(c["pts"][i]), np.array(c["pts"][i + 1]); t = np.clip((np.array([q.x, q.y]) - a) @ (b - a) / max((b - a) @ (b - a), 1e-9), 0, 1); return (1 - t) * mv[c["n"][i]] + t * mv[c["n"][i + 1]]

def kinks(chains, mv):
    """points where a road bends over 12 degrees more than it did"""
    out = []
    def turn(p):
        d = np.diff(p, axis=0); a = np.degrees(np.arctan2(d[:, 1], d[:, 0])); return np.abs((np.diff(a) + 180) % 360 - 180), np.minimum(np.hypot(*d[:-1].T), np.hypot(*d[1:].T))
    for c in chains:
        if c["r"]["kind"] not in RW.CAR or len(c["pts"]) < 3: continue
        p = np.array(c["pts"]); a, l_ = turn(p); b, _ = turn(p + mv[c["n"]])
        out += [(c["id"], round(p[i + 1][0]), round(p[i + 1][1]), round(a[i]), round(b[i])) for i in np.nonzero((b > a + 12) & (l_ > 2))[0]]
    return out
if __name__ == "__main__": main()
