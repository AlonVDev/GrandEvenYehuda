#!/usr/bin/env python3
"""Roof details from the cached GovMap orthophoto (Survey of Israel, 2026-11-11, zoom 20, ~0.126 m/px) for every building with complete imagery. Re-runnable; reads only the captured tiles
(raw/govmap/ortho), never the network. A building without imagery keeps its earlier `aerial` result. Raw imagery stays in raw/ (gitignored); only derived values are stored.
Per building (centroid inside the pilot box; footprint moved by the picture's own offset from the parcels (-0.25 E, -0.24 N) m; before the map correction of 2026-12-22 it was (-0.75, -1.25); roof = footprint eroded 0.5 m; shadow, vegetation
and panel pixels dropped) the tile building gets `aerial: {src: "govmap", year: 2026, form: flat|hipped|gable|unknown, form_conf, color, roof_material, parapet, parapet_conf,
 pv_pct (share of the roof that is dark-blue solar panels), pv_blobs, heater_candidates, ac_candidates, extension (share of the 0.5-2 m ring outside the footprint that looks like the
 same roof), over_vegetation (share of the footprint that is green), conf}`.
A reading by eye (config/roof_eye.json, `roof_method: "eye"`) replaces the program's reading; unsure and mixed eye readings leave the rule roof. Otherwise it becomes the building's look (roof, roof_color, roof_material, `roof_src: "govmap"`, `roof_conf`) only if conf >= 0.6 and the building has no photo, osm or spec roof (those stay
above GovMap). Form: red-tile pixels on >= 50% of the roof -> pitched clay tile; hipped vs gable from the brightness difference between the two halves along the long axis
(gable: the same difference along the whole ridge; hipped: it fades at both ends); else flat (concrete or bitumen by brightness), parapet if the 0.15-0.55 m edge band differs in
brightness from the interior. The missing-building list (reports/aerial_missing_candidates.csv) is from the pilot run and is no longer rewritten.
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

BOX = (700.0, 45.0, 1000.0, 345.0); Z = 20; LAYER = "orto2026me"; SHIFT = (-0.25, -0.24)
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
    # warm beige, brown or terracotta roofs that miss the red-tile test are usually pitched: a warm "flat" roof is not trusted (found by the 2026-12-21 hand check)
    if form == "flat" and (med[0] - med[2]) / max(med[0], 1e-3) > 0.19: form, fconf = "unknown", 0.3; out.pop("parapet", None); out.pop("parapet_conf", None)
    out["form"], out["form_conf"] = form, round(fconf, 2)
    outer = ndi.binary_dilation(full, iterations=int(2.0 / MPP)) & ~ndi.binary_dilation(full, iterations=int(0.5 / MPP)) & cov
    if outer.sum() > 50:
        o = img[outer].astype(float) / 255; o_ok = ~((o[:, 1] > o[:, 0] + 0.03) & (o[:, 1] > o[:, 2] + 0.03)); out["extension"] = round(float(((np.abs(o - med).max(1) < 0.12) & o_ok).mean()), 2)
    out["conf"] = round(fconf * (1 - out["over_vegetation"]) * min(1.0, ok.sum() / 120), 2)
    return out

ORTHO = L.D + "/raw/govmap/ortho"; _tiles = {}
def tile_img(x, y):
    """captured orthophoto tile (orto2026me, zoom 20) or None"""
    if (x, y) not in _tiles:
        p = f"{ORTHO}/{LAYER}/{Z}/{x}/{y}.jpg"
        if len(_tiles) > 600: _tiles.clear()
        _tiles[(x, y)] = np.asarray(Image.open(p).convert("RGB")) if os.path.exists(p) else None
    return _tiles[(x, y)]

def mosaic_for(poly):
    """mosaic of the tiles round one building, or None when any of them is missing"""
    x0, y0, x1, y1 = translate(poly, *SHIFT).buffer(3.0).bounds
    (lo1, la1), (lo2, la2) = loc2ll.transform(x0, y0), loc2ll.transform(x1, y1); (xa, yb), (xb, ya) = px(lo1, la1), px(lo2, la2)
    tx0, tx1, ty0, ty1 = int(xa // 256), int(xb // 256), int(ya // 256), int(yb // 256)
    W, H = (tx1 - tx0 + 1) * 256, (ty1 - ty0 + 1) * 256; img = np.zeros((H, W, 3), np.uint8)
    for x in range(tx0, tx1 + 1):
        for y in range(ty0, ty1 + 1):
            t = tile_img(x, y)
            if t is None: return None
            img[(y - ty0) * 256:(y - ty0 + 1) * 256, (x - tx0) * 256:(x - tx0 + 1) * 256] = t
    return img, np.ones((H, W), bool), tx0, ty0

ROOF_WORD = {"gable": "gabled"}      # readings say "gable"; the game and building_spec.schema.json say "gabled"
EYE = json.load(open(L.D + "/config/roof_eye.json")) if os.path.exists(L.D + "/config/roof_eye.json") else {}
def apply_eye(b, e):
    """a roof read by eye (config/roof_eye.json) beats the program's reading; only photo, spec and OSM stay above it"""
    if e["conf"] < 0.6 or e["form"] not in ("flat", "hipped", "gable"): return False
    b["roof"], b["roof_src"], b["roof_conf"], b["roof_method"] = ROOF_WORD.get(e["form"], e["form"]), "govmap", e["conf"], "eye"
    col = (b.get("aerial") or {}).get("color") or {"red": "#A85A48", "brown": "#8A6A58", "dark": "#6E6C68", "grey": "#A8A39A", "white": "#D4CFC4"}.get(e["colour"])
    if col: b["roof_color"] = col
    b["roof_material"] = ("clay_tile" if e["colour"] in ("red", "brown") else "metal") if e["form"] != "flat" else ("concrete" if e["colour"] == "white" else "bitumen")
    b.pop("style_rule", None); return True

