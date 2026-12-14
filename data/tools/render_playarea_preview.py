#!/usr/bin/env python3
"""data/review/playarea-preview.png: current map faded, proposed play area bold, terrain ring, dropped parts grey,
the owner's drawing (data/review/owner-markup.webp, if present) overlaid for comparison.
Needs matplotlib, numpy, shapely, pillow. Read-only on data/."""
import glob, json, os, collections
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.collections import PolyCollection, LineCollection
from matplotlib.patches import PathPatch, Rectangle
from matplotlib.path import Path
from matplotlib import font_manager
from shapely.geometry import Polygon, box, Point

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
CH = os.path.join(ROOT, "data", "chunks")
RING = 200.0
font_manager.fontManager.addfont("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf")
font_manager.fontManager.addfont("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf")
plt.rcParams["font.family"] = "DejaVu Sans"
rtl = lambda s: s  # this matplotlib build lays out RTL itself

gj = json.load(open(os.path.join(ROOT, "data", "config", "playarea.geojson")))
F = {f["properties"]["name"]: f for f in gj["features"]}
P = Polygon(F["playarea"]["properties"]["local_m"])
B = Polygon([(0,0),(1,0),(1,1)])  # option B was rejected; kept only so the old preview code runs
PB = P.buffer(RING, join_style=2)
idx = json.load(open(os.path.join(CH, "index.json")))
old = np.array(idx["town_polygon"])
TS = 256
AREA = {"farmland": "#efe9cf", "grass": "#e6efd6", "park": "#cfe6b8", "forest": "#b9d9a6", "water": "#b5d8ee",
        "pool": "#bfe0f2", "residential": "#f7f2ea", "industrial": "#e3dbe8", "commercial": "#f2dcd0",
        "education": "#f1e4c8", "cemetery": "#d7e3dc", "sand": "#f1e6bd", "pitch": "#c4e3b0", "sports": "#d3e8c4",
        "parking": "#e4e4e4"}
ROAD = {"trunk": ("#eeb25a", 13), "trunk_link": ("#eeb25a", 8), "primary": ("#f2c872", 11), "primary_link": ("#f2c872", 7),
        "secondary": ("#f7dc95", 10), "tertiary": ("#ffffff", 8), "residential": ("#ffffff", 6),
        "unclassified": ("#ffffff", 6), "living_street": ("#ffffff", 5), "service": ("#f4f4f4", 3.5)}
areas = collections.defaultdict(list); roads = collections.defaultdict(list); bld = []; pois = []; tiles = {}
for f in sorted(glob.glob(os.path.join(CH, "c_*.json"))):
    d = json.load(open(f)); tiles[(d["ix"], d["iy"])] = d
    for a in d["areas"]: areas[a["kind"]].append(a["ring"])
    for r in d["roads"]: roads[r["kind"]].append(r["pts"])
    for b in d["buildings"]: bld.append(b["ring"])
    pois.extend(d["pois"])

x0 = min(k[0] for k in tiles) * TS; x1 = (max(k[0] for k in tiles) + 1) * TS
y0 = min(k[1] for k in tiles) * TS; y1 = (max(k[1] for k in tiles) + 1) * TS
PAD = 60; W_m = x1 - x0 + 2 * PAD; H_m = y1 - y0 + 2 * PAD + 90
dpi = 100; long_px = 4000
fig = plt.figure(figsize=(long_px / dpi * W_m / H_m, long_px / dpi), dpi=dpi, facecolor="white")
ax = fig.add_axes([0, 0, 1, 1]); ax.set_xlim(x0 - PAD, x1 + PAD); ax.set_ylim(y0 - PAD, y1 + PAD + 90); ax.set_aspect("equal"); ax.axis("off")
ppm = (long_px / dpi * 72) / H_m
A = 0.4  # fade of the whole current map

def fadecol(c, a=A):
    c = np.array(matplotlib.colors.to_rgb(c)); return tuple(1 - a * (1 - c))
