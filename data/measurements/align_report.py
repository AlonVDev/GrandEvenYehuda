#!/usr/bin/env python3
"""Turns the working files (raw/road_fit.json, raw/building_fit2.json) into the public results; about a minute, no network, read-only on game data.
  road-alignment.json      per OSM way: how far our centre line is from the real one, real width, sidewalks, and the edges every 4 m with a confidence
  building-alignment.json  per OSM building: the move that puts it on the aerial, with a probability and a status
  alignment-moves.json     PROPOSAL: one move per road point (OSM node id) that keeps the network joined, solved from the measured stretches; and per building the move to use
All moves are (east, north) metres to add to our present geometry, against the cadastre (the picture's own (-0.25, -0.24) m offset is taken off). Nothing here changes the game."""
import collections, json, os, sys
import numpy as np
from scipy import sparse
from scipy.sparse.linalg import spsolve
from scipy.spatial import cKDTree
from shapely.affinity import translate
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union
from shapely.strtree import STRtree
D = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")); PAR = np.array([-0.25, -0.24]); HIGH, MED = 0.8, 0.6

def side_conf(z, k):
    """one edge at one station: high | medium | low | hidden (tree crown) | no picture | junction"""
    if not z["cov"]: return "no picture"
    if z["q" + k][2] < 0.4: return "hidden"
    if z["junction"]: return "junction"
    return "high" if z["p" + k] >= HIGH else "medium" if z["p" + k] >= MED else "low"
ok = lambda c: c in ("high", "medium")

def road_surface():
    """measured road surface as polygons (picture frame), only where both edges are at least medium, pulled in by 0.4 m"""
    out = []
    for r in json.load(open(D + "/raw/road_fit.json")):
        for a, b in zip(r["st"][:-1], r["st"][1:]):
            if not all(ok(side_conf(q, k)) for q in (a, b) for k in "lr"): continue
            g = Polygon([(q["x"] + q["nx"] * o, q["y"] + q["ny"] * o) for q, o in ((a, a["l"] + .4), (b, b["l"] + .4), (b, b["r"] - .4), (a, a["r"] - .4))])
            if g.is_valid and g.area > 1: out.append(g)
    return out

med = lambda v, n=2: None if not len(v) else round(float(np.median(v)), n)
def roads():
    """public road records and the list of centre measurements (x, y, nx, ny, offset, sigma, way index)"""
    out, meas = [], []
    for wi, r in enumerate(json.load(open(D + "/raw/road_fit.json"))):
        S = r["st"]; C = [(side_conf(z, "l"), side_conf(z, "r")) for z in S]; both = [z["r"] - z["l"] for z, c in zip(S, C) if ok(c[0]) and ok(c[1])]
        W = float(np.median(both)) if len(both) >= 3 else None; steady = W is not None and np.median(np.abs(np.array(both) - W)) < 0.6; pro = []; cen = []; sw = {"l": [], "r": []}; bay = {"l": [], "r": []}
        for z, c in zip(S, C):
            nrm = np.array([z["nx"], z["ny"]]); fix = float(PAR @ nrm); how = None; o = None
            if ok(c[0]) and ok(c[1]) and (W is None or abs(z["r"] - z["l"] - W) < 2.0): o, how = (z["l"] + z["r"]) / 2 - fix, "both edges"
            elif steady and ok(c[0]): o, how = z["l"] + W / 2 - fix, "left edge and the road's width"
            elif steady and ok(c[1]): o, how = z["r"] - W / 2 - fix, "right edge and the road's width"
            if o is not None: cen.append(o); meas.append((z["x"], z["y"], z["nx"], z["ny"], o, 0.35 if how == "both edges" and "medium" not in c else 0.6, wi))
            s_ = [None, None]
            for k, nm in enumerate("lr"):
                if ok(c[k]) and z["sw"][k]:
                    gap, veg, earth = z["sw"][k]
                    if gap <= 7 and veg < 0.3 and earth < 0.3: s_[k] = gap; sw[nm].append(gap)
                b = z["bay"][k]
                if ok(c[k]) and b and 1.6 <= b[0] <= 5.8 and b[2] < 0.3: bay[nm].append(b[0])
            pro.append([round(z["x"], 1), round(z["y"], 1), None if c[0] in ("hidden", "no picture") else round(z["l"] - fix, 2), None if c[1] in ("hidden", "no picture") else round(z["r"] - fix, 2), c[0], c[1], None if o is None else round(o, 2), *s_])
        n = len(S); cen = np.array(cen); iq = float(np.subtract(*np.percentile(cen, [75, 25]))) if len(cen) > 2 else None
        park = sum((q or {}).get("width_m", 0) for q in ((r.get("parking") or {}).get("left"), (r.get("parking") or {}).get("right")) if isinstance(q, dict)); L_ = r["len"]
        out.append({"id": r["id"], "part": r["part"], "kind": r["kind"], "name": r["name"], "length_m": L_, "measured_share": round(len(cen) / n, 2), "centre_offset_right_m": med(cen), "centre_offset_iqr_m": None if iq is None else round(iq, 2),
                    "status": "measured" if len(cen) >= 4 and (iq or 9) < 1.2 else "measured, varies along the road" if len(cen) >= 4 else "too little seen", "surface_width_m": None if W is None else round(W, 1), "width_stations": len(both), "game_width_m": round(r["w"] + park, 1),
                    "sidewalk_left_m": med(sw["l"], 1) if len(sw["l"]) >= 3 else None, "sidewalk_right_m": med(sw["r"], 1) if len(sw["r"]) >= 3 else None, "parked_cars_outside_left_m": med(bay["l"], 1) if len(bay["l"]) >= 3 else None, "parked_cars_outside_right_m": med(bay["r"], 1) if len(bay["r"]) >= 3 else None, "profile": pro})
    return out, meas

