#!/usr/bin/env python3
"""`areas[].deck_z` on pool records: the deck height in metres above sea level, one value for every piece of the same pool (a pool cut by a tile border used to get two
heights, with a step and a wall across it). Same rule as the game (src/world/streets/surfaces.ts, poolDeck): the highest terrain along the outline, sampled about every metre,
plus 0.15 m; here the highest over all pieces. Re-runnable."""
import collections, math, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tilelib as L
def height_at(T, x, y, n=33):
    cm = T["terrain"]["cm"]; x0, y0 = T["bounds"][0], T["bounds"][1]; step = L_TILE / (n - 1)
    gx = min(n - 1, max(0.0, (x - x0) / step)); gy = min(n - 1, max(0.0, (y - y0) / step)); i, j = min(n - 2, int(gx)), min(n - 2, int(gy)); fx, fy = gx - i, gy - j
    h = lambda a, b: cm[b * n + a]
    return ((h(i, j) * (1 - fx) + h(i + 1, j) * fx) * (1 - fy) + (h(i, j + 1) * (1 - fx) + h(i + 1, j + 1) * fx) * fy) / 100
L_TILE = 256
def main():
    idx = L.load_index(); tiles = L.load_tiles(idx); hi = collections.defaultdict(lambda: -1e9); recs = []
    for T in tiles.values():
        for a in T["areas"]:
            if a["kind"] != "pool": continue
            key = re.sub(r"(_p\d+)+$", "", a["id"]); r = a["ring"]
            for k in range(len(r)):
                p, q = r[k], r[(k + 1) % len(r)]; n = max(1, math.ceil(math.hypot(q[0] - p[0], q[1] - p[1])))
                for s in range(n + 1): hi[key] = max(hi[key], height_at(T, p[0] + (q[0] - p[0]) * s / n, p[1] + (q[1] - p[1]) * s / n))
            recs.append((key, a))
    for key, a in recs: a["deck_z"] = round(hi[key] + 0.15, 2)
    L.save_tiles(idx, tiles); print(f"deck_z on {len(recs)} pool pieces of {len(hi)} pools")
if __name__ == "__main__": main()