for k in ["farmland", "residential", "industrial", "commercial", "cemetery", "sand", "forest", "park", "pitch", "sports", "pool", "water", "parking"]:
    if k in areas: ax.add_collection(PolyCollection(areas[k], fc=fadecol(AREA[k]), ec="none", zorder=1))
for k in ["service", "living_street", "residential", "unclassified", "tertiary", "secondary", "primary_link", "primary", "trunk_link", "trunk"]:
    if k in roads:
        c, w = ROAD[k]
        ax.add_collection(LineCollection(roads[k], colors="#d6d2ca", linewidths=max(0.3, (w + 2) * ppm), capstyle="round", zorder=2))
        ax.add_collection(LineCollection(roads[k], colors=fadecol(c, .7), linewidths=max(0.25, w * ppm), capstyle="round", zorder=3))
ax.add_collection(PolyCollection(bld, fc="#b4b0ad", ec="none", zorder=4))

def holepatch(outer_poly, inner, **kw):
    ob = list(outer_poly.exterior.coords); ib = list(inner.exterior.coords)[::-1]
    verts = ob + ib
    codes = [Path.MOVETO] + [Path.LINETO] * (len(ob) - 2) + [Path.CLOSEPOLY] + [Path.MOVETO] + [Path.LINETO] * (len(ib) - 2) + [Path.CLOSEPOLY]
    return PathPatch(Path(verts, codes), **kw)
world = box(x0 - PAD, y0 - PAD, x1 + PAD, y1 + PAD + 90)
# dropped: everything outside play area + ring -> grey wash
ax.add_patch(holepatch(world, PB, fc="#9a9a9a", alpha=0.6, ec="none", zorder=5))
# ring: light blue wash
ax.add_patch(holepatch(PB, P, fc="#8fb4e8", alpha=0.35, ec="none", zorder=5))
# inside the play area: full-colour copy of the map, clipped to the polygon
clip = PathPatch(Path(list(P.exterior.coords), [Path.MOVETO] + [Path.LINETO] * (len(P.exterior.coords) - 2) + [Path.CLOSEPOLY]),
                 fc="none", ec="none", transform=ax.transData)
ax.add_patch(clip)
def full(coll):
    ax.add_collection(coll); coll.set_clip_path(clip); return coll
for k in ["farmland", "residential", "industrial", "commercial", "cemetery", "sand", "forest", "park", "pitch", "sports", "pool", "water", "parking"]:
    if k in areas: full(PolyCollection(areas[k], fc=AREA[k], ec="none", zorder=6))
for k in ["service", "living_street", "residential", "unclassified", "tertiary", "secondary", "primary_link", "primary", "trunk_link", "trunk"]:
    if k in roads:
        c, w = ROAD[k]
        full(LineCollection(roads[k], colors="#b9b3a8", linewidths=max(0.3, (w + 2.2) * ppm), capstyle="round", zorder=6.1))
        full(LineCollection(roads[k], colors=c, linewidths=max(0.25, w * ppm), capstyle="round", zorder=6.2))
full(PolyCollection(bld, fc="#8f8a86", ec="#6f6a66", lw=0.15, zorder=6.3))
# option B
bx, by = B.exterior.xy
ax.fill(bx, by, fc="#ffb000", alpha=0.25, ec="#e08a00", lw=2.0, ls="--", zorder=7)
# tile grid
for (ix, iy), d in tiles.items():
    ax.add_patch(Rectangle((ix * TS, iy * TS), TS, TS, fill=False, ec="#2a6fd0", lw=0.25, alpha=0.5, zorder=7))
    ax.text(ix * TS + 4, (iy + 1) * TS - 5, f"{ix},{iy}", fontsize=4.6, color="#1f4fa0", va="top", zorder=8, alpha=0.8)
