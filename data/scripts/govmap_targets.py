#!/usr/bin/env python3
"""Which zoom-20 orthophoto tiles to capture: only tiles that hold buildings (footprint moved by the measured pilot shift, buffered 3 m), band A and D buildings
(reports/building_priority.csv) first, then the rest in priority order. Writes raw/govmap/targets.json: {z, tiles:[[x,y],..] in capture order, itm:[a,b,c, d,e,f]} where
ITM = (a*tx + b*ty + c, d*tx + e*ty + f) for a tile-coordinate point (tx, ty) (affine fit, error below 0.1 m over the town). No network."""
import csv, json, math, os
import numpy as np
from pyproj import Transformer
from shapely.geometry import Polygon, box
from shapely.affinity import translate
D = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
Z = 20; SHIFT = (-0.75, -1.25)
O = json.load(open(D + "/config/params.json"))["origin"]
tm = f"+proj=tmerc +lat_0={O['lat']} +lon_0={O['lon']} +k=1 +x_0=0 +y_0=0 +datum=WGS84 +units=m"
loc2ll = Transformer.from_crs(tm, "EPSG:4326", always_xy=True); ll2itm = Transformer.from_crs("EPSG:4326", "EPSG:2039", always_xy=True)
def tc(lon, lat):
    n = 2 ** Z; return (lon + 180) / 360 * n, (1 - np.arcsinh(np.tan(np.radians(lat))) / np.pi) / 2 * n
idx = json.load(open(D + "/chunks/index.json")); B = {}
for e in idx["tiles"]:
    for b in json.load(open(f"{D}/chunks/{e['file']}"))["buildings"]: B[b["id"]] = Polygon(b["ring"])
rows = list(csv.DictReader(open(D + "/reports/building_priority.csv", encoding="utf-8")))
order = [r["id"] for r in rows if r["band"] in ("A", "D")] + [r["id"] for r in rows if r["band"] not in ("A", "D")]
order += [i for i in B if i not in {r["id"] for r in rows}]
seen = set(); tiles = []; need_of = {}
for i in order:
    if i not in B: continue
    g = translate(B[i], *SHIFT).buffer(3.0); x0, y0, x1, y1 = g.bounds
    (lo, la), (hi, ha) = loc2ll.transform(x0, y0), loc2ll.transform(x1, y1)
    tx0, ty1 = tc(lo, la); tx1, ty0 = tc(hi, ha)
    need_of[i] = []
    for ty in range(int(ty0), int(ty1) + 1):
        for tx in range(int(tx0), int(tx1) + 1):
            need_of[i].append([tx, ty])
            if (tx, ty) not in seen: seen.add((tx, ty)); tiles.append([tx, ty])
P = []; Q = []
for t in tiles[::17]:
    lon = t[0] / 2 ** Z * 360 - 180; lat = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * t[1] / 2 ** Z))))
    P.append([t[0], t[1], 1]); Q.append(ll2itm.transform(lon, lat))
cx = np.linalg.lstsq(np.array(P, float), np.array(Q, float), rcond=None)[0]
os.makedirs(D + "/raw/govmap", exist_ok=True)
json.dump({"z": Z, "tiles": tiles, "buildings": need_of, "itm": [*cx[:, 0], *cx[:, 1]]}, open(D + "/raw/govmap/targets.json", "w"))
print(len(B), "buildings;", len(tiles), "zoom-20 tiles needed")
