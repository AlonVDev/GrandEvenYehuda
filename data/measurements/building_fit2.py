#!/usr/bin/env python3
"""Second, stronger fit of every building outline to the 2026 aerial (no network, 2 processes, re-runnable: buildings already scored are kept, new imagery is added).
Step 1 (slow, cached in raw/building_maps/): two independent score maps per building over +-8 m, 0.25 m apart: roof edges, and colour inside against a ring outside.
Step 2 (seconds): combines both with three pieces of knowledge into one probability map per building:
  - the building stands inside its own parcel (cadastre), and not on a measured road surface (raw/road_fit.json);
  - neighbours were drawn from the same old picture, so their shifts are similar (spread learned from the data);
  - the weights of the two picture cues are learned by letting each cue predict the other.
p = share of the probability within 0.8 m of the best shift. Output raw/building_fit2.json; align_report.py makes the public file.
d = metres (east, north) to add to OUR outline to land on the PICTURE; `move` = the same against the parcels (the picture itself sits (-0.25, -0.24) m off them)."""
import json, os, sys
import numpy as np
from multiprocessing import Pool
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from scipy.signal import fftconvolve
from shapely.affinity import translate
from shapely.geometry import LineString, Polygon
from shapely.strtree import STRtree
import outline_offsets_fit as F
from align_lib import *
M, STEP = 64, 2; MD = D + "/raw/building_maps"; AX = (np.arange(-M, M + 1, STEP)) * MPP; PAR = np.array([-0.25, -0.24])