# old boundary thin dark
ax.plot(list(old[:, 0]) + [old[0, 0]], list(old[:, 1]) + [old[0, 1]], color="#8a4a4a", lw=1.0, ls=":", zorder=8)
# owner's drawing
mk = os.path.join(ROOT, "data", "review", "owner-markup.webp")
if os.path.exists(mk):
    from PIL import Image
    im = np.array(Image.open(mk).convert("RGB")).astype(int)
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    ys, xs = np.nonzero((r > 220) & (g < 90) & (b < 60))
    # markup = half-size copy of map-overview.png (same axes): m per px = (x1-x0+2*PAD)/1212 horizontally
    mx = (x0 - PAD) + xs * (W_m / im.shape[1]); my = (y1 + PAD + 90) - ys * (H_m / im.shape[0])
    ax.scatter(mx[::2], my[::2], s=4.0, c="#ff00cc", alpha=0.5, zorder=9, linewidths=0)
# proposed polygon bold
px, py = P.exterior.xy
ax.plot(px, py, color="#d01020", lw=3.2, zorder=10, solid_joinstyle="round")
ax.scatter(px, py, s=9, c="white", ec="#d01020", lw=0.8, zorder=11)
# labels
def lab(x, y, en, he=None, size=11, color="#111", bold=True):
    ax.text(x, y, en + ("\n" + he if he else ""), fontsize=size, color=color, ha="center", va="center", zorder=12,
            fontweight="bold" if bold else "normal", bbox=dict(boxstyle="round,pad=0.25", fc="white", ec="none", alpha=0.8))
lab(300, 700, "Even Yehuda", "אבן יהודה", 15, "#7a1010")
lab(480, 2330, "Hadassim", "הדסים", 14, "#7a1010")
lab(1400, 1990, "Business area +\nHadassim Junction", None, 9)
lab(1500, -560, "Bnei Dror +\nDrorim Mall", "בני דרור", 11, "#7a1010")
lab(1740, -700, "East block\n(option B)", None, 8, "#a05a00")
lab(-1150, -1100, "Beit Yehoshua", "בית יהושע", 12, "#444")
lab(-1000, 800, "Kfar Neter", "כפר נטר", 12, "#444")
lab(-900, -1800, "Tel Yitzhak", "תל יצחק", 12, "#444")
lab(200, -2600, "dropped\n(reservoirs, south)", None, 10, "#333", False)
lab(-1400, 2500, "dropped", None, 10, "#333", False)
lab(1500, 2800, "dropped\n(Ilanot forest, cemeteries)", None, 9, "#333", False)
lab(-700, -1610, "big building\nstays outside", None, 7, "#600", False)
ax.annotate("", xy=(x0 + 140, y1 + 40), xytext=(x0 + 140, y1 - 120), arrowprops=dict(arrowstyle="-|>", lw=2.2), zorder=12)
ax.text(x0 + 140, y1 + 60, "N", fontsize=16, ha="center", va="bottom", fontweight="bold", zorder=12)
sx, sy = x0 + 100, y0 + 90
for i in range(4):
    ax.add_patch(Rectangle((sx + i * 250, sy), 250, 18, fc="black" if i % 2 == 0 else "white", ec="black", lw=0.8, zorder=12))
for i in range(5): ax.text(sx + i * 250, sy + 28, f"{i * 250} m" if i < 4 else "1 km", fontsize=8, ha="center", zorder=12)
leg = [("#d01020", "Proposed play area (bold red line)"), ("#8fb4e8", "Terrain ring 200 m, ground and fields only"),
       ("#9a9a9a", "Dropped (grey)"), ("#ff00cc", "Owner's drawn line (dots)"), ("#ffb000", "Option B: east Bnei Dror block"),
       ("#8a4a4a", "Old municipal boundary (dotted)")]
for i, (c, t) in enumerate(leg):
    ax.add_patch(Rectangle((sx, sy + 120 + i * 80), 50, 40, fc=c, ec="black", lw=0.4, alpha=0.9, zorder=12))
    ax.text(sx + 70, sy + 140 + i * 80, t, fontsize=8, va="center", zorder=12)
ax.text(x1 - 20, y1 + 130, f"Proposed play area {P.area / 1e6:.2f} km2 (old town {Polygon(old).area / 1e6:.2f} km2)", fontsize=9, ha="right", zorder=12)
out = os.path.join(ROOT, "data", "review", "playarea-preview.png")
fig.savefig(out, dpi=dpi, facecolor="white"); print("wrote", out)
