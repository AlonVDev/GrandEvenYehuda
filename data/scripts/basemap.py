"""The frozen original geometry (data/base/, see make_base.py) and helpers to move it. Used by apply_alignment.py, place_trees.py, road_widths.py, improve_heights.py and the measuring scripts."""
import json, math, os
import numpy as np
from shapely.geometry import LineString, box
from shapely.ops import unary_union
import tilelib as L
B = L.D + "/base"; TS = 256
PAR = (0.25, 0.24)          # aerial-true -> game (cadastre) frame: the picture lies (-0.25, -0.24) m from the parcels. The ONLY shift anything read from the aerial ever gets
exists = lambda: os.path.exists(B + "/roads.json")
def layer(name):
    """dict (ix, iy) -> list or dict"""
    return {tuple(map(int, k.split(","))): v for k, v in json.load(open(f"{B}/{name}.json"))["tiles"].items()}
def rings():
    """id -> original outline (rules that look at sizes and neighbours use these, so a move never changes a guessed height or roof)"""
    return {b["id"]: b["ring"] for v in layer("buildings").values() for b in v}
def tile_of(x, y): return (int(x // TS), int(y // TS))
def rnd(v): return round(float(v), 1)
def game():
    """original geometry in the shape the measuring scripts expect: dict layer -> list, in tile order"""
    out = {"roads": [], "buildings": [], "sidewalks": []}
    for k in out:
        for v in layer(k).values(): out[k].extend(v)
    return out

def chains(roads):
    """tile pieces of each road id joined again: [{id, attrs (first piece), pts, nodes, z (deck) or None, src [(tile, piece)]}]"""
    by = {}
    for k, rs in roads.items():
        for r in rs: by.setdefault(r["id"], []).append((k, r))
    out = []
    for rid, prs in by.items():
        ch = [{"id": rid, "r": r, "pts": [tuple(p) for p in r["pts"]], "nodes": list(r.get("nodes") or [None] * len(r["pts"])), "z": list(r["deck"]["z_cm"]) if (r.get("deck") or {}).get("z_cm") else None, "of": {k: r}} for k, r in prs]
        again = True
        while again:
            again = False
            for a in ch:
                for b in ch:
                    if a is not b and math.dist(a["pts"][-1], b["pts"][0]) < 0.25:
                        for q in ("pts", "nodes", "z"):
                            if a[q] is not None: a[q] += b[q][1:]
                        a["of"].update(b["of"]); ch.remove(b); again = True; break
                if again: break
        out += ch
    return out

def split(pts, extra=()):
    """cut a polyline at the tile borders: [(tile, pts, [values of each `extra` list, None -> interpolated numbers or None])]"""
    out = []; cur = None
    def val(e, i, t):          # value at the cut: numbers are interpolated, ids become None
        a, b = e[i], e[i + 1]; return a + (b - a) * t if isinstance(a, float) and isinstance(b, float) else None
    def start(k, p, vals): out.append((k, [p], [[v] for v in vals]))
    for i in range(len(pts) - 1):
        (x0, y0), (x1, y1) = pts[i], pts[i + 1]; ts = [0.0]
        for a, b in ((x0, x1), (y0, y1)):
            if a == b: continue
            lo, hi = sorted((a, b)); g = math.floor(lo / TS) + 1
            while g * TS < hi:
                ts.append((g * TS - a) / (b - a)); g += 1
        ts = sorted(set(ts)) + [1.0]
        for t0, t1 in zip(ts[:-1], ts[1:]):
            if t1 - t0 < 1e-9: continue
            m = (t0 + t1) / 2; k = tile_of(x0 + (x1 - x0) * m, y0 + (y1 - y0) * m); p0, p1 = [(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t) for t in (t0, t1)]
            v0 = [e[i] if t0 == 0 else val(e, i, t0) for e in extra]; v1 = [e[i + 1] if t1 == 1 else val(e, i, t1) for e in extra]
            if cur != k or not out: start(k, p0, v0); cur = k
            out[-1][1].append(p1)
            for l_, v in zip(out[-1][2], v1): l_.append(v)
    return out

def clean(pts, *lists):
    """round to 0.1 m and drop repeated points"""
    P = [[rnd(x), rnd(y)] for x, y in pts]; keep = [0] + [i for i in range(1, len(P)) if P[i] != P[i - 1]]
    if len(keep) > 1 and P[keep[-1]] == P[-1] and keep[-1] != len(P) - 1: keep[-1] = len(P) - 1
    return [P[i] for i in keep], *[[l_[i] for i in keep] for l_ in lists]
