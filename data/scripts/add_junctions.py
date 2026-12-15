#!/usr/bin/env python3
"""Junction polygons per tile (realistic-world plan, map item 2). Re-runnable on trimmed data, from chunks/roads_graph.json.
`junctions[]` in the tile that holds the node: {node, x, y, ring: [[x,y]..] counter-clockwise, legs: [{road (graph edge id), way, dir [dx,dy] unit vector leaving the node,
 width (m), kind, drive: true}], signal?: true, roundabout?: true, ring_zone?: true (outside the play area)}.
A junction is a graph node with 3 or more car-road legs (drive edges). Ring = the two corners of every leg at distance s from the node
(corner = node + dir*s +- perp*width/2, s = 1.2 * half of the widest leg + 1), sorted by angle: the polygon the road shader fades markings in and the sidewalk code
rounds the kerb around. Road widths are the same guesses as in the roads."""
import collections, json, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tilelib as L
rnd = lambda v: round(float(v), 1)

def leg_dir(pts, at_start):
    p = pts if at_start else pts[::-1]; x0, y0 = p[0]
    for x, y in p[1:]:
        d = math.hypot(x - x0, y - y0)
        if d >= 5.0: return (x - x0) / d, (y - y0) / d
    x, y = p[-1]; d = math.hypot(x - x0, y - y0) or 1
    return (x - x0) / d, (y - y0) / d

def main():
    idx = L.load_index(); tiles = L.load_tiles(idx)
    G = json.load(open(L.CH + "/roads_graph.json")); nodes = {n[0]: n for n in G["nodes"]}; ring_nodes = set(G.get("ring_nodes", []))
    legs = collections.defaultdict(list)
    for e in G["edges"]:
        if not e["drive"]: continue
        if e["a"] == e["b"]: continue
        legs[e["a"]].append((e, True)); legs[e["b"]].append((e, False))
    for T in tiles.values(): T["junctions"] = []
    n_j = collections.Counter()
    for nid, ls in legs.items():
        if len(ls) < 3: continue
        _, x, y = nodes[nid][:3]; sig = len(nodes[nid]) > 3 and nodes[nid][3] == "traffic_signals"
        s = 1.2 * max(e["w"] for e, _ in ls) / 2 + 1; corners = []; out = []
        for e, st in ls:
            dx, dy = leg_dir(e["pts"], st); px, py = -dy, dx; hw = e["w"] / 2
            corners += [(x + dx * s + px * hw, y + dy * s + py * hw), (x + dx * s - px * hw, y + dy * s - py * hw)]
            out.append({"road": e["id"], "way": e["way"], "dir": [round(dx, 3), round(dy, 3)], "width": e["w"], "kind": e["kind"], "drive": True})
        corners.sort(key=lambda c: math.atan2(c[1] - y, c[0] - x))
        j = {"node": nid, "x": rnd(x), "y": rnd(y), "ring": [[rnd(a), rnd(b)] for a, b in corners], "legs": out}
        if sig: j["signal"] = True
        if nid in ring_nodes: j["ring_zone"] = True
        tk = (int(x // 256), int(y // 256))
        if tk not in tiles: continue
        tiles[tk]["junctions"].append(j); n_j["junctions"] += 1; n_j[f"legs{min(len(ls), 5)}"] += 1; n_j["signal"] += sig
    L.save_tiles(idx, tiles)
    print(dict(n_j))

if __name__ == "__main__": main()
