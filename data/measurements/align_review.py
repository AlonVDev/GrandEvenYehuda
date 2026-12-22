#!/usr/bin/env python3
"""Checks and pictures for the alignment proposal (alignment-moves.json). Applies nothing. Prints how many buildings touch roads or sidewalks now, if only one layer moved, and if all move together;
writes review/align-<area>.png (left: the game's geometry now, right: proposed) over the aerial. Usage: align_review.py [pictures]"""
import copy, json, sys
import numpy as np
from scipy.spatial import cKDTree
from shapely.geometry import LineString, Polygon, box
from shapely.affinity import translate
from shapely.strtree import STRtree
from align_lib import *
import align_report as AR
G = game(); MV = json.load(open(D + "/measurements/alignment-moves.json")); BM = {b["id"]: b["move"] for b in MV["buildings"]}; X, node, links, ids = AR.network(G); NM = np.array([n[3:5] for n in MV["road_nodes"]]); FR = {b["id"]: b["from"] for b in MV["buildings"]}

def moved_roads():
    out = []
    for i, r in enumerate(G["roads"]): q = copy.deepcopy(r); q["pts"] = [(np.array(p) + NM[node[(i, k)]]).tolist() for k, p in enumerate(r["pts"])]; out.append(q)
    return out

SEG = [(i, k) for i, r in enumerate(G["roads"]) if r["kind"] in CAR for k in range(len(r["pts"]) - 1)]; SL = STRtree([LineString(G["roads"][i]["pts"][k:k + 2]) for i, k in SEG])
def follow(pts):
    """a kerb, sidewalk or other street thing moves with the nearest point of the nearest car road"""
    out = []
    for p, j in zip(pts, SL.nearest([Point_(p) for p in pts])):
        i, k = SEG[j]; a, b = np.array(G["roads"][i]["pts"][k]), np.array(G["roads"][i]["pts"][k + 1]); t = np.clip((np.array(p) - a) @ (b - a) / max((b - a) @ (b - a), 1e-9), 0, 1)
        out.append((np.array(p) + (1 - t) * NM[node[(i, k)]] + t * NM[node[(i, k + 1)]]).tolist())
    return out
from shapely.geometry import Point as Point_

def clash(B, roads, walks, P, T, hit=None):
    A = [L.asphalt(r) for r in roads if r["kind"] in CAR and not r.get("bridge") and not r.get("tunnel")]; S = [LineString(p).buffer(w / 2, cap_style=2) for p, w in walks]; TA, TS = STRtree(A), STRtree(S); c = dict(road=0, sidewalk=0, parcel=0)
    for b in B:
        x, y = (any(b.intersection(Z[j]).area > 0.5 for j in Q.query(b)) for Z, Q in ((A, TA), (S, TS))); c["road"] += x; c["sidewalk"] += y
        if hit is not None: hit.append([w for w, v in (("road", x), ("sidewalk", y)) if v])
        c["parcel"] += 1 - max((b.intersection(P[j]).area for j in T.query(b)), default=0) / b.area > 0.05
    return c