def maps(b):
    fn = f"{MD}/{b['id']}.npz"
    if os.path.exists(fn): return b["id"]
    ring = np.array(b["ring"] + b["ring"][:1], float); P = F.local_to_px(ring); x0, y0 = np.floor(P.min(0)).astype(int) - 3; w, h = np.ceil(P.max(0)).astype(int) - (x0, y0) + 4
    q = [(x0 - M) // 256, (y0 - M) // 256, (x0 + w + M) // 256, (y0 + h + M) // 256]
    if any(tile(x, y) is None for x in (q[0], q[2]) for y in (q[1], q[3])): return None
    img, cov = F.crop_px(x0 - M, y0 - M, w + 2 * M, h + 2 * M)
    if cov.mean() < 0.999: return None
    T, n = F.templates([P - (x0, y0)], (h, w)); S = F.score_map(F.edge_images(img), T, n, M)
    pad = 24; m = Image.new("L", (w + 2 * pad, h + 2 * pad), 0); ImageDraw.Draw(m).polygon([tuple(v + pad) for v in P - (x0, y0)], fill=1); m = np.asarray(m, bool)
    inn = ndi.binary_erosion(m, iterations=2).astype(np.float32); out = (ndi.binary_dilation(m, iterations=16) & ~ndi.binary_dilation(m, iterations=1)).astype(np.float32)
    if inn.sum() < 30: return None
    big = np.pad(img.astype(np.float32) / 255, ((pad, pad), (pad, pad), (0, 0)), mode="edge"); diff = 0; var = 0
    for c in range(3):
        a = fftconvolve(big[..., c], inn[::-1, ::-1], "valid") / inn.sum(); o = fftconvolve(big[..., c], out[::-1, ::-1], "valid") / out.sum(); a2 = fftconvolve(big[..., c] ** 2, inn[::-1, ::-1], "valid") / inn.sum()
        diff = diff + (a - o) ** 2; var = var + np.maximum(a2 - a * a, 0)
    C = np.sqrt(np.maximum(diff, 0)) - 0.5 * np.sqrt(var)            # strong contrast to the outside, even colour inside
    np.savez_compressed(fn, e=ndi.gaussian_filter(S, 1)[::STEP, ::STEP][::-1].astype(np.float32), c=ndi.gaussian_filter(C, 1)[::STEP, ::STEP][::-1].astype(np.float32))      # row = north, column = east, both rising
    return b["id"]

z = lambda S: (S - np.median(S)) / (np.std(S) + 1e-9)
XX, YY = np.meshgrid(AX, AX)
def soft(L): L = L - L.max(); p = np.exp(L); return p / p.sum()
def blur(p, s): return ndi.gaussian_filter(p, s / (STEP * MPP), mode="constant")

def combine():
    G = game(); B = {b["id"]: b for b in G["buildings"]}; ids = sorted(f[:-4] for f in os.listdir(MD) if f[:-4] in B)
    E, C = [], []
    for i in ids: q = np.load(f"{MD}/{i}.npz"); E.append(z(q["e"])); C.append(z(q["c"]))
    n = len(ids); poly = [Polygon(B[i]["ring"]).buffer(0) for i in ids]; xy = np.array([[p.centroid.x, p.centroid.y] for p in poly])
    # weights: each cue must predict the other's best shift (30% allowed to be wrong)
    def learn(X, Y):
        best = None
        for w in np.arange(0.4, 6.1, 0.4):
            t = 0
            for a, b in zip(X[::3], Y[::3]): i = np.unravel_index(b.argmax(), b.shape); t += np.log(0.7 * blur(soft(w * a), 0.5)[i] + 0.3 / a.size)
            if best is None or t > best[0]: best = (t, w)
        return float(best[1])
    we, wc = learn(E, C), learn(C, E)
    # parcels and roads
    P = [translate(p, *PAR) for p, _ in parcels() if p.area > 5]; T = STRtree(P); road = None
    if os.path.exists(D + "/raw/road_fit.json"):
        import align_report as AR; road = AR.road_surface(); RT = STRtree(road)
    par = np.zeros((n, len(AX), len(AX)), np.float32)
    for i, p in enumerate(poly):
        cand = [P[j] for j in T.query(p.buffer(8))]; own = max(cand, key=lambda q: q.intersection(p).area, default=None); share = own.intersection(p).area / p.area if own is not None else 0
        near = [road[j] for j in RT.query(p.buffer(9))] if road else []
        use = share > 0.75      # a building that straddles parcels says nothing about its own
        k = range(0, len(AX), 4); g = np.zeros((len(k), len(k)))
        for a, r in enumerate(k):
            for b, c in enumerate(k):
                m = translate(p, AX[c], AX[r]); v = 0
                if use: v += max(0, m.difference(own).area / p.area - 0.01)
                for q in near: v += 1.5 * m.intersection(q).area / p.area
                g[a, b] = v
        par[i] = -ndi.zoom(g, len(AX) / len(k), order=1) * 25
    pict = [we * E[i] + wc * C[i] for i in range(n)]
    L0 = [soft(pict[i] + par[i] - ((XX + 1.1) ** 2 + (YY + 1.5) ** 2) / (2 * 2.5 ** 2)) for i in range(n)]
    pos = lambda p: np.array([AX[np.unravel_index(p.argmax(), p.shape)[1]], AX[np.unravel_index(p.argmax(), p.shape)[0]]])
    mass = lambda p, d: float(p[np.hypot(XX - d[0], YY - d[1]) <= 0.8].sum())
    d = np.array([pos(p) for p in L0]); conf = np.array([mass(p, a) for p, a in zip(L0, d)])
    # neighbours, two rounds; a building never votes for itself
    for _ in range(3):
        nd = np.zeros((n, 2)); ns = np.zeros(n); nc = np.zeros(n, int)
        for i in range(n):
            r = np.hypot(*(xy - xy[i]).T); s = (r < 90) & (conf > 0.75); s[i] = False; nc[i] = s.sum()
            if s.sum() >= 4: nd[i] = np.median(d[s], 0); ns[i] = np.clip(1.2 * np.median(np.abs(d[s] - nd[i])) * 1.48, 1.0, 2.5)
            else: nd[i] = (-1.1, -1.5); ns[i] = 2.5
        post = [soft(pict[i] + par[i] - np.log1p(((XX - nd[i, 0]) ** 2 + (YY - nd[i, 1]) ** 2) / (2 * ns[i] ** 2)) * 2.0) for i in range(n)]
        d = np.array([pos(p) for p in post]); conf = np.array([mass(p, a) for p, a in zip(post, d)])
    out = []
    for i, b in enumerate(ids):
        e, c = pos(E[i]), pos(C[i]); near_e = E[i][np.hypot(XX - d[i, 0], YY - d[i, 1]) <= 0.6].max(); near_c = C[i][np.hypot(XX - d[i, 0], YY - d[i, 1]) <= 0.6].max()
        out.append({"id": b, "x": round(float(xy[i, 0]), 1), "y": round(float(xy[i, 1]), 1), "area": round(poly[i].area), "h": B[b].get("h"), "d": np.round(d[i], 2).tolist(), "p": round(float(conf[i]), 3), "d_edge": np.round(e, 2).tolist(), "d_colour": np.round(c, 2).tolist(),
                    "ze": round(float(near_e), 2), "zemax": round(float(E[i].max()), 2), "zc": round(float(near_c), 2), "zcmax": round(float(C[i].max()), 2), "neigh": np.round(nd[i], 2).tolist(), "n_neigh": int(nc[i]), "border": bool(np.abs(d[i]).max() > 7.6)})
    json.dump({"weights": [we, wc], "buildings": out}, open(D + "/raw/building_fit2.json", "w")); p = np.array([o["p"] for o in out]); print("weights", we, wc, "|", n, "buildings; p>.8:", (p > .8).sum(), "p>.6:", (p > .6).sum())

if __name__ == "__main__":
    os.makedirs(MD, exist_ok=True)
    if "combine" not in sys.argv:
        with Pool(2) as pool: r = pool.map(maps, game()["buildings"], chunksize=16)
        print(sum(v is not None for v in r), "buildings with imagery")
    combine()
