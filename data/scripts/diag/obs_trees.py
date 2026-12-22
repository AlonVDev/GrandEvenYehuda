#!/usr/bin/env python3
"""Tree crowns from the cached aerial: automatic pre-pass over every 40 m cell that has imagery. No network; at most 2 processes; a finished cell is cached in review/observed-trees/ so a
re-run after more tiles arrive only does the new cells. Output review/observed-trees/<cell>.json = [[x, y, crown_diameter_m, type]] (aerial frame). obs_trees_build.py merges it with the
corrections by eye. Method: textured green/olive pixels (lawns are smooth, so they drop out), peaks of the distance to the mask edge and of crown brightness, one crown per peak."""
import glob, json, math, os, sys
from multiprocessing import Pool
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from matplotlib.colors import rgb_to_hsv
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import obs_common as O
CELL, M, RES = 40.0, 6.0, 0.25; OUT = O.L.D + "/review/observed-trees"

# logistic filter fitted on 92 detections of five areas judged by eye (greenness, hue and crown size carry it; shadow to the NE helps)
W = [0.396, 1.127, 1.41, 0.042, 0.222, 0.276, 0.379, -0.061, 0.647, 0.014]
MU = [0.6606, 0.1099, 0.2482, 0.1803, 0.117, 0.3212, 0.3586, 5.1375, 0.172]
SD = [0.2808, 0.0648, 0.2222, 0.2274, 0.0434, 0.0809, 0.0948, 2.1116, 0.0474]
def keep_score(ex, hsv, lum, XX, YY, x, y, d):
    R = d / 2; h = int((R + 2.5) / 0.125); n = ex.shape[0]
    j = int((x - XX[0, 0]) / 0.125); i = int((YY[0, 0] - y) / 0.125)
    s = (slice(max(i - h, 0), min(i + h, n)), slice(max(j - h, 0), min(j + h, n)))
    ex, hsv, lum, dx, dy = ex[s], hsv[s], lum[s], XX[s] - x, YY[s] - y
    rr = np.hypot(dx, dy); ang = np.degrees(np.arctan2(dy, dx)); core = rr <= min(R, 2.0)
    ring = (rr > 0.6 * R) & (rr < R + 2.0); ne = ring & (ang > 5) & (ang < 85); sw = ring & (ang > -175) & (ang < -95)
    f = [(ex[core] > 0.06).mean(), np.median(ex[core]), (lum[ne] < 0.22).mean() if ne.any() else 0, (lum[sw] < 0.22).mean() if sw.any() else 0,
         lum[core].std(), np.median(lum[core]), np.median(hsv[..., 1][core]), d, hsv[..., 0][core].mean()]
    z = W[0] + sum(w * (v - m) / sd for w, v, m, sd in zip(W[1:], f, MU, SD))
    return 1 / (1 + math.exp(-float(z)))

