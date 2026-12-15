#!/usr/bin/env python3
"""Mosaic cached GovMap orthophoto tiles (raw/govmap/cache, tiles named by the viewer's URL) for a local-metre box, estimate the shift against our footprints, and render a
review picture. Dev tool, reads only the local cache (no network). Usage: govmap_mosaic.py x0 y0 x1 y1 [--layer orto2026me] [--z 20] [--out data/review/govmap-pilot-overlay.png]
Alignment: for shifts of -6..+6 m (0.5 m steps) the mean image gradient along all footprint edges is computed; the shift with the highest mean is the estimate."""
import json, math, os, re, sys
import numpy as np
from PIL import Image
from pyproj import Transformer
D = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
a = sys.argv[1:]; box = [float(v) for v in a[:4]]; opt = lambda k, d: a[a.index(k) + 1] if k in a else d
LAYER, Z, OUT = opt("--layer", "orto2026me"), int(opt("--z", "20")), opt("--out", D + "/review/govmap-pilot-overlay.png")
O = json.load(open(D + "/config/params.json"))["origin"]
loc2ll = Transformer.from_crs(f"+proj=tmerc +lat_0={O['lat']} +lon_0={O['lon']} +k=1 +x_0=0 +y_0=0 +datum=WGS84 +units=m", "EPSG:4326", always_xy=True)
def px(lon, lat):
    n = 2 ** Z * 256; return (np.asarray(lon) + 180) / 360 * n, (1 - np.arcsinh(np.tan(np.radians(lat))) / np.pi) / 2 * n
(lo1, la1), (lo2, la2) = loc2ll.transform(box[0], box[1]), loc2ll.transform(box[2], box[3])
(xa, yb), (xb, ya) = px(lo1, la1), px(lo2, la2)           # pixel box (y down): ya = north edge
tx0, tx1, ty0, ty1 = int(xa // 256), int(xb // 256), int(ya // 256), int(yb // 256)
idx = json.load(open(D + "/raw/govmap/cache/index.json")); have = {}
for u, c in idx.items():
    m = re.search(rf"/tms/{LAYER}/{Z}/(\d+)/(\d+)\.jpg", u)
    if m and c["status"] == 200: have[(int(m.group(1)), int(m.group(2)))] = D + "/raw/govmap/cache/" + c["file"]
W, H = (tx1 - tx0 + 1) * 256, (ty1 - ty0 + 1) * 256; mos = Image.new("RGB", (W, H), (255, 0, 255)); miss = 0
for x in range(tx0, tx1 + 1):
    for y in range(ty0, ty1 + 1):
        if (x, y) in have: mos.paste(Image.open(have[(x, y)]).convert("RGB"), ((x - tx0) * 256, (y - ty0) * 256))
        else: miss += 1
print(f"tiles x {tx0}-{tx1} y {ty0}-{ty1}: {(tx1-tx0+1)*(ty1-ty0+1)} needed, {miss} missing; mosaic {W}x{H}px")
mos.save(D + "/raw/govmap/mosaic_pilot.png")
mpp = 2 * math.pi * 6378137 * math.cos(math.radians(la1)) / (2 ** Z * 256)
print(f"{mpp:.3f} m per pixel at this latitude")
# footprints
idxj = json.load(open(D + "/chunks/index.json")); rings = []
for e in idxj["tiles"]:
    if e["ix"] * 256 > box[2] + 50 or (e["ix"] + 1) * 256 < box[0] - 50 or e["iy"] * 256 > box[3] + 50 or (e["iy"] + 1) * 256 < box[1] - 50: continue
    for b in json.load(open(f"{D}/chunks/{e['file']}"))["buildings"]:
        c = np.mean(b["ring"], axis=0)
        if box[0] <= c[0] <= box[2] and box[1] <= c[1] <= box[3]: rings.append(np.array(b["ring"]))
def to_px(r, sx=0.0, sy=0.0):
    lon, lat = loc2ll.transform(r[:, 0] + sx, r[:, 1] + sy); X, Y = px(np.array(lon), np.array(lat)); return X - tx0 * 256, Y - ty0 * 256
g = np.asarray(mos.convert("L"), dtype=float); gy, gx = np.gradient(g); gm = np.hypot(gx, gy)
from scipy.ndimage import map_coordinates
def score(sx, sy):
    tot = n = 0
    for r in rings:
        X, Y = to_px(r, sx, sy); X = np.append(X, X[0]); Y = np.append(Y, Y[0])
        for i in range(len(X) - 1):
            L = int(math.hypot(X[i + 1] - X[i], Y[i + 1] - Y[i])) + 1; t = np.linspace(0, 1, L)
            xs, ys = X[i] + (X[i + 1] - X[i]) * t, Y[i] + (Y[i + 1] - Y[i]) * t
            ok = (xs > 3) & (xs < W - 4) & (ys > 3) & (ys < H - 4)
            if ok.any(): v = map_coordinates(gm, [ys[ok], xs[ok]], order=1); tot += v.sum(); n += v.size
    return tot / max(n, 1)
best = max(((score(sx, sy), sx, sy) for sx in np.arange(-6, 6.1, 1.0) for sy in np.arange(-6, 6.1, 1.0)))
fine = max(((score(sx, sy), sx, sy) for sx in np.arange(best[1] - 1, best[1] + 1.1, 0.25) for sy in np.arange(best[2] - 1, best[2] + 1.1, 0.25)))
print(f"mean edge gradient: at 0,0 {score(0, 0):.2f}; best {fine[0]:.2f} at shift east {fine[1]:+.2f} m, north {fine[2]:+.2f} m (footprints moved by this shift fit the image)")
import matplotlib; matplotlib.use("Agg"); import matplotlib.pyplot as plt
fig, axs = plt.subplots(1, 2, figsize=(20, 10), dpi=100)
for ax, (sx, sy, ttl) in zip(axs, [(0, 0, "our footprints as they are"), (fine[1], fine[2], f"footprints shifted {fine[1]:+.2f} E, {fine[2]:+.2f} N m")]):
    ax.imshow(mos)
    for r in rings: X, Y = to_px(r, sx, sy); ax.plot(np.append(X, X[0]), np.append(Y, Y[0]), color="#ff1744", lw=1.1)
    ax.set_xlim(max(0, xa - tx0 * 256), min(W, xb - tx0 * 256)); ax.set_ylim(min(H, yb - ty0 * 256), max(0, ya - ty0 * 256)); ax.set_title(ttl); ax.axis("off")
fig.suptitle(f"GovMap orthophoto ({LAYER}, z{Z}, {mpp:.2f} m/px), Survey of Israel; pilot area; red = our OSM footprints")
fig.savefig(OUT, bbox_inches="tight"); print(OUT)