def network(G):
    """every road point of the game merged into nodes; returns coordinates, node index per road point, links, OSM ids"""
    P, ref, osm = [], [], []
    for ri, r in enumerate(G["roads"]):
        for k, p in enumerate(r["pts"]): P.append(p); ref.append((ri, k)); osm.append((r.get("nodes") or [None] * len(r["pts"]))[k])
    P = np.array(P, float); par = np.arange(len(P))
    def root(i):
        while par[i] != i: par[i] = par[par[i]]; i = par[i]
        return i
    for a, b in cKDTree(P).query_pairs(0.25): par[root(a)] = root(b)
    first = {}
    for i, o in enumerate(osm):
        if o is not None: par[root(i)] = root(first.setdefault(o, i))
    R_ = np.array([root(i) for i in range(len(P))]); u, idx = np.unique(R_, return_inverse=True); X = np.zeros((len(u), 2)); cnt = np.bincount(idx); np.add.at(X, idx, P); X /= cnt[:, None]
    ids = [None] * len(u); node = {}
    for i, o in enumerate(osm):
        node[ref[i]] = int(idx[i])
        if o is not None: ids[idx[i]] = o
    links = {tuple(sorted((node[(ri, k)], node[(ri, k + 1)]))) for ri, r in enumerate(G["roads"]) for k in range(len(r["pts"]) - 1)}
    return X, node, sorted(l for l in links if l[0] != l[1]), ids

def solve(X, links, meas, prior, rounds=8):
    """moves per node: hit the measured centre offsets (outliers fade out), bend little between neighbours, stay near what the roads around have in common where nothing was measured"""
    A = np.array(links); a, b = X[A[:, 0]], X[A[:, 1]]; L_ = np.maximum(np.hypot(*(b - a).T), 1.0); mid = [LineString([p, q]) for p, q in zip(a, b)]; T = STRtree(mid); n = len(X); M = np.array([m[:6] for m in meas]) if meas else np.zeros((0, 6)); rows = []
    pts = [Point(m[0], m[1]) for m in M]; near = T.nearest(pts) if len(pts) else []; keep = np.array([mid[j].distance(p) < 0.6 for j, p in zip(near, pts)], bool); M = M[keep]; near = np.array(near)[keep]
    t = np.clip(((M[:, :2] - a[near]) * (b[near] - a[near])).sum(1) / L_[near] ** 2, 0, 1) if len(M) else np.zeros(0); w = np.ones(len(M)); m = len(M)
    I = np.repeat(np.arange(m), 4); J = np.stack([2 * A[near, 0], 2 * A[near, 0] + 1, 2 * A[near, 1], 2 * A[near, 1] + 1], 1).ravel(); V = np.stack([(1 - t) * M[:, 2], (1 - t) * M[:, 3], t * M[:, 2], t * M[:, 3]], 1).ravel(); H = sparse.csr_matrix((V, (I, J)), (m, 2 * n))
    e = len(A); S = sparse.csr_matrix((np.concatenate([np.ones(2 * e), -np.ones(2 * e)]), (np.tile(np.arange(2 * e), 2), np.concatenate([2 * A[:, 0], 2 * A[:, 0] + 1, 2 * A[:, 1], 2 * A[:, 1] + 1]))), (2 * e, 2 * n))
    sw = np.tile(1 / (0.5 ** 2 * np.maximum(L_, 3) / 15), 2); pw = np.full(2 * n, 1 / 2.0 ** 2); base = S.T @ sparse.diags(sw) @ S + sparse.diags(pw); rhs0 = pw * prior.ravel()
    for _ in range(rounds):
        q = w / M[:, 5] ** 2 / 2 if m else np.zeros(0); d = spsolve((base + H.T @ sparse.diags(q) @ H).tocsc(), rhs0 + H.T @ (q * M[:, 4])) if m else spsolve(base.tocsc(), rhs0); r = H @ d - M[:, 4]; w = 1 / (1 + (r / (2 * M[:, 5])) ** 2)
    return d.reshape(-1, 2), r, near

