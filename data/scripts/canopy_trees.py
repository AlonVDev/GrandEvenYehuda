"""Turn canopy polygons (local meters) into individual trees [x, y, radius]. Deterministic: no random numbers.
Rule: polygon area A. n = max(1, round(A / (pi * R0^2))) with R0 = 3.5 m typical crown; n points by Lloyd k-means on a 1 m grid
inside the polygon, farthest-point initialisation starting from the grid point closest to the centroid. radius = sqrt(A/n/pi) clamped to [1.0, 7.0]."""
import json, math, numpy as np, shapely
from shapely.geometry import Polygon
R0, MIN_AREA = 3.5, 3.0
def signed(r): a = np.array(r); return 0.5 * np.sum(a[:-1, 0] * a[1:, 1] - a[1:, 0] * a[:-1, 1])
def load_polys(path):
    out = []
    for rings in json.load(open(path)):
        outers = [r for r in rings if len(r) >= 4 and signed(r) < 0]  # ESRI: outer rings clockwise
        holes = [r for r in rings if len(r) >= 4 and signed(r) >= 0]
        for o in outers:
            try:
                p = Polygon(o)
                if not p.is_valid: p = p.buffer(0)
                hs = [Polygon(h) for h in holes if p.contains(Polygon(h).representative_point())]
                for h in hs: p = p.difference(h)
                out.append(p)
            except Exception: pass
    return out
def split(poly):
    A = poly.area
    if A < MIN_AREA: return []
    n = max(1, round(A / (math.pi * R0 * R0)))
    r = min(7.0, max(1.0, math.sqrt(A / n / math.pi)))
    if n == 1:
        c = poly.representative_point() if not poly.contains(poly.centroid) else poly.centroid
        return [(c.x, c.y, r)]
    minx, miny, maxx, maxy = poly.bounds
    gx, gy = np.meshgrid(np.arange(math.floor(minx), math.ceil(maxx) + 1) + 0.5, np.arange(math.floor(miny), math.ceil(maxy) + 1) + 0.5)
    pts = np.c_[gx.ravel(), gy.ravel()]; pts = pts[shapely.contains_xy(poly, pts[:, 0], pts[:, 1])]
    if len(pts) < n:
        c = poly.representative_point(); return [(c.x, c.y, r)]
    c0 = np.array([poly.centroid.x, poly.centroid.y]); cen = [pts[np.argmin(((pts - c0) ** 2).sum(1))]]
    while len(cen) < n:
        d = np.min([((pts - c) ** 2).sum(1) for c in cen], axis=0); cen.append(pts[np.argmax(d)])
    cen = np.array(cen)
    for _ in range(12):
        lab = np.argmin(((pts[:, None, :] - cen[None]) ** 2).sum(2), axis=1)
        new = np.array([pts[lab == k].mean(0) if np.any(lab == k) else cen[k] for k in range(n)])
        if np.allclose(new, cen, atol=0.05): break
        cen = new
    return [(float(x), float(y), r) for x, y in cen]
def build(path):
    trees = []
    for p in load_polys(path): trees += split(p)
    return trees
