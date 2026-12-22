"""Shared helpers of the observation scripts (obs_*.py). Read-only on the game data, no network. Coordinates: the local frame AS SEEN on the aerial = tile georeferencing only, no shift.
The game's current geometry plus SHIFT (-0.25 E, -0.24 N; -0.75, -1.25 before the map correction) lands on the image (roof_from_aerial.SHIFT), so game frame = aerial frame - SHIFT."""
import glob, json, math, os, sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)) + "/..")
import roof_from_aerial as R
import tilelib as L
OBS = L.D + "/observed"; SHEETS = L.D + "/review/observed-sheets"; os.makedirs(SHEETS, exist_ok=True)
CAR = {"motorway", "motorway_link", "trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link", "tertiary", "tertiary_link", "unclassified", "residential", "living_street", "service", "construction"}
MAIN = {"trunk", "primary", "secondary", "tertiary", "trunk_link", "primary_link", "secondary_link", "tertiary_link"}

def loc_px(x, y):
    """local (aerial frame) -> global pixel at zoom 20"""
    lon, lat = R.loc2ll.transform(x, y); return R.px(np.array(lon), np.array(lat))

def has(tx, ty): return os.path.exists(f"{R.ORTHO}/{R.LAYER}/{R.Z}/{tx}/{ty}.jpg")

def crop(x0, y0, x1, y1, size=None):
    """north-up RGB crop of the local box, plus the share of it that has imagery"""
    X0, Y1 = loc_px(x0, y0); X1, Y0 = loc_px(x1, y1); a, b, c, d = (int(round(float(v))) for v in (X0, Y0, X1, Y1))
    img = np.zeros((d - b, c - a, 3), np.uint8); cov = 0
    for tx in range(a // 256, (c - 1) // 256 + 1):
        for ty in range(b // 256, (d - 1) // 256 + 1):
            t = R.tile_img(tx, ty)
            if t is None: continue
            ax, ay = max(a, tx * 256), max(b, ty * 256); bx, by = min(c, (tx + 1) * 256), min(d, (ty + 1) * 256)
            img[ay - b:by - b, ax - a:bx - a] = t[ay - ty * 256:by - ty * 256, ax - tx * 256:bx - tx * 256]; cov += (bx - ax) * (by - ay)
    im = Image.fromarray(img)
    if size: im = im.resize((size, size), Image.LANCZOS)
    return im, cov / ((c - a) * (d - b))

def roads(kinds=CAR):
    out = []
    for f in sorted(glob.glob(L.CH + "/c_*.json")):
        out += [r for r in json.load(open(f))["roads"] if r["kind"] in kinds]
    return out
