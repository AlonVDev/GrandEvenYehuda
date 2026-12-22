#!/usr/bin/env python3
"""Statistics from raw/outline_fit.json (outline_offsets_fit.py) -> measurements/outline-offsets.json and review/outline-offsets.png. Read-only on game data."""
import json, os, re, sys, glob
import numpy as np
from PIL import Image, ImageDraw
from pyproj import Transformer
from shapely import wkt
from shapely.affinity import translate
from shapely.geometry import Polygon
from shapely.ops import transform
from shapely.strtree import STRtree
import outline_offsets_fit as F
D, L, R = F.D, F.L, F.R
J = json.load(open(D + "/raw/outline_fit.json")); A = J["buildings"]
B = {b["id"]: b for f in glob.glob(L.CH + "/c_*.json") for b in json.load(open(f))["buildings"]}
C = [a for a in A if not a["at_border"] and np.hypot(*np.subtract(a["d"], a["d_region"])) <= 1.0]
d = np.array([a["d"] for a in C]); xy = np.array([[a["x"], a["y"]] for a in C])
pk = [k for k in J["blocks"] if k["kind"] == "parcel" and k["q"] >= 1.15 and not k["at_border"]]
par = np.median([k["d"] for k in pk], 0); shared = np.median(d, 0)
def stats(v):
    r = np.hypot(*v.T); return {"median_m": round(float(np.median(r)), 2), "p90_m": round(float(np.percentile(r, 90)), 2), "over_2m": int((r > 2).sum()), "over_2m_share": round(float((r > 2).mean()), 3)}
# neighbourhood field (leave one out, 60 m)
loc = np.zeros_like(d); nn = np.zeros(len(C), int)
for i in range(len(C)):
    s = np.hypot(*(xy - xy[i]).T) < 60; s[i] = False; nn[i] = s.sum(); loc[i] = np.median(d[s], 0) if s.sum() >= 4 else shared
err = d - par
res = {"as_is": stats(err), "after_one_shared_shift": stats(d - shared), "after_neighbourhood_shift_60m": stats(d - loc)}
# parcel containment as a ground-level check: share of footprint area outside its main parcel
i2l = Transformer.from_crs("EPSG:2039", R.TM, always_xy=True)
E = json.load(open(D + "/raw/govmap/api/identify_all.json"))["entities"]["parcel_all"]
P = [transform(lambda x, y, z=None: i2l.transform(x, y), wkt.loads(v["geom"])).buffer(0) for v in E.values() if v["geom"]]; T = STRtree(P)
G = [Polygon(B[a["id"]]["ring"]).buffer(0) for a in C]
def outside(shifts):
    out = []
    for g, s in zip(G, shifts):
        m = translate(g, *s); hit = T.query(m)
        out.append(1 - max((m.intersection(P[i]).area for i in hit), default=0) / m.area)
    return np.array(out)
moved = d - par; movedsel = np.hypot(*moved.T) > 2
contain = {}
for name, sh in [("as_is", np.zeros_like(d)), ("fitted", moved), ("fitted_west_1m", moved - (1, 0)), ("fitted_west_2m", moved - (2, 0)), ("fitted_east_1m", moved + (1, 0)), ("fitted_south_1m", moved - (0, 1)), ("fitted_north_1m", moved + (0, 1))]:
    o = outside(sh); contain[name] = {"mean_share_outside_all": round(float(o.mean()), 4), "mean_share_outside_moved_over_2m": round(float(o[movedsel].mean()), 4)}
    if name == "as_is": o0 = o
    if name == "fitted": o1 = o
contain["over_2m_improved_vs_worsened"] = [int(((o0 - o1)[movedsel] > 0.03).sum()), int(((o1 - o0)[movedsel] > 0.03).sum())]
# roof lean: slope of the x residual on height after the neighbourhood field
h = np.array([a["h"] or 0 for a in C], float); ok = (nn >= 4) & (h > 0) & (h < 25) & (np.hypot(*(d - loc).T) < 3)
X = np.stack([h[ok], np.ones(ok.sum())], 1)
def slope(y):
    c = np.linalg.lstsq(X, y, rcond=None)[0]; se = np.sqrt(((y - X @ c) ** 2).sum() / (len(y) - 2) / ((h[ok] - h[ok].mean()) ** 2).sum()); return [round(float(c[0]), 3), round(float(se), 3)]
