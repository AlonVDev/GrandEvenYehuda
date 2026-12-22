"""Buildings and asphalt apart after the map correction (called by road_widths.py once the widths are known; not a step of its own). What was measured stays; what is a guess gives way, in this order:
 1. a building that was not seen on the aerial (`pos` area or osm) steps aside, at most 2.5 m (`cleared_m`);
 2. a dead-end road of guessed width that runs into a building is cut 1 m before it (`cut_m`); its graph edge follows;
 3. a road of guessed width gets narrower, down to MIN (`w_class` keeps the class width, `narrowed: true`).
What is left is for the eye: check_alignment.py lists it."""
import collections, json, math, os, sys
from shapely.affinity import translate
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import substring
from shapely.strtree import STRtree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tilelib as L
MIN = {"service": 2.6, "living_street": 3.6, "residential": 4.6, "unclassified": 4.6, "tertiary": 6.0, "tertiary_link": 4.0}
rnd = lambda v: round(float(v), 1)
def clear(idx, tiles, CAR):
    stat = collections.Counter(); B = [b for T in tiles.values() for b in T["buildings"]]; R = [r for T in tiles.values() for r in T["roads"] if r["kind"] in CAR and not r.get("tunnel") and not r.get("bridge")]
    G = [Polygon(b["ring"]).buffer(0) for b in B]; A = [L.asphalt(r) for r in R]; tA, tG = STRtree(A), STRtree(G)
    over = lambda g: sum(g.intersection(A[j]).area for j in tA.query(g))
    clash = [i for i, g in enumerate(G) if over(g) > 0.5]; stat["clashes"] = len(clash)
    for i in clash:      # 1
        if B[i].get("pos") == "aerial": continue
        lap = lambda g: sum(g.intersection(G[j]).area for j in tG.query(g) if j != i); l0 = lap(G[i]); done = False
        for d in (x * 0.3 for x in range(1, 9)):
            for a in range(24):
                dx, dy = d * math.cos(a * math.pi / 12), d * math.sin(a * math.pi / 12); g = translate(G[i], dx, dy)
                if over(g) < 0.1 and lap(g) <= l0 + 0.2: done = True; break
            if done: break
        if done:
            mv = lambda ring: [[rnd(x + dx), rnd(y + dy)] for x, y in ring]; B[i]["ring"] = mv(B[i]["ring"]); B[i]["cleared_m"] = rnd(d); G[i] = g; stat["buildings stepped aside"] += 1
            if B[i].get("holes"): B[i]["holes"] = [mv(h) for h in B[i]["holes"]]
    ends = collections.Counter(tuple(p) for r in R for p in {tuple(r["pts"][0]), tuple(r["pts"][-1])}); inner = collections.Counter(tuple(p) for r in R for p in r["pts"]); cuts = []
    guessed = lambda r: r.get("w_src") not in ("measured", "observed") and not r.get("roundabout")
    for i in (i for i in clash if over(G[i]) > 0.5):
        for j in tA.query(G[i]):
            r = R[j]
            if A[j].intersection(G[i]).area <= 0.1 or not guessed(r): continue
            ls = LineString(r["pts"]); keep = G[i].buffer(1.0 + r["w"] / 2)      # 2
            for e in (0, -1):
                p = tuple(r["pts"][e])
                if inner[p] != 1 or not keep.contains(Point(p)): continue
                q = ls if e == 0 else LineString(ls.coords[::-1]); inside = q.intersection(keep); first = min((g for g in getattr(inside, "geoms", [inside]) if g.geom_type == "LineString"), key=lambda g: q.project(Point(g.coords[0])), default=None)
                if first is None: continue
                s = max(q.project(Point(c)) for c in first.coords)
                if q.length - s < 4 or s > 45: continue
                n = [[rnd(x), rnd(y)] for x, y in substring(q, s, q.length).coords]; nodes = r.get("nodes")
                if nodes: nodes = nodes if e == 0 else nodes[::-1]; nodes = [None] + nodes[len(nodes) - len(n) + 1:]; r["nodes"] = nodes if e == 0 else nodes[::-1]
                r["pts"] = n if e == 0 else n[::-1]; r["cut_m"] = rnd(s); A[j] = L.asphalt(r); cuts.append((p, n[0])); stat["dead ends cut"] += 1; ls = LineString(r["pts"])
            w0 = r["w"]      # 3
            while A[j].intersection(G[i]).area > 0.1 and r["w"] - 0.2 >= MIN.get(r["kind"], 99): r["w"] = rnd(r["w"] - 0.2); A[j] = L.asphalt(r)
            if r["w"] != w0: r.setdefault("w_class", w0); r["narrowed"] = True; stat["roads narrowed"] += 1
    if cuts:
        g = json.load(open(L.CH + "/roads_graph.json"))
        for p, n in cuts:
            nd = min(g["nodes"], key=lambda q: math.dist(q[1:3], p))
            if math.dist(nd[1:3], p) > 0.6: continue
            nd[1], nd[2] = n
            for e in g["edges"]:
                if nd[0] not in (e["a"], e["b"]): continue
                q = LineString(e["pts"]); s = q.project(Point(n)); q = substring(q, s, q.length) if e["a"] == nd[0] else substring(q, 0, s); e["pts"] = [[rnd(x), rnd(y)] for x, y in q.coords]; e["len"] = rnd(q.length)
        L.save_graph(idx, g)
    stat["left for the eye"] = sum(over(g) > 0.5 for g in G); return dict(stat)
