#!/usr/bin/env python3
"""Tree species per tree by rule (realistic-world plan, map item 9). Re-runnable, after fix_tree_positions.py and add_plots.py.
Tiles get `trees_sp` (parallel to `trees_v2`) and `ring_trees_sp` (parallel to `ring_trees_v2`): codes ficus, washingtonia (palm), canary (Canary Island date palm), jacaranda, pine, eucalyptus (added 2026-12-21, see vary()),
olive, cypress, citrus (garden fruit tree; the game may map it to olive if no citrus model ships). `trees_sp_src: "rule"` (all guesses, no species data exists; since 2026-12-22 a type read on the aerial, `trees_obs`, limits the choice: palm, cypress, olive/grey, bare, or a broadleaf that may not become a palm or conifer).
Context rules (hash of the tree position picks within a context; crown radius r from the canopy steers palms and cypress to small crowns):
- avenue: within 9 m of the edge of a tertiary/secondary/primary/trunk road: r <= 2.6 -> washingtonia 45 canary 25 ficus 30; larger crowns -> ficus 80 olive 10 cypress 10;
- residential street (within 8 m of the edge of other car roads): ficus 55 olive 15 cypress 10, small crowns also washingtonia 10 canary 10;
- park, playground, pitch, sports, square, education, religious: ficus 30 olive 20 canary 20 washingtonia 10 cypress 20;
- cemetery: cypress 75 olive 25; forest, nature, scrub, grass: olive 40 cypress 30 ficus 30; farmland: olive 60 cypress 30 ficus 10;
- garden (inside a plot, not near a road): r < 2.2: cypress 40 citrus 25 olive 20 canary 10 washingtonia 5; r 2.2-3.5: ficus 30 olive 25 citrus 25 cypress 10 canary 10; larger: ficus 50 olive 30 canary 10 washingtonia 10;
- anything else: ficus 50 olive 30 cypress 20."""
import collections, hashlib, os, sys
from shapely.geometry import LineString, Point, Polygon
from shapely.strtree import STRtree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tilelib as L, seen as SN
CAR = {"motorway", "motorway_link", "trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link", "tertiary", "tertiary_link", "unclassified", "residential", "living_street", "service"}
MAIN = {"trunk", "primary", "secondary", "tertiary"}
PARKISH = {"park", "playground", "pitch", "sports", "square", "education", "religious"}
WILD = {"forest", "nature", "scrub", "grass"}
def u(x, y): return int(hashlib.md5(f"{x:.1f},{y:.1f}sp".encode()).hexdigest()[:8], 16) / 0xFFFFFFFF
def pick(table, r):
    a = 0
    for v, w in table:
        a += w / 100
        if r <= a + 1e-9: return v
    return table[-1][0]
def choose(ctx, rad, x, y):
    r = u(x, y)
    if ctx == "avenue": return pick([("washingtonia", 45), ("canary", 25), ("ficus", 30)], r) if rad <= 2.6 else pick([("ficus", 80), ("olive", 10), ("cypress", 10)], r)
    if ctx == "street":
        return pick([("ficus", 40), ("olive", 15), ("cypress", 10), ("washingtonia", 20), ("canary", 15)], r) if rad <= 2.6 else pick([("ficus", 70), ("olive", 20), ("cypress", 10)], r)
    if ctx == "park": return pick([("ficus", 30), ("olive", 20), ("canary", 20), ("washingtonia", 10), ("cypress", 20)], r)
    if ctx == "cemetery": return pick([("cypress", 75), ("olive", 25)], r)
    if ctx == "wild": return pick([("olive", 40), ("cypress", 30), ("ficus", 30)], r)
    if ctx == "farm": return pick([("olive", 60), ("cypress", 30), ("ficus", 10)], r)
    if ctx == "garden":
        if rad < 2.2: return pick([("cypress", 40), ("citrus", 25), ("olive", 20), ("canary", 10), ("washingtonia", 5)], r) if r < .95 else "washingtonia"
        if rad <= 3.5: return pick([("ficus", 30), ("olive", 25), ("citrus", 25), ("cypress", 10), ("canary", 10)], r)
        return pick([("ficus", 50), ("olive", 30), ("canary", 10), ("washingtonia", 10)], r)
    return pick([("ficus", 50), ("olive", 30), ("cypress", 20)], r)