def local_shift(xy, bx, bd, rad=120, k=4):
    """median move of the sure buildings around a point; falls back to the town median"""
    T = cKDTree(bx); town = np.median(bd, 0); out = np.zeros((len(xy), 2)); cnt = np.zeros(len(xy), int)
    for i, q in enumerate(T.query_ball_point(xy, rad)): cnt[i] = len(q); out[i] = np.median(bd[q], 0) if len(q) >= k else town
    return out, cnt

def road_shift(xy, meas, rad=250):
    """what the measured roads round a point have in common (robust least squares, leaning on the town-wide road shift). Roads were drawn from another picture than the buildings, so this is not the buildings' shift"""
    M = np.array([m[:5] for m in meas])
    def fit(S, base, lam):
        N, o = S[:, 2:4], S[:, 4]; w = np.ones(len(o)); s = np.array(base, float)
        for _ in range(12): s = np.linalg.solve((N * w[:, None]).T @ N + lam * np.eye(2), (N * w[:, None]).T @ o + lam * np.array(base)); w = 1 / (1 + (N @ s - o) ** 2)
        return s
    town = fit(M, (0, 0), 1e-3); key = np.round(np.asarray(xy) / 40).astype(int); u, inv = np.unique(key, axis=0, return_inverse=True); T = cKDTree(M[:, :2]); out = np.array([fit(M[q], town, 8) if len(q := T.query_ball_point(k * 40.0, rad)) > 15 else town for k in u]); return out[inv.ravel()], town

def buildings():
    J = json.load(open(D + "/raw/building_fit2.json"))["buildings"]; out = []
    for b in J:
        mv = np.array(b["d"]) - PAR; far = float(np.hypot(*np.subtract(b["d"], b["neigh"]))); st = "sure" if b["p"] >= .8 else "likely" if b["p"] >= .6 else "unsure"
        if far > 4 or b["border"]: st = "check"      # far from what its neighbours do: often a demolished, new or merged building
        out.append({"id": b["id"], "x": b["x"], "y": b["y"], "move": np.round(mv, 2).tolist(), "p": b["p"], "status": st, "neighbours_move": np.round(np.subtract(b["neigh"], PAR), 2).tolist()})
    return out