def detect(c):
    cx, cy = c; x0, y0 = cx * CELL - M, cy * CELL - M; side = CELL + 2 * M; n = int(side / RES)
    im, cov = O.crop(x0, y0, x0 + side, y0 + side, n)
    if cov < 0.6: return None
    a = np.asarray(im, np.float32) / 255; r, g, b = a[..., 0], a[..., 1], a[..., 2]; hsv = rgb_to_hsv(a); lum = a @ np.array([.299, .587, .114], np.float32)
    exg = (2 * g - r - b) / (r + g + b + 1e-3)
    green = (exg > 0.035) | ((hsv[..., 0] > 0.17) & (hsv[..., 0] < 0.47) & (hsv[..., 1] > 0.10))
    olive = (hsv[..., 0] > 0.11) & (hsv[..., 0] <= 0.17) & (hsv[..., 1] > 0.10) & (hsv[..., 2] < 0.62) & (g >= r * 0.96)
    mean = ndi.uniform_filter(lum, 5); std = np.sqrt(np.maximum(ndi.uniform_filter(lum * lum, 5) - mean * mean, 0))
    m = (green | olive) & (ndi.uniform_filter(std, 5) > 0.045) & (lum > 0.06)
    m = ndi.binary_opening(ndi.binary_closing(m, iterations=2), structure=np.ones((3, 3)), iterations=1); m = ndi.binary_fill_holes(m)
    if not m.any(): return []
    D = ndi.distance_transform_edt(m) * RES
    score = ndi.gaussian_filter(D, 2) + 2.0 * ndi.gaussian_filter(lum * m, 4)
    peaks = np.argwhere((score == ndi.maximum_filter(score, 7)) & m & (D >= 0.5))
    fine = int(side / 0.125); imf, _ = O.crop(x0, y0, x0 + side, y0 + side, fine); af = np.asarray(imf, np.float32) / 255
    ex = (2 * af[..., 1] - af[..., 0] - af[..., 2]) / (af.sum(2) + 1e-3); hf = rgb_to_hsv(af); lf = af @ np.array([.299, .587, .114], np.float32)
    yf, xf = np.mgrid[0:fine, 0:fine]; XX = x0 + (xf + .5) * 0.125; YY = y0 + side - (yf + .5) * 0.125
    kept = []
    for i, j in sorted(peaks.tolist(), key=lambda p: -score[p[0], p[1]]):
        rad = max(float(ndi.map_coordinates(D, [[i], [j]], order=0)[0]), 0.8)
        if all((i - p) ** 2 + (j - q) ** 2 > (max(1.9, 0.95 * max(rad, s)) / RES) ** 2 for p, q, s in kept): kept.append((i, j, rad))
    if not kept: return []
    ii_, jj_ = np.mgrid[0:n, 0:n]; seeds = np.zeros(m.shape, int)
    for k, (i, j, _) in enumerate(kept): seeds[i, j] = k + 1
    dist, (ii, jj) = ndi.distance_transform_edt(seeds == 0, return_indices=True)
    lab = np.where(m & (dist * RES < 6.0), seeds[ii, jj], 0); out = []
    for k, (i, j, rad) in enumerate(kept):
        sel = lab == k + 1; area = sel.sum() * RES * RES
        if area < 3.5: continue
        x, y = x0 + (j + .5) * RES, y0 + side - (i + .5) * RES
        if not (cx * CELL <= x < (cx + 1) * CELL and cy * CELL <= y < (cy + 1) * CELL): continue
        d = 2 * math.sqrt(area / math.pi); d1 = round(d, 1)
        if keep_score(ex, hf, lf, XX, YY, x, y, d1) < 0.45: continue      # walls, cars, dry scrub and roof clutter
        sat, val = float(np.median(hsv[..., 1][sel])), float(np.median(hsv[..., 2][sel]))
        typ = "olive_grey" if sat < 0.22 and val > 0.33 else ("broadleaf" if d >= 3.0 else "unsure")
        out.append([round(x, 1), round(y, 1), round(d, 1), typ])
    return out

def run(c):
    p = f"{OUT}/c{c[0]}_{c[1]}.json"
    if os.path.exists(p): return 0
    r = detect(c)
    if r is None: return 0
    json.dump(r, open(p, "w")); return 1

def covered_cells():
    cells = set()
    for f in glob.glob(f"{O.R.ORTHO}/{O.R.LAYER}/{O.R.Z}/*/*.jpg"):
        x, y = int(f.split("/")[-2]), int(f.split("/")[-1][:-4]); n = 2 ** O.R.Z
        for dx in (0, 1):
            for dy in (0, 1):
                lon = (x + dx) / n * 360 - 180; lat = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * (y + dy) / n))))
                X, Y = O.R.ll2loc.transform(lon, lat); cells.add((math.floor(X / CELL), math.floor(Y / CELL)))
    return sorted(cells)

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True); cells = covered_cells()
    with Pool(2) as p: print(sum(p.map(run, cells, chunksize=4)), "cells done now of", len(cells))
