#!/usr/bin/env python3
"""Stream GlobalBuildingAtlas tile e030_n35_e035_n30 from Hugging Face and keep only the Even Yehuda crop in raw/gba_crop.json
(gitignored, dev only, never shipped). ODbL polygons (975 MB, one GeoJSON feature per line, EPSG:3857) and LoD1 heights
(1.2 GB, one JSON object id -> {height, var}) are filtered while streaming; nothing big is saved.
Output: {"v":1,"source":..., "buildings":[{"id","ring":[[x,y]..] local metres,"h","var"}]}. Skips if the output exists (use --refresh).
Data: Zhu et al., GlobalBuildingAtlas, ESSD 17, 6647-6668 (2025); heights CC BY-NC 4.0, polygons (Microsoft ML) ODbL."""
import json, math, os, re, subprocess, sys
from pyproj import Transformer
D = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
OUT = D + "/raw/gba_crop.json"
BASE = "https://huggingface.co/datasets/zhu-xlab/"
POLY = BASE + "GBA.ODbLPolygon/resolve/main/africa/e030_n35_e035_n30.geojson"
LOD1 = BASE + "GBA.LoD1/resolve/main/LoD1/africa/e030_n35_e035_n30.json"
BOX = (34.86, 32.25, 34.93, 32.31)          # lon/lat crop around the play area
if os.path.exists(OUT) and "--refresh" not in sys.argv: print("exists:", OUT); sys.exit(0)
O = json.load(open(D + "/config/params.json"))["origin"]
loc = Transformer.from_crs("EPSG:3857", f"+proj=tmerc +lat_0={O['lat']} +lon_0={O['lon']} +k=1 +x_0=0 +y_0=0 +datum=WGS84 +units=m", always_xy=True)
mx = lambda lon, lat: (lon * 111319.490793, math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)) * 6378137)
x0, y0 = mx(BOX[0], BOX[1]); x1, y1 = mx(BOX[2], BOX[3])
def curl(url): return subprocess.Popen(["curl", "-sL", "--fail", "-A", "GrandEvenYehudaMapBuilder/0.1", url], stdout=subprocess.PIPE, bufsize=1 << 20)
first = re.compile(r"\[ \[ \[ (-?[\d.]+), (-?[\d.]+)")
polys = {}; n = 0
p = curl(POLY)
for raw in p.stdout:
    n += 1
    m = first.search(raw.decode("utf8", "ignore")[:400]) if b'"Polygon"' in raw[:300] or True else None
    if not m or not (x0 <= float(m.group(1)) <= x1 and y0 <= float(m.group(2)) <= y1): continue
    f = json.loads(raw.decode().rstrip().rstrip(","))
    pr = f["properties"]; ring = f["geometry"]["coordinates"][0]
    xs, ys = loc.transform([c[0] for c in ring], [c[1] for c in ring])
    polys[pr["source"] + pr["id"] + pr["region"]] = [[round(a, 1), round(b, 1)] for a, b in list(zip(xs, ys))[:-1]]
if p.wait() != 0: sys.exit("polygon stream failed")
print("polygon features read", n, "in crop", len(polys), file=sys.stderr)
rx = re.compile(r'"([^"]+)": \{"height": ([-\d.eE]+), "var": ([-\d.eE]+)\}')
hs = {}; buf = ""; q = curl(LOD1)
while True:
    c = q.stdout.read(1 << 20)
    if not c: break
    buf += c.decode("utf8", "ignore"); last = buf.rfind("}, ")
    seg, buf = buf[:last + 1], buf[last + 1:]
    for m in rx.finditer(seg):
        if m.group(1) in polys: hs[m.group(1)] = (float(m.group(2)), float(m.group(3)))
for m in rx.finditer(buf):
    if m.group(1) in polys: hs[m.group(1)] = (float(m.group(2)), float(m.group(3)))
if q.wait() != 0: sys.exit("LoD1 stream failed")
b = [{"id": k, "ring": polys[k], "h": round(hs[k][0], 2), "var": round(hs[k][1], 2)} for k in polys if k in hs]
os.makedirs(D + "/raw", exist_ok=True)
json.dump({"v": 1, "source": "GlobalBuildingAtlas e030_n35_e035_n30 (ODbL polygons + LoD1 heights), Zhu et al. ESSD 2025", "buildings": b}, open(OUT, "w"))
print(len(b), "buildings with height written to", OUT)
