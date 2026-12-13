"""Extract canopy polygons for the town area from the Survey of Israel national canopy shapefile (assumed ITM EPSG:2039, no .prj shipped).
Output: data/raw/canopy_town.json (list of polygon rings in local meters). Source: data.gov.il nationalcanopytrees, from MAPI 2021 aerial photos."""
import shapefile, json, os
from pyproj import Transformer
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
P = json.load(open(D + "/config/params.json")); O = P["origin"]
to_itm = Transformer.from_crs("EPSG:4326", "EPSG:2039", always_xy=True)
tm = Transformer.from_crs("EPSG:2039", f"+proj=tmerc +lat_0={O['lat']} +lon_0={O['lon']} +k=1 +x_0=0 +y_0=0 +datum=WGS84 +units=m", always_xy=True)
x0, y0 = to_itm.transform(34.8590, 32.2370); x1, y1 = to_itm.transform(34.9030, 32.2985)
print("ITM bbox", x0, y0, x1, y1)
r = shapefile.Reader(D + "/raw/canopy/NationalCanopyTreesV2"); out = []; n = 0
for s in r.iterShapes():
    n += 1
    b = s.bbox
    if b[2] < x0 or b[0] > x1 or b[3] < y0 or b[1] > y1: continue
    parts = list(s.parts) + [len(s.points)]
    rings = [[[round(v, 2) for v in tm.transform(*p)] for p in s.points[parts[i]:parts[i + 1]]] for i in range(len(parts) - 1)]
    out.append(rings)
print("scanned", n, "in town area", len(out))
json.dump(out, open(D + "/raw/canopy_town.json", "w"))