def main():
    from align_lib import game
    G = game(); rd, meas = roads(); bl = buildings(); sure = [b for b in bl if b["status"] == "sure"]; bx = np.array([[b["x"], b["y"]] for b in sure]); bd = np.array([b["move"] for b in sure])
    X, node, links, ids = network(G); bprior, _ = local_shift(X, bx, bd); prior, town = road_shift(X, meas); mv, res, near = solve(X, links, meas, prior)
    # honesty test: leave whole roads out (5 groups) and predict them from the rest
    cv = []; wi = np.array([m[6] for m in meas])
    for f in range(5):
        tr = [m for m in meas if m[6] % 5 != f]; te = [m for m in meas if m[6] % 5 == f]; ptr, _ = road_shift(X, tr); d, _, _ = solve(X, links, tr, ptr, 5)
        A = np.array(links); lines = STRtree([LineString([X[i], X[j]]) for i, j in links]); nr = lines.nearest([Point(m[0], m[1]) for m in te])
        for m, j in zip(te, nr): a, b = links[j]; L2 = max(((X[b] - X[a]) ** 2).sum(), 1e-6); t = np.clip(np.dot(np.subtract(m[:2], X[a]), X[b] - X[a]) / L2, 0, 1); cv.append((((1 - t) * d[a] + t * d[b]) @ np.array(m[2:4]) - m[4], m[4], bprior[a] @ np.array(m[2:4]) - m[4], town @ np.array(m[2:4]) - m[4]))
    cv = np.abs(np.array(cv)); q = lambda v: {"median_m": round(float(np.median(v)), 2), "p90_m": round(float(np.percentile(v, 90)), 2)}
    M = np.array([m[:5] for m in meas]); dist = cKDTree(M[:, :2]).query(X)[0]
    tot = sum(r["length_m"] for r in rd); sh = lambda s: round(sum(r["length_m"] for r in rd if r["status"] == s) / tot, 2)
    wd = np.array([(r["surface_width_m"], r["game_width_m"]) for r in rd if r["width_stations"] >= 5 and r["kind"] != "service"]); sw = [r[k] for r in rd for k in ("sidewalk_left_m", "sidewalk_right_m") if r[k]]
    edges = collections.Counter(c for r in rd for p in r["profile"] for c in p[4:6])
    summary = {"roads_with_imagery": len(rd), "length_with_imagery_m": round(tot), "status_by_length": {s: sh(s) for s in ("measured", "measured, varies along the road", "too little seen")}, "edges_by_confidence": dict(edges), "centre_line_error_now": q(np.abs(M[:, 4])), "after_proposal_where_measured": q(np.abs(res)),
               "predicting_a_road_from_its_neighbours": q(cv[:, 0]), "moving_roads_by_the_building_shift_only": q(cv[:, 2]), "one_shift_for_all_roads": {"move": np.round(town, 2).tolist(), **q(cv[:, 3])}, "one_shift_for_all_buildings": {"move": np.round(np.median(bd, 0), 2).tolist(), **q(np.hypot(*(bd - np.median(bd, 0)).T))}, "surface_width_minus_game_width_m": np.round(np.percentile(wd[:, 0] - wd[:, 1], [10, 50, 90]), 1).tolist(), "sidewalk_width_m_10_50_90": np.round(np.percentile(sw, [10, 50, 90]), 1).tolist(), "sidewalk_sides": len(sw)}
    val = json.load(open(D + "/measurements/alignment-validation.json")) if os.path.exists(D + "/measurements/alignment-validation.json") else {}
    dump = lambda o, f: open(D + "/measurements/" + f, "w").write(json.dumps(o, ensure_ascii=False, separators=(",", ":")).replace('{"id"', '\n{"id"'))
    head = {"frame": "game metres (x east, y north), offsets against the cadastre; + = to the right of our centre line in point order", "source": "Survey of Israel orthophoto 2026 (GovMap orto2026me, 0.126 m/px) and cadastre parcels; made by road_fit.py and align_report.py", "validation": val.get("roads")}
    dump({**head, "profile_columns": ["x", "y (on our line)", "left edge", "right edge", "confidence left", "confidence right", "centre offset or null", "sidewalk left (kerb to parcel line, paved)", "sidewalk right"], "confidence": "high = 9 in 10 within 0.7 m; medium = 6 in 7; low = do not use alone; hidden = under a tree; no picture = not captured yet; junction = the edge is open there",
          "parked_cars": "parked_cars_outside_* = cars stand beyond the measured edge over this width: a parking bay hint, right about 2 times in 3", "summary": summary, "roads": rd}, "road-alignment.json")
    st = collections.Counter(b["status"] for b in bl)
    dump({"frame": head["frame"].split(",")[0] + "; move = (east, north) metres to add to our outline", "source": head["source"].replace("road_fit", "building_fit2"), "validation": val.get("buildings"), "status": {"sure": "p >= 0.8", "likely": "p 0.6-0.8", "unsure": "p < 0.6, use neighbours_move", "check": "more than 4 m from what the neighbours do, or at the search limit: look by hand (demolished, new or merged?)"}, "lean": "No lean correction is needed. Against height, the east offset changes by -0.013 +- 0.012 m per metre and the north offset by 0.006 +- 0.015 (802 sure buildings, 2026-12-22; most heights are guesses). No clear wall faces show on 12 tall or known buildings, the 15.2 m Carasso center included; at most a strip of about 1 m on the council. The earlier 0.25 m per metre east (scale-check.md) is not confirmed.", "limits": "a move only: outlines with a wrong shape or size stay wrong", "counts": dict(st), "buildings_in_game": len(G["buildings"]), "move_size": q(np.hypot(*bd.T)), "buildings": bl}, "building-alignment.json")
    # proposal
    by = {b["id"]: b for b in bl}; cen = np.array([Polygon(b["ring"]).centroid.coords[0] for b in G["buildings"]]); loc, cnt = local_shift(cen, bx, bd); use = []
    for b, l_, c in zip(G["buildings"], loc, cnt):
        m = by.get(b["id"])
        if m and m["status"] in ("sure", "likely"): use.append({"id": b["id"], "move": m["move"], "from": m["status"]})
        elif c >= 4: use.append({"id": b["id"], "move": np.round(l_, 2).tolist(), "from": "check, neighbours for now" if m and m["status"] == "check" else "neighbours"})
        else: use.append({"id": b["id"], "move": None, "from": "wait for imagery"})
    dump({"about": "PROPOSAL, not applied. road_nodes: [OSM node id or null, x, y, move east, move north, metres to the nearest measured spot]. Points of all our roads and paths, merged where they meet.", "road_nodes": [[ids[i], round(X[i, 0], 1), round(X[i, 1], 1), round(mv[i, 0], 2), round(mv[i, 1], 2), round(float(dist[i]))] for i in range(len(X))], "buildings": use}, "alignment-moves.json")
    print(json.dumps(summary, indent=1)); print(dict(st), collections.Counter(u["from"] for u in use))

if __name__ == "__main__": main()
