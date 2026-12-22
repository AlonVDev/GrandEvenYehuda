#!/usr/bin/env python3
"""Shared helpers for the alignment measurements (road_fit.py, building_fit2.py, align_review.py). Reads only cached tiles and game data; no network.
Everything is in the game's local metres (x east, y north). The aerial sits about (-0.25, -0.24) m from the parcels; it is NOT corrected here (see `image_vs_parcels`)."""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw
from pyproj import Transformer
from shapely import wkt
from shapely.ops import transform
D = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
sys.path.insert(0, D + "/scripts")
import roof_from_aerial as R
import tilelib as L
MPP = R.MPP; LUM = np.array([0.299, 0.587, 0.114])
CAR = {"primary", "primary_link", "secondary", "secondary_link", "tertiary", "tertiary_link", "unclassified", "residential", "living_street", "service", "trunk", "trunk_link"}
_t = {}
def tile(x, y):
    if (x, y) not in _t:
        if len(_t) > 900: _t.clear()
        p = f"{R.ORTHO}/{R.LAYER}/{R.Z}/{x}/{y}.jpg"
        try: _t[(x, y)] = np.asarray(Image.open(p).convert("RGB")) if os.path.exists(p) else None
        except Exception: _t[(x, y)] = None      # a tile still being written
    return _t[(x, y)]

def to_px(xy):
    xy = np.asarray(xy, float); lon, lat = R.loc2ll.transform(xy[..., 0].ravel(), xy[..., 1].ravel()); X, Y = R.px(np.array(lon), np.array(lat))
    return np.stack([X.reshape(xy.shape[:-1]), Y.reshape(xy.shape[:-1])], -1)

def fast_px(xy):
    """to_px through a quadratic fitted on the bounding box (error < 0.02 px over 1 km)"""
    lo, hi = xy.min(0), xy.max(0); c, h = (lo + hi) / 2, np.maximum((hi - lo) / 2, 1.0); g = np.linspace(-1, 1, 5); gx, gy = [v.ravel() for v in np.meshgrid(g, g)]
    B = lambda u, v: np.stack([np.ones_like(u), u, v, u * u, u * v, v * v], 1)
    K = np.linalg.lstsq(B(gx, gy), to_px(np.stack([c[0] + gx * h[0], c[1] + gy * h[1]], 1)), rcond=None)[0]; q = (xy - c) / h; return B(q[:, 0], q[:, 1]) @ K

def sample(xy):
    """RGB (0..1, bilinear) and covered mask at local points of any shape (..., 2)"""
    xy = np.asarray(xy, float); sh = xy.shape[:-1]; xy = xy.reshape(-1, 2); out = np.zeros((len(xy), 3), np.float32); ok = np.zeros(len(xy), bool)
    for i in range(0, len(xy), 60000):
        P = fast_px(xy[i:i + 60000]) - 0.5; x0 = np.floor(P).astype(int); f = (P - x0).astype(np.float32); T0 = x0.min(0) // 256; T1 = (x0.max(0) + 1) // 256; n = T1 - T0 + 1
        M = np.zeros((n[1] * 256, n[0] * 256, 3), np.uint8); C = np.zeros((n[1], n[0]), bool)
        for tx in range(n[0]):
            for ty in range(n[1]):
                im = tile(int(T0[0] + tx), int(T0[1] + ty))
                if im is not None: M[ty * 256:ty * 256 + 256, tx * 256:tx * 256 + 256] = im; C[ty, tx] = True
        q = x0 - T0 * 256; X, Y = q.T; o = 0; k = np.ones(len(q), bool)
        for dx in (0, 1):
            for dy in (0, 1):
                w = (f[:, 0] if dx else 1 - f[:, 0]) * (f[:, 1] if dy else 1 - f[:, 1]); o = o + w[:, None] * M[Y + dy, X + dx]; k &= C[(Y + dy) // 256, (X + dx) // 256]
        out[i:i + 60000] = o / 255; ok[i:i + 60000] = k
    return out.reshape(*sh, 3), ok.reshape(sh)

def crop(cx, cy, half, scale=8):
    """north-up picture round a local point; scale = pixels per metre. Returns PIL image, fn local->pixel, covered share"""
    n = int(2 * half * scale); g = (np.arange(n) + 0.5) / scale
    xx, yy = np.meshgrid(cx - half + g, cy + half - g); rgb, ok = sample(np.stack([xx, yy], -1))
    return Image.fromarray((rgb * 255).astype(np.uint8)), (lambda xy: [((p[0] - cx + half) * scale, (cy + half - p[1]) * scale) for p in xy]), float(ok.mean())

def parcels(kind="parcel_all"):
    i2l = Transformer.from_crs("EPSG:2039", R.TM, always_xy=True); out = []
    for v in json.load(open(D + "/raw/govmap/api/identify_all.json"))["entities"][kind].values():
        if v["geom"]: out.append((transform(lambda x, y, z=None: i2l.transform(x, y), wkt.loads(v["geom"])).buffer(0), v["fields"]))
    return out

def game():
    """the ORIGINAL geometry (data/base, frozen before the map correction), dict layer -> list. All moves are measured from it, never from the corrected tiles"""
    import basemap as BM
    if BM.exists(): return BM.game()
    out = {}
    for T in L.load_tiles(L.load_index()).values():
        for k, v in T.items():
            if isinstance(v, list): out.setdefault(k, []).extend(v)
    return out
