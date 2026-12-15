#!/usr/bin/env python3
"""Roof details from the cached GovMap orthophoto (Survey of Israel, 2026-11-11, zoom 20, ~0.126 m/px) for the PILOT area only. Re-runnable; reads only the local cache
(raw/govmap/cache), never the network. Buildings without full imagery coverage are skipped. Raw imagery stays in raw/ (gitignored); only derived values are stored.
Per building (centroid inside the pilot box; footprint moved by the measured shift (-0.75 E, -1.25 N) m so it fits the image; roof = footprint eroded 0.5 m; shadow, vegetation
and panel pixels dropped) the tile building gets `aerial: {src: "govmap", year: 2026, form: flat|hipped|gable|unknown, form_conf, color, roof_material, parapet, parapet_conf,
 pv_pct (share of the roof that is dark-blue solar panels), pv_blobs, heater_candidates, ac_candidates, extension (share of the 0.5-2 m ring outside the footprint that looks like the
 same roof), over_vegetation (share of the footprint that is green), conf}`.
It becomes the building's look (roof, roof_color, roof_material, `roof_src: "govmap"`, `roof_conf`) only if conf >= 0.6 and the building has no photo, osm or spec roof (those stay
above GovMap). Form: red-tile pixels on >= 50% of the roof -> pitched clay tile; hipped vs gable from the brightness difference between the two halves along the long axis
(gable: the same difference along the whole ridge; hipped: it fades at both ends); else flat (concrete or bitumen by brightness), parapet if the 0.15-0.55 m edge band differs in
brightness from the interior. Red-tile blobs of 25 m2 or more with no footprint within 1.5 m go to reports/aerial_missing_candidates.csv (a list, nothing is added).
A heuristic with a confidence, not a survey; low-confidence cases go to the surveyor."""
import csv, glob, json, math, os, re, sys
import numpy as np
from matplotlib.colors import rgb_to_hsv
from PIL import Image, ImageDraw
from pyproj import Transformer
from scipy import ndimage as ndi
from shapely.affinity import translate
from shapely.geometry import Polygon
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tilelib as L

BOX = (700.0, 45.0, 1000.0, 345.0); Z = 20; LAYER = "orto2026me"; SHIFT = (-0.75, -1.25)
O = json.load(open(L.D + "/config/params.json"))["origin"]
TM = f"+proj=tmerc +lat_0={O['lat']} +lon_0={O['lon']} +k=1 +x_0=0 +y_0=0 +datum=WGS84 +units=m"
loc2ll = Transformer.from_crs(TM, "EPSG:4326", always_xy=True); ll2loc = Transformer.from_crs("EPSG:4326", TM, always_xy=True)
def px(lon, lat): n = 2 ** Z * 256; return (np.asarray(lon) + 180) / 360 * n, (1 - np.arcsinh(np.tan(np.radians(lat))) / np.pi) / 2 * n
MPP = 2 * math.pi * 6378137 * math.cos(math.radians(32.27)) / (2 ** Z * 256)
SPEC = {os.path.basename(f)[:-5] for f in glob.glob(L.D + "/specs/*.json")}
LUM = np.array([0.299, 0.587, 0.114])

