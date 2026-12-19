#!/usr/bin/env python3
"""Step 1 of the GovMap API parcel/plot fetch: list our building centroids (ITM EPSG:2039) for a box into raw/govmap/api/points_<label>.json. Usage: govmap_parcels.py <label> x0 y0 x1 y1 | all"""
import json, os, sys
from pyproj import Transformer
from shapely.geometry import Polygon
D = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
O = json.load(open(D + "/config/params.json"))["origin"]
tm = f"+proj=tmerc +lat_0={O['lat']} +lon_0={O['lon']} +k=1 +x_0=0 +y_0=0 +datum=WGS84 +units=m"
ll = Transformer.from_crs(tm, "EPSG:4326", always_xy=True); itm = Transformer.from_crs("EPSG:4326", "EPSG:2039", always_xy=True)
label = sys.argv[1]; box = None if sys.argv[2] == "all" else [float(v) for v in sys.argv[2:6]]
idx = json.load(open(D + "/chunks/index.json")); pts = []
for e in idx["tiles"]:
    for b in json.load(open(f"{D}/chunks/{e['file']}"))["buildings"]:
        c = Polygon(b["ring"]).representative_point()
        if box and not (box[0] <= c.x <= box[2] and box[1] <= c.y <= box[3]): continue
        x, y = itm.transform(*ll.transform(c.x, c.y)); pts.append({"id": b["id"], "lx": round(c.x, 2), "ly": round(c.y, 2), "x": round(x, 2), "y": round(y, 2)})
os.makedirs(D + "/raw/govmap/api", exist_ok=True); json.dump(pts, open(f"{D}/raw/govmap/api/points_{label}.json", "w")); print(len(pts), "points")