lean = {"slope_dx_per_m_height_and_se": slope((d - loc)[ok, 0]), "slope_dy_per_m_height_and_se": slope((d - loc)[ok, 1]), "n": int(ok.sum()), "note": "heights are almost all guesses, so this cannot rule lean out"}
notes = open(D + "/reports/roof_eye_notes.md").read().split("\n")
kinds = {"empty_or_no_building": sum(bool(re.search(r"empty lot|no building|no roof visible|only a small shed", l)) for l in notes),
         "wrong_shape_or_size": sum(bool(re.search(r"shape|larger|narrower|covers only|extends|misses|straddles|not a building", l)) for l in notes)}
dy = d[:, 1]
bad = sorted([{"id": a["id"], "move_e_n_m": [round(float(v), 1) for v in m], "m": round(float(np.hypot(*m)), 1)} for a, m in zip(C, moved) if np.hypot(*m) > 2], key=lambda r: -r["m"])
badloc = sorted(a["id"] for a, m in zip(C, d - loc) if np.hypot(*m) > 2)
dark = np.mean([a["dark"] for a in A], 0)
out = {"captured": "orto2026me zoom 20, 0.126 m/px (Survey of Israel)", "method": "oriented-edge matched filter of each footprint over +-8 m; confident = colour-contrast fit within 1.0 m of it and peak not at the border. d = (east, north) metres to add to our geometry to land on the image",
       "uncertainty_m": "about 0.5 per confident building (two cues within 1 m; blind A/B by eye 18 of 20 picked the fit, the other 2 were unsure calls)", "n_outlines": len(B), "n_with_imagery_fit": len(A), "n_confident": len(C),
       "image_vs_parcels": {"d": [round(float(v), 2) for v in par], "blocks": len(pk), "iqr": np.round(np.percentile([k["d"] for k in pk], [25, 75], 0), 2).tolist()},
       "outlines_vs_image_median_d": [round(float(v), 2) for v in shared], "north_offset_histogram_1m_bins_from_-9": np.histogram(dy, bins=np.arange(-9, 6))[0].tolist(),
       "ground_error": res, "parcel_containment": contain, "lean": lean, "dark_share_by_direction_E_NE_N_NW_W_SW_S_SE": np.round(dark, 3).tolist(), "eye_note_counts": kinds,
       "over_2m_as_is": bad, "over_2m_after_neighbourhood_shift": badloc,
       "buildings": [{"id": a["id"], "d": a["d"], "confident": a in C} for a in A]}
json.dump(out, open(D + "/measurements/outline-offsets.json", "w"), separators=(",", ":"))
for k in out:
    if k not in ("buildings", "over_2m_as_is", "over_2m_after_neighbourhood_shift"): print(k, out[k])
# check picture: every confident fit as a line (length x8) over the town, plus 4 crops of the largest moves (cyan = now, yellow = fitted)
S = 1400; lo = xy.min(0) - 60; sc = S / (xy.max(0) + 60 - lo).max(); im = Image.new("RGB", (S + 480, S), (25, 25, 28)); g = ImageDraw.Draw(im)
px = lambda p: ((p[0] - lo[0]) * sc, S - (p[1] - lo[1]) * sc)
for b in B.values(): g.polygon([px(p) for p in b["ring"]], fill=(70, 70, 75))
for p, m in zip(xy, moved):
    r = np.hypot(*m); col = (90, 220, 90) if r <= 1 else (240, 200, 60) if r <= 2 else (255, 80, 60)
    g.line([px(p), px(p + m * 8)], fill=col, width=2); x, y = px(p); g.ellipse([x - 2, y - 2, x + 2, y + 2], fill=col)
g.text((10, 10), "confident fits: line = move needed (x8). green <=1 m, yellow 1-2 m, red >2 m", fill="white")
pick = [r for r in bad if r["m"] < 7][::max(1, len(bad) // 4)][:4]
for n, r in enumerate(pick):
    ring = np.array(B[r["id"]]["ring"] + [B[r["id"]]["ring"][0]], float); a = F.local_to_px(ring); b = F.local_to_px(ring + np.array(r["move_e_n_m"]) + par); c = (a.max(0) + a.min(0)) / 2; hh = int(max(a.max(0) - a.min(0)) / 2 + 6 / R.MPP)
    x0, y0 = int(c[0]) - hh, int(c[1]) - hh; img, _ = F.crop_px(x0, y0, 2 * hh, 2 * hh); cr = Image.fromarray(img).resize((350, 350)); q = ImageDraw.Draw(cr)
    for pts, col in ((a, (0, 255, 255)), (b, (255, 230, 0))): q.line([tuple((v - (x0, y0)) * (350 / (2 * hh))) for v in pts], fill=col, width=2)
    q.text((5, 5), f"{r['id']} {r['m']} m", fill="white"); im.paste(cr, (S + 65, n * 350))
os.makedirs(D + "/review", exist_ok=True); im.save(D + "/review/outline-offsets.png")
