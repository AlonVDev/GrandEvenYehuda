#!/usr/bin/env python3
"""Fit of building outlines, parcel lines and road edges to the cached 2026 orthophoto (no network). Writes raw/outline_fit.json (working file); outline_offsets_report.py turns it into outline-offsets.json.
Offset (dx, dy) = metres (east, north) to ADD to our local geometry so that it lands on the image edge."""
import glob, json, math, os, sys
import numpy as np
from multiprocessing import Pool
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from scipy.signal import fftconvolve
from shapely import wkt
from shapely.geometry import LineString, Polygon, box
from shapely.ops import transform, unary_union
from shapely.strtree import STRtree
D = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
sys.path.insert(0, D + "/scripts")
import roof_from_aerial as R
import tilelib as L
FROM = (-0.75, -1.25)      # where the search starts (relative to the original outlines); not the aerial offset of roof_from_aerial.SHIFT
from pyproj import Transformer
NB = 8; LUM = np.array([0.299, 0.587, 0.114])

def local_to_px(xy):
    lon, lat = R.loc2ll.transform(xy[:, 0], xy[:, 1]); X, Y = R.px(np.array(lon), np.array(lat)); return np.stack([X, Y], 1)

def crop_px(x0, y0, w, h):
    """global-pixel window -> RGB, covered mask"""
    img = np.zeros((h, w, 3), np.uint8); cov = np.zeros((h, w), bool)
    for tx in range(x0 // 256, (x0 + w - 1) // 256 + 1):
        for ty in range(y0 // 256, (y0 + h - 1) // 256 + 1):
            t = R.tile_img(tx, ty)
            if t is None: continue
            ax, ay = max(x0, tx * 256), max(y0, ty * 256); bx, by = min(x0 + w, (tx + 1) * 256), min(y0 + h, (ty + 1) * 256)
            img[ay - y0:by - y0, ax - x0:bx - x0] = t[ay - ty * 256:by - ty * 256, ax - tx * 256:bx - tx * 256]; cov[ay - y0:by - y0, ax - x0:bx - x0] = True
    return img, cov

def edge_images(img):
    g = np.maximum(img.astype(np.float32) @ LUM.astype(np.float32) / 255, 0.22)   # floor the shadows so edges inside shade do not count
    g = ndi.gaussian_filter(g, 1.0); gx, gy = ndi.sobel(g, 1), ndi.sobel(g, 0)
    E = []
    for k in range(NB):
        a = math.pi * k / NB; e = np.abs(gx * math.cos(a) + gy * math.sin(a)); E.append(np.minimum(e, 0.9))
    return E

def templates(lines_px, shape):
    """lines in crop pixels -> one point-count template per normal-direction bin"""
    T = [np.zeros(shape, np.float32) for _ in range(NB)]; n = 0
    for ln in lines_px:
        for p, q in zip(ln[:-1], ln[1:]):
            d = q - p; l = float(np.hypot(*d))
            if l < 1e-6: continue
            m = max(1, int(l / 2)); pts = p + d * ((np.arange(m) + 0.5) / m)[:, None]
            k = int(round((math.atan2(d[1], d[0]) + math.pi / 2) / (math.pi / NB))) % NB
            ix, iy = np.round(pts[:, 0]).astype(int), np.round(pts[:, 1]).astype(int)
            ok = (ix >= 0) & (iy >= 0) & (ix < shape[1]) & (iy < shape[0]); np.add.at(T[k], (iy[ok], ix[ok]), 1); n += int(ok.sum())
    return T, n

def score_map(E, T, n, M):
    s = 0
    for k in range(NB):
        if T[k].any(): s = s + fftconvolve(E[k], T[k][::-1, ::-1], mode="valid")
    return s / max(n, 1)

def peak(S, M, excl):
    i = np.unravel_index(np.argmax(S), S.shape); v = float(S[i]); yy, xx = np.mgrid[:S.shape[0], :S.shape[1]]
    far = np.hypot(yy - i[0], xx - i[1]) > excl; second = float(S[far].max()); med = float(np.median(S))
    edge = min(i[0], i[1], S.shape[0] - 1 - i[0], S.shape[1] - 1 - i[1]) < 4
    q = (v - med) / max(second - med, 1e-6)
    return (round(float((i[1] - M) * R.MPP), 2), round(float(-(i[0] - M) * R.MPP), 2)), round(q, 3), bool(edge)

def fit_lines(lines_local, M, excl_m=2.0):
    """lines (local metres) fitted to edges within +-M px around the current shift"""
    P = [local_to_px(np.array(l, float) + np.array(FROM)) for l in lines_local]; a = np.concatenate(P)
    x0, y0 = int(a[:, 0].min()) - 3, int(a[:, 1].min()) - 3; w, h = int(a[:, 0].max()) - x0 + 4, int(a[:, 1].max()) - y0 + 4
    img, cov = crop_px(x0 - M, y0 - M, w + 2 * M, h + 2 * M)
    if cov.mean() < 0.97: return None
    T, n = templates([p - (x0, y0) for p in P], (h, w))
    S = score_map(edge_images(img), T, n, M)
    off, q, edge = peak(S, M, excl_m / R.MPP)
    return {"d": [round(off[0] + FROM[0], 2), round(off[1] + FROM[1], 2)], "q": q, "at_border": edge}, img, (x0, y0, w, h)

def fit_building(b):
    M = 64   # +-8 m
    ring = np.array(b["ring"] + [b["ring"][0]], float)
    r = fit_lines([ring], M)
    if r is None: return None
    out, img, (x0, y0, w, h) = r; out["id"] = b["id"]
    # second, independent cue: colour of the inside against a 0.3-2.5 m ring outside
    p = local_to_px(ring + np.array(FROM)) - (x0, y0)
    pad = 24; m = Image.new("L", (w + 2 * pad, h + 2 * pad), 0); ImageDraw.Draw(m).polygon([tuple(v + pad) for v in p], fill=1); m = np.asarray(m, bool)
    inner = ndi.binary_erosion(m, iterations=2); ringm = ndi.binary_dilation(m, iterations=20) & ~ndi.binary_dilation(m, iterations=2)
    inner = inner.astype(np.float32); ringm = ringm.astype(np.float32)
    big = img.astype(np.float32) / 255; big = np.pad(big, ((pad, pad), (pad, pad), (0, 0)), mode="edge")
    diff = 0
    for c in range(3):
        a_ = fftconvolve(big[..., c], inner[::-1, ::-1], "valid") / inner.sum(); o_ = fftconvolve(big[..., c], ringm[::-1, ::-1], "valid") / ringm.sum()
        diff = diff + (a_ - o_) ** 2
    off, q, edge = peak(np.sqrt(np.maximum(diff, 0)), M, 2.0 / R.MPP)
    out["d_region"] = [round(off[0] + FROM[0], 2), round(off[1] + FROM[1], 2)]; out["q_region"] = q
    # shadow: share of dark pixels 0.5-3 m outside the fitted outline, by compass sector (E, NE, N, ...)
    q_ = local_to_px(ring + np.array(out["d"])) - (x0 - M, y0 - M)
    m2 = Image.new("L", (img.shape[1], img.shape[0]), 0); ImageDraw.Draw(m2).polygon([tuple(v) for v in q_], fill=1); m2 = np.asarray(m2, bool)
    dist, ind = ndi.distance_transform_edt(~m2, return_indices=True); sel = (dist > 4) & (dist < 24); yy, xx = np.nonzero(sel)
    ang = np.arctan2(-(yy - ind[0][sel]), xx - ind[1][sel]); sec = np.round(ang / (math.pi / 4)).astype(int) % 8
    dark = (img[sel].astype(float) / 255 @ LUM) < 0.25
    out["dark"] = [round(float(dark[sec == k].mean()), 3) if (sec == k).any() else 0 for k in range(8)]
    c = Polygon(b["ring"]); out.update(x=round(c.centroid.x, 1), y=round(c.centroid.y, 1), area=round(c.area), h=b.get("h"), h_src=b.get("height_src"))
    return out

def fit_block(job):
    key, lines = job
    r = fit_lines(lines, 56, 2.0)
    if r is None: return None
    out = r[0]; out.update(key=key[0], kind=key[1], x=key[2], y=key[3], len=round(sum(LineString(l).length for l in lines))); return out

def block_jobs():
    O = R.O
    i2l = Transformer.from_crs("EPSG:2039", R.TM, always_xy=True)
    Dj = json.load(open(D + "/raw/govmap/api/identify_all.json"))
    par = [transform(lambda x, y, z=None: i2l.transform(x, y), wkt.loads(v["geom"])).boundary for v in Dj["entities"]["parcel_all"].values() if v["geom"]]
    import basemap as BM; tiles = {0: BM.game()}
    CAR = {"primary", "secondary", "tertiary", "unclassified", "residential", "living_street", "secondary_link", "tertiary_link", "primary_link"}
    asph = unary_union([L.asphalt(r) for T in tiles.values() for r in T["roads"] if r["kind"] in CAR and not r.get("tunnel") and not r.get("bridge")]).boundary
    lines = {"parcel": unary_union(par), "road": asph}
    B = [b for T in tiles.values() for b in T["buildings"]]
    cells = sorted({(int(b["ring"][0][0] // 128), int(b["ring"][0][1] // 128)) for b in B})
    jobs = []
    for kind, g in lines.items():
        parts = list(getattr(g, "geoms", [g])); tree = STRtree(parts)
        for cx, cy in cells:
            cell = box(cx * 128, cy * 128, cx * 128 + 128, cy * 128 + 128); ls = []
            for i in tree.query(cell):
                it = parts[i].intersection(cell)
                ls += [np.array(s.coords).tolist() for s in getattr(it, "geoms", [it]) if s.geom_type in ("LineString", "LinearRing") and s.length > 2]
            if sum(LineString(l).length for l in ls) > 120: jobs.append(((f"{cx}_{cy}", kind, cx * 128 + 64, cy * 128 + 64), ls))
    return jobs, B

if __name__ == "__main__":
    jobs, B = block_jobs()
    with Pool(4) as p:
        fb = [r for r in p.map(fit_building, B, chunksize=20) if r]
        bl = [r for r in p.map(fit_block, jobs, chunksize=2) if r]
    json.dump({"buildings": fb, "blocks": bl}, open(D + "/raw/outline_fit.json", "w"))
    print(len(B), "buildings,", len(fb), "with imagery;", len(bl), "blocks")