def main():
    if not os.path.isdir(ORTHO): print("skip: no captured GovMap tiles (raw/govmap/ortho)"); return
    import improve_defaults; improve_defaults.main()      # reset rule looks first (a former GovMap roof is restyled by the rules), so a re-run starts clean
    idx = L.load_index(); tiles = L.load_tiles(idx); done = skipped = applied = 0; stat = {}; byid = {}; changed_form = 0
    for T in tiles.values():
        for b in T["buildings"]:
            poly = Polygon(b["ring"]); mos = mosaic_for(poly)
            if mos is None:        # no imagery: keep any earlier result (the raw cache is not in git, the derived data is what survives)
                if "aerial" not in b: skipped += 1; continue
                r = b["aerial"]
            else:
                r = analyse(poly, *mos)
                if r is None: skipped += 1; continue
            b.pop("roof_conf", None); b.pop("roof_method", None); b["aerial"] = r; done += 1; byid[b["id"]] = b; stat[r.get("form")] = stat.get(r.get("form"), 0) + 1
            e = EYE.get(b["id"])
            if e and b.get("roof_src") not in ("photo", "osm") and b["id"] not in SPEC:
                changed_form += e["form"] in ("flat", "hipped", "gable") and b["roof"] != ROOF_WORD.get(e["form"], e["form"]); applied += apply_eye(b, e); continue      # eye read: the program's reading is not used
            if r.get("conf", 0) >= 0.6 and r.get("form") in ("flat", "hipped", "gable") and b.get("roof_src") not in ("photo", "osm") and b["id"] not in SPEC:
                changed_form += b["roof"] != ROOF_WORD.get(r["form"], r["form"])
                b["roof"], b["roof_src"], b["roof_conf"] = ROOF_WORD.get(r["form"], r["form"]), "govmap", r["conf"]
                if r.get("color"): b["roof_color"] = r["color"]
                if r.get("roof_material"): b["roof_material"] = r["roof_material"]
                b.pop("style_rule", None); applied += 1
            if b.get("roof_src") == "govmap" and "roof_conf" not in b: b["roof_conf"] = r.get("conf", 0)      # a public building that got a spec later: its earlier reading stays under the spec's roof
    L.save_tiles(idx, tiles)
    for f in glob.glob(L.D + "/buildings/b_*.json"):
        R = json.load(open(f)); dirty = False
        for rr in R["buildings"]:
            b = byid.get(rr["id"])
            if not b: continue
            if b.get("roof_src") != "govmap":
                if (rr.get("roof") or {}).get("src") != "govmap": continue
                rr["roof"] = {"v": b["roof"], "src": b["roof_src"], "conf": "guess", "color": b.get("roof_color")}; dirty = True; continue      # a reading that no longer applies: back to the rule roof
            rr["roof"] = {"v": b["roof"], "src": "govmap", "method": b.get("roof_method", "program"), "conf": b["roof_conf"], "color": b.get("roof_color"), "material": b.get("roof_material")}; dirty = True
        if dirty: json.dump(R, open(f, "w"), ensure_ascii=False, separators=(",", ":"))
    msg = f"analysed {done} buildings (no imagery: {skipped}); forms {stat}; roof applied from GovMap on {applied} (form differs from the rule on {changed_form})"
    open(L.D + "/reports/aerial_roofs.md", "w").write("# Roofs from the aerial photo (roof_from_aerial.py)\n" + msg + "\n"); print(msg)

if __name__ == "__main__": main()