def main():
    use = [b for b in G["buildings"] if BM[b["id"]] is not None]; now = [Polygon(b["ring"]).buffer(0) for b in use]; aft = [translate(p, *BM[b["id"]]) for p, b in zip(now, use)]; r2 = moved_roads(); w1 = [(s["pts"], s["w"]) for s in G["sidewalks"]]; w2 = [(follow(s["pts"]), s["w"]) for s in G["sidewalks"]]
    P = [p for p, _ in parcels() if p.area > 5]; T = STRtree(P); print(len(use), "buildings with a proposed move; how many touch a road / a sidewalk / leave their parcel by over 5%")
    print("now               ", clash(now, G["roads"], w1, P, T)); print("only buildings move", clash(aft, G["roads"], w1, P, T)); print("only roads move    ", clash(now, r2, w2, P, T)); hit = []; print("all move together  ", clash(aft, r2, w2, P, T, hit))
    json.dump({"about": "buildings that would touch a road or sidewalk (over 0.5 m2) after the proposed moves, before widths are re-fitted: look at these by hand", "buildings": [{"id": b["id"], "touches": h, "move_from": FR[b["id"]]} for b, h in zip(use, hit) if h]}, open(D + "/measurements/alignment-conflicts.json", "w"))
    def lap(B): Q = STRtree(B); return sum(int(j) > i and b.intersection(B[j]).area > 1 for i, b in enumerate(B) for j in Q.query(b))
    print("building pairs overlapping by over 1 m2: now", lap(now), "after", lap(aft)); s = Point_(850, 195); print("start point to the nearest asphalt: now", round(min(L.asphalt(r).distance(s) for r in G["roads"] if r["kind"] in CAR), 1), "after", round(min(L.asphalt(r).distance(s) for r in r2 if r["kind"] in CAR), 1), "| to the nearest building", round(min(b.distance(s) for b in now), 1), round(min(b.distance(s) for b in aft), 1))
    if "pictures" not in sys.argv: return
    ctr = np.array([p.centroid.coords[0] for p in now]); sure = np.array([FR[b["id"]] == "sure" for b in use]); par = AR.PAR; best = []
    M = np.array([[n[1], n[2]] for n in MV["road_nodes"] if n[5] < 8])
    for x in np.arange(-500, 2200, 60):
        for y in np.arange(-1800, 2400, 60):
            if np.hypot(x - 850, y - 195) < 250: continue
            s = (np.abs(ctr - (x, y)) < 55).all(1)
            if s.sum() < 12: continue
            n = (np.abs(M - (x, y)) < 55).all(1).sum(); best.append((min(n, 14) / 14 + (s & sure).sum() / s.sum(), x, y))
    best.sort(reverse=True); pick = []
    for q, x, y in best:
        if all(np.hypot(x - a, y - b) > 500 for a, b in pick) and crop(x, y, 60, 1)[2] > 0.995: pick.append((x, y))
        if len(pick) == 2: break
    for nm, (cx, cy, h) in {"council-street": (850, 195, 62), "homes-1": (*pick[0], 60), "homes-2": (*pick[1], 60)}.items():
        im, f, _ = crop(cx, cy, h, 8); pair = Image.new("RGB", (2 * im.width + 10, im.height + 26), (20, 20, 20)); g = lambda pts: f(np.asarray(pts, float) + par)
        for k, (B, Rr, Ww) in enumerate(((now, G["roads"], w1), (aft, r2, w2))):
            q = im.copy(); d = ImageDraw.Draw(q)
            for p in P:
                if p.intersects(box(cx - h, cy - h, cx + h, cy + h)):
                    for z in getattr(p, "geoms", [p]): d.line(g(z.exterior.coords), fill=(255, 235, 90), width=1)
            for pts, w in Ww: d.line(g(pts), fill=(255, 90, 255), width=2)
            for r in Rr:
                if r["kind"] not in CAR: continue
                d.line(g(r["pts"]), fill=(0, 230, 255), width=2)
                for z in getattr(L.asphalt(r).boundary, "geoms", [L.asphalt(r).boundary]): d.line(g(z.coords), fill=(0, 150, 220), width=1)
            for p in B:
                for z in getattr(p, "geoms", [p]): d.line(g(z.exterior.coords), fill=(255, 60, 40) if k == 0 else (60, 255, 80), width=3)
            pair.paste(q, (k * (im.width + 10), 26)); ImageDraw.Draw(pair).text((k * (im.width + 10) + 8, 6), ("NOW" if k == 0 else "PROPOSED") + "   buildings " + ("red" if k == 0 else "green") + ", road line and asphalt blue, sidewalk line pink, parcels yellow", fill=(255, 255, 255))
        pair.save(f"{D}/review/align-{nm}.png"); print("review/align-" + nm + ".png", cx, cy)

if __name__ == "__main__": main()