# Modest extra species (2026-12-21), rule only: no species evidence exists. The council street (300 m around the start point) is left as it was.
def u2(x, y): return int(hashlib.md5(f"{x:.1f},{y:.1f}v".encode()).hexdigest()[:8], 16) / 0xFFFFFFFF
def kinds_of(areas, p): return {k for pg, k in areas if pg.contains(p)}
def vary(s, ctx, rad, x, y, kinds):
    d = ((x - 850) ** 2 + (y - 195) ** 2) ** 0.5
    if d < 300: return s
    r = u2(x, y)
    if "forest" in kinds: return "pine" if r < 0.75 else "cypress" if r < 0.83 else "eucalyptus" if r < 0.92 else s
    if "park" in kinds and rad >= 2.8: return "pine" if r < 0.25 else "jacaranda" if r < 0.32 else s
    if ctx == "farm" and rad > 3.0: return "eucalyptus" if r < 0.30 else s
    if ctx == "avenue" and d > 600 and rad > 3.0: return "eucalyptus" if r < 0.20 else s
    if ctx in ("street", "avenue") and rad > 2.6: return "jacaranda" if r < 0.05 else s
    return s

NAMED = [(t[0] + SN.PAR[0], t[1] + SN.PAR[1], t[4]) for q in SN.FIX.get("tree_areas", []) for t in q["trees"] if len(t) > 4]      # species itself read on the aerial
def seen(s, obs, rad, x, y):
    """a tree type read by eye on the aerial (trees_obs) limits the rule's choice"""
    named = next((n for a, b, n in NAMED if (a - x) ** 2 + (b - y) ** 2 < 1), None)
    if named: return named
    r = u2(x + 0.05, y)
    if obs == "p": return s if s in ("washingtonia", "canary") else "washingtonia" if rad <= 2.4 or r < 0.4 else "canary"
    if obs == "c": return "cypress"
    if obs == "o": return "olive"
    if obs == "n": return "jacaranda"      # bare in November: a tree that drops its leaves
    if obs == "b" and s in ("washingtonia", "canary", "cypress", "pine"): return "citrus" if rad < 2.0 else "ficus" if r < 0.8 else "olive"
    return s

def main():
    idx = L.load_index(); tiles = L.load_tiles(idx)
    roads = [(r, LineString(r["pts"])) for T in tiles.values() for r in T["roads"] if r["kind"] in CAR and not r.get("tunnel")]
    rt = STRtree([g for _, g in roads])
    plots = [Polygon(p["ring"], p.get("holes") or []).buffer(0) for T in tiles.values() for p in T["plots"]]; pt = STRtree(plots)
    cnt = collections.Counter(); ctxc = collections.Counter()
    for T in tiles.values():
        areas = [(Polygon(a["ring"]), a["kind"]) for a in T["areas"]]
        for key, out in (("trees_v2", "trees_sp"), ("ring_trees_v2", "ring_trees_sp")):
            src = T.get(key)
            if src is None: T.pop(out, None); continue
            sp = []
            obs = T.get("trees_obs", "") if key == "trees_v2" else ""
            for i, (x, y, rad) in enumerate(src):
                p = Point(x, y); ctx = None; best = 99.0; main = False
                for j in rt.query(p.buffer(10)):
                    r, g = roads[j]; d = g.distance(p) - r["w"] / 2
                    if d < best: best = d; main = r["kind"] in MAIN
                if best <= (9 if main else 8) and best < 99: ctx = "avenue" if main else "street"
                if ctx is None:
                    kinds = {k for pg, k in areas if pg.contains(p)}
                    ctx = "cemetery" if "cemetery" in kinds else "park" if kinds & PARKISH else "wild" if kinds & WILD else "farm" if "farmland" in kinds else None
                if ctx is None and any(plots[j].contains(p) for j in pt.query(p)): ctx = "garden"
                s = seen(vary(choose(ctx or "other", rad, x, y), ctx or "other", rad, x, y, kinds_of(areas, p)), obs[i:i + 1], rad, x, y); sp.append(s); cnt[s] += 1; ctxc[ctx or "other"] += 1
            T[out] = sp; T["trees_sp_src"] = "rule"
    L.save_tiles(idx, tiles); print(dict(cnt), dict(ctxc))

if __name__ == "__main__": main()