def load_mosaic():
    (lo1, la1), (lo2, la2) = loc2ll.transform(BOX[0], BOX[1]), loc2ll.transform(BOX[2], BOX[3])
    (xa, yb), (xb, ya) = px(lo1, la1), px(lo2, la2); tx0, tx1, ty0, ty1 = int(xa // 256), int(xb // 256), int(ya // 256), int(yb // 256)
    idxp = L.D + "/raw/govmap/cache/index.json"
    if not os.path.exists(idxp): return None
    idx = json.load(open(idxp)); have = {}
    for u, c in idx.items():
        m = re.search(rf"/tms/{LAYER}/{Z}/(\d+)/(\d+)\.jpg", u)
        if m and c["status"] == 200 and os.path.exists(L.D + "/raw/govmap/cache/" + c["file"]): have[(int(m.group(1)), int(m.group(2)))] = L.D + "/raw/govmap/cache/" + c["file"]
    W, H = (tx1 - tx0 + 1) * 256, (ty1 - ty0 + 1) * 256; img = np.zeros((H, W, 3), np.uint8); cov = np.zeros((H, W), bool)
    for x in range(tx0, tx1 + 1):
        for y in range(ty0, ty1 + 1):
            if (x, y) in have:
                sl = (slice((y - ty0) * 256, (y - ty0 + 1) * 256), slice((x - tx0) * 256, (x - tx0 + 1) * 256)); img[sl] = np.asarray(Image.open(have[(x, y)]).convert("RGB")); cov[sl] = True
    return img, cov, tx0, ty0

def poly_px(poly, tx0, ty0):
    lon, lat = loc2ll.transform(*np.array(poly.exterior.coords).T); X, Y = px(np.array(lon), np.array(lat)); return list(zip(X - tx0 * 256, Y - ty0 * 256))
def mask_of(poly, tx0, ty0, shape):
    m = Image.new("L", (shape[1], shape[0]), 0); ImageDraw.Draw(m).polygon(poly_px(poly, tx0, ty0), fill=1); return np.asarray(m, bool)

def analyse(poly, img, cov, tx0, ty0):
    fp = translate(poly, *SHIFT); full = mask_of(fp, tx0, ty0, cov.shape)
    if full.sum() < 40 or not cov[full].all(): return None
    it = max(1, int(0.5 / MPP)); inner = ndi.binary_erosion(full, iterations=it)
    if inner.sum() < 30: inner = full
    rgb = img[inner].astype(float) / 255; hsv = rgb_to_hsv(rgb); lum = rgb @ LUM
    veg = (rgb[:, 1] > rgb[:, 0] + 0.03) & (rgb[:, 1] > rgb[:, 2] + 0.03); shadow = lum < 0.16
    pv = (hsv[:, 0] > 0.50) & (hsv[:, 0] < 0.72) & (hsv[:, 2] < 0.45) & (hsv[:, 1] > 0.18)
    red = ((hsv[:, 0] < 0.12) | (hsv[:, 0] > 0.96)) & (hsv[:, 1] > 0.22) & (hsv[:, 2] > 0.25)
    ok = ~veg & ~shadow & ~pv
    out = {"src": "govmap", "year": 2026, "px": int(len(lum)), "over_vegetation": round(float(veg.mean()), 2)}
    if ok.sum() < 20: out.update(form="unknown", form_conf=0.0, conf=0.0); return out
    red_share = float((red & ok).sum() / ok.sum()); med = np.median(rgb[ok], axis=0)
    out["color"] = "#%02X%02X%02X" % tuple(int(round(v * 255)) for v in med)
    sub = np.zeros(cov.shape, bool); sub[inner] = pv; lab, nb = ndi.label(sub)
    out["pv_pct"] = round(float(pv.mean()), 2); out["pv_blobs"] = int(sum(1 for i in range(1, nb + 1) if (lab == i).sum() * MPP * MPP >= 0.8))
    bright = np.zeros(cov.shape, bool); bright[inner] = (lum > np.median(lum[ok]) + 0.18) & (hsv[:, 1] < 0.18) & ~pv
    lab2, nb2 = ndi.label(bright); heaters = ac = 0
    for i in range(1, nb2 + 1):
        a_ = (lab2 == i).sum() * MPP * MPP
        if 0.35 <= a_ <= 1.6: heaters += 1
        elif 0.15 <= a_ < 0.35: ac += 1
    out["heater_candidates"] = heaters; out["ac_candidates"] = ac
    ys, xs = np.nonzero(full); mrr = np.array(Polygon(poly_px(fp, tx0, ty0)).minimum_rotated_rectangle.exterior.coords)[:4]
    e = [np.hypot(*(mrr[(i + 1) % 4] - mrr[i])) for i in range(4)]; i0 = int(np.argmax(e[:2])); u = mrr[(i0 + 1) % 4] - mrr[i0]; u = u / np.hypot(*u); v = np.array([-u[1], u[0]])
    pts = np.stack([xs, ys], 1).astype(float); t = (pts - mrr[i0]) @ u; w = (pts - mrr[i0]) @ v; ln, wd = e[i0], e[(i0 + 1) % 4]
    cols = img[ys, xs].astype(float) / 255; L_ = cols @ LUM; okp = (L_ > 0.16) & ~((cols[:, 1] > cols[:, 0] + 0.03) & (cols[:, 1] > cols[:, 2] + 0.03))
    if red_share >= 0.5:
        d = []; bins = np.linspace(0, ln, 11)
        for b in range(10):
            sel = okp & (t >= bins[b]) & (t < bins[b + 1]); lo, hi = sel & (w < wd / 2), sel & (w >= wd / 2)
            d.append(abs(L_[hi].mean() - L_[lo].mean()) if lo.sum() > 5 and hi.sum() > 5 else np.nan)
        d = np.array(d); mid = np.nanmean(d[3:7]) if np.isfinite(d[3:7]).any() else np.nan; ends = np.nanmean(np.concatenate([d[:2], d[-2:]])) if np.isfinite(np.concatenate([d[:2], d[-2:]])).any() else np.nan
        if np.isnan(mid) or np.isnan(ends) or mid < 0.02: form, fconf = "hipped", 0.55
        else:
            ratio = ends / mid; form = "gable" if ratio >= 0.7 else "hipped"; fconf = 0.75 if (ratio >= 0.85 or ratio <= 0.45) else 0.6
        out["roof_material"] = "clay_tile"
    else:
        form = "flat"; var = float(np.std(L_[okp])) if okp.sum() > 10 else 1.0; fconf = 0.8 if var < 0.09 else 0.6
        out["roof_material"] = "concrete" if med.mean() > 0.55 else "bitumen"
        edge = ndi.binary_erosion(full, iterations=max(1, int(0.15 / MPP))) & ~ndi.binary_erosion(full, iterations=max(2, int(0.55 / MPP)))
        if edge.sum() > 30:
            le = float((img[edge].astype(float) / 255 @ LUM).mean()); out["parapet"] = bool(abs(le - float(np.median(lum[ok]))) > 0.10); out["parapet_conf"] = 0.5
    out["form"], out["form_conf"] = form, round(fconf, 2)
    outer = ndi.binary_dilation(full, iterations=int(2.0 / MPP)) & ~ndi.binary_dilation(full, iterations=int(0.5 / MPP)) & cov
    if outer.sum() > 50:
        o = img[outer].astype(float) / 255; o_ok = ~((o[:, 1] > o[:, 0] + 0.03) & (o[:, 1] > o[:, 2] + 0.03)); out["extension"] = round(float(((np.abs(o - med).max(1) < 0.12) & o_ok).mean()), 2)
    out["conf"] = round(fconf * (1 - out["over_vegetation"]) * min(1.0, ok.sum() / 120), 2)
    return out

def main():
    mos = load_mosaic()
    if mos is None: print("skip: no cached GovMap tiles (raw/govmap)"); return
    img, cov, tx0, ty0 = mos
    import improve_defaults; improve_defaults.main()      # reset rule looks first (a former GovMap roof is restyled by the rules), so a re-run starts clean
    idx = L.load_index(); tiles = L.load_tiles(idx); done = skipped = applied = 0; stat = {}; byid = {}
    for T in tiles.values():
        for b in T["buildings"]:
            b.pop("aerial", None); b.pop("roof_conf", None)
            c = Polygon(b["ring"]).centroid
            if not (BOX[0] <= c.x <= BOX[2] and BOX[1] <= c.y <= BOX[3]): continue
            r = analyse(Polygon(b["ring"]), img, cov, tx0, ty0)
            if r is None: skipped += 1; continue
            b["aerial"] = r; done += 1; byid[b["id"]] = b; stat[r.get("form")] = stat.get(r.get("form"), 0) + 1
            if r.get("conf", 0) >= 0.6 and r.get("form") in ("flat", "hipped", "gable") and b.get("roof_src") not in ("photo", "osm") and b["id"] not in SPEC:
                b["roof"], b["roof_src"], b["roof_conf"] = r["form"], "govmap", r["conf"]
                if r.get("color"): b["roof_color"] = r["color"]
                if r.get("roof_material"): b["roof_material"] = r["roof_material"]
                b.pop("style_rule", None); applied += 1
    L.save_tiles(idx, tiles)
    for f in glob.glob(L.D + "/buildings/b_*.json"):
        R = json.load(open(f)); dirty = False
        for rr in R["buildings"]:
            b = byid.get(rr["id"])
            if not b or b.get("roof_src") != "govmap": continue
            rr["roof"] = {"v": b["roof"], "src": "govmap", "conf": b["roof_conf"], "color": b.get("roof_color"), "material": b.get("roof_material")}; dirty = True
        if dirty: json.dump(R, open(f, "w"), ensure_ascii=False, separators=(",", ":"))
    hsv = rgb_to_hsv(img.astype(float) / 255); red = ((hsv[..., 0] < 0.11) | (hsv[..., 0] > 0.96)) & (hsv[..., 1] > 0.35) & (hsv[..., 2] > 0.35) & cov
    fpm = np.zeros(cov.shape, bool)
    for T in tiles.values():
        for b in T["buildings"]:
            c = Polygon(b["ring"]).centroid
            if BOX[0] - 30 <= c.x <= BOX[2] + 30 and BOX[1] - 30 <= c.y <= BOX[3] + 30: fpm |= mask_of(translate(Polygon(b["ring"]), *SHIFT).buffer(1.5), tx0, ty0, cov.shape)
    red = ndi.binary_opening(red & ~fpm, iterations=2); lab, nb = ndi.label(red); rows = []
    for i in range(1, nb + 1):
        m = lab == i; a_ = m.sum() * MPP * MPP
        if a_ < 25: continue
        yy, xx = np.nonzero(m); X, Y = xx.mean() + tx0 * 256, yy.mean() + ty0 * 256; n_ = 2 ** Z * 256
        lon = X / n_ * 360 - 180; lat = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * Y / n_)))); x, y = ll2loc.transform(lon, lat)
        rows.append({"x": round(x - SHIFT[0], 1), "y": round(y - SHIFT[1], 1), "area_m2": round(a_)})
    with open(L.D + "/reports/aerial_missing_candidates.csv", "w", newline="") as f:
        w = csv.DictWriter(f, ["x", "y", "area_m2"]); w.writeheader(); w.writerows(rows)
    print(f"analysed {done} buildings (skipped {skipped} without imagery); forms {stat}; roof applied from GovMap on {applied}; missing-building red-roof candidates {len(rows)}")

if __name__ == "__main__": main()
