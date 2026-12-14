#!/usr/bin/env python3
"""Top-down overview of everything in data/chunks (read-only; writes data/review/*.png).

Run: python render_overview.py   (needs matplotlib, numpy)
Draws land use, roads, building footprints, town boundary, outside_town shade,
256 m tile grid with ids, place labels, north arrow and scale bar. Trees are skipped.
"""
import glob, json, os, collections
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.collections import PolyCollection, LineCollection
from matplotlib.path import Path
from matplotlib.patches import PathPatch, Rectangle
from matplotlib import font_manager

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
CH = os.path.join(ROOT, "data", "chunks")
OUT = os.path.join(ROOT, "data", "review")
os.makedirs(OUT, exist_ok=True)
font_manager.fontManager.addfont("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf")
font_manager.fontManager.addfont("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf")
plt.rcParams["font.family"] = "DejaVu Sans"


def rtl(s):
    """No manual reversal: this matplotlib build (raqm) already lays out RTL."""
    return s


idx = json.load(open(os.path.join(CH, "index.json")))
TS = idx["tile_size"]
tiles = idx["tiles"]
TRIMMED = "playarea" in idx
town = np.array(idx["playarea"]["polygon"] if TRIMMED else idx["town_polygon"])
if town.ndim == 1:
    town = town.reshape(-1, 2)

AREA_COL = {
    "farmland": "#efe9cf", "grass": "#e6efd6", "park": "#cfe6b8", "forest": "#b9d9a6",
    "scrub": "#dfe6c6", "nature": "#dfe6c6", "playground": "#d6ebc0", "pitch": "#c4e3b0",
    "sports": "#d3e8c4", "pool": "#bfe0f2", "water": "#b5d8ee", "sand": "#f1e6bd",
    "rock": "#dcd8d0", "industrial": "#e3dbe8", "commercial": "#f2dcd0", "education": "#f1e4c8",
    "religious": "#e8dcec", "cemetery": "#d7e3dc", "construction": "#e6dccd", "railway": "#d8d8d8",
    "military": "#e2d0d0", "parking": "#e4e4e4", "square": "#ececec", "residential": "#f7f2ea",
}
AREA_ORDER = ["farmland", "grass", "scrub", "nature", "sand", "rock", "residential", "industrial", "commercial",
              "education", "religious", "construction", "cemetery", "forest", "park", "playground", "pitch",
              "sports", "pool", "water", "parking", "square", "railway", "military"]
ROAD_W = {  # (colour, drawn width in metres)
    "motorway": ("#e8a24a", 14), "trunk": ("#eeb25a", 13), "trunk_link": ("#eeb25a", 8),
    "primary": ("#f2c872", 11), "primary_link": ("#f2c872", 7), "secondary": ("#f7dc95", 10),
    "tertiary": ("#ffffff", 8), "tertiary_link": ("#ffffff", 6), "residential": ("#ffffff", 6),
    "unclassified": ("#ffffff", 6), "living_street": ("#ffffff", 5), "service": ("#f4f4f4", 3.5),
    "pedestrian": ("#f0e6e6", 3), "track": ("#c9b79a", 2), "path": ("#d8b8a8", 1.2),
    "footway": ("#e0b8b0", 1.2), "cycleway": ("#b8c8e8", 1.2), "steps": ("#e0b8b0", 1),
    "construction": ("#d8d8d8", 3),
}

areas = collections.defaultdict(list)
named_area = collections.defaultdict(list)
roads = collections.defaultdict(list)
bld = []
bld_named = []
pois = []
for f in sorted(glob.glob(os.path.join(CH, "c_*.json"))):
    d = json.load(open(f))
    for a in d["areas"]:
        areas[a["kind"]].append(a["ring"])
        if a.get("name") and not a.get("ring_zone"):
            named_area[(a["kind"], a["name"])].extend(a["ring"])
    for r in d["roads"]:
        roads[r["kind"]].append(r["pts"])
    for b in d["buildings"]:
        bld.append((b["ring"], b.get("outside_town", False)))
        if b.get("name"):
            bld_named.append(b)
    pois.extend(d["pois"])

# polygon-with-hole shade for everything outside the municipal boundary
x0 = min(t["ix"] for t in tiles) * TS
x1 = (max(t["ix"] for t in tiles) + 1) * TS
y0 = min(t["iy"] for t in tiles) * TS
y1 = (max(t["iy"] for t in tiles) + 1) * TS
outer = [(x0, y0), (x1, y0), (x1, y1), (x0, y1), (x0, y0)]
inner = [tuple(p) for p in town] + [tuple(town[0])]
verts = outer + inner[::-1]
codes = [Path.MOVETO] + [Path.LINETO] * 3 + [Path.CLOSEPOLY] + [Path.MOVETO] + [Path.LINETO] * (len(inner) - 2) + [Path.CLOSEPOLY]
verts = outer + inner[::-1]
codes = ([Path.MOVETO] + [Path.LINETO] * (len(outer) - 2) + [Path.CLOSEPOLY]
         + [Path.MOVETO] + [Path.LINETO] * (len(inner) - 2) + [Path.CLOSEPOLY])
shade = Path(verts, codes)

PAD = 60
W_m, H_m = (x1 - x0) + 2 * PAD, (y1 - y0) + 2 * PAD + 90


def render(path, long_px, scale):
    """scale = font/line multiplier relative to the large image."""
    dpi = 100
    if H_m >= W_m:
        h_in, w_in = long_px / dpi, long_px / dpi * W_m / H_m
    else:
        w_in, h_in = long_px / dpi, long_px / dpi * H_m / W_m
    fig = plt.figure(figsize=(w_in, h_in), dpi=dpi, facecolor="white")
    ax = fig.add_axes([0, 0, 1, 1])
    ax.set_xlim(x0 - PAD, x1 + PAD)
    ax.set_ylim(y0 - PAD, y1 + PAD + 90)
    ax.set_aspect("equal")
    ax.axis("off")
    pt_per_m = (h_in * 72) / H_m  # points per metre on this canvas

    for k in AREA_ORDER:
        if k in areas:
            ax.add_collection(PolyCollection(areas[k], facecolors=AREA_COL.get(k, "#eee"), edgecolors="none", zorder=1))
    for k in ["track", "path", "footway", "cycleway", "steps", "pedestrian", "construction", "service", "living_street",
              "residential", "unclassified", "tertiary_link", "tertiary", "secondary", "primary_link", "primary",
              "trunk_link", "trunk", "motorway"]:
        if k in roads:
            c, w = ROAD_W[k]
            ax.add_collection(LineCollection(roads[k], colors="#b9b3a8", linewidths=max(0.3, (w + 2.2) * pt_per_m),
                                             capstyle="round", zorder=2))
    for k in ["track", "path", "footway", "cycleway", "steps", "pedestrian", "construction", "service", "living_street",
              "residential", "unclassified", "tertiary_link", "tertiary", "secondary", "primary_link", "primary",
              "trunk_link", "trunk", "motorway"]:
        if k in roads:
            c, w = ROAD_W[k]
            ax.add_collection(LineCollection(roads[k], colors=c, linewidths=max(0.25, w * pt_per_m),
                                             capstyle="round", zorder=3))
    inb = [r for r, o in bld if not o]
    outb = [r for r, o in bld if o]
    ax.add_collection(PolyCollection(inb, facecolors="#8f8a86", edgecolors="#6f6a66", linewidths=0.15, zorder=4))
    ax.add_collection(PolyCollection(outb, facecolors="#b07a68", edgecolors="#8a5a4a", linewidths=0.15, zorder=4))

    # outside-town shade
    ax.add_patch(PathPatch(shade, facecolor="#6a8fc4", alpha=0.22, edgecolor="none", zorder=5))
    ax.plot([p[0] for p in inner], [p[1] for p in inner], color="#d01020", lw=2.6 * scale, zorder=7,
            solid_joinstyle="round")

    # tile grid
    fs_tile = 5.2 * scale
    for t in tiles:
        tx, ty = t["ix"] * TS, t["iy"] * TS
        ax.add_patch(Rectangle((tx, ty), TS, TS, fill=False, edgecolor="#2a6fd0" if t["in_town"] else "#7a9bd0",
                               lw=0.35 * scale, ls="-", zorder=6, alpha=0.75))
        if scale >= 0.9 or True:
            ax.text(tx + 4, ty + TS - 5, f'{t["ix"]},{t["iy"]}', fontsize=fs_tile, color="#1f4fa0", va="top", ha="left",
                    zorder=8, alpha=0.9)

    # place labels
    def lab(x, y, en, he, size=11, color="#111", bold=True, dy=0):
        s = en + ("\n" + rtl(he) if he else "")
        ax.text(x, y + dy, s, fontsize=size * scale, color=color, ha="center", va="center", zorder=10,
                fontweight="bold" if bold else "normal", linespacing=1.15,
                bbox=dict(boxstyle="round,pad=0.25", fc="white", ec="none", alpha=0.78))

    EN = {"אבן יהודה": "Even Yehuda", "בית יהושע": "Beit Yehoshua", "בני דרור": "Bnei Dror", "הדסים": "Hadassim",
          "כפר נטר": "Kfar Neter", "תל יצחק": "Tel Yitzhak"}
    # ring lists: each entry is a ring (list of points); flatten
    for (kind, name), rings in sorted(named_area.items(), key=lambda kv: kv[0][1]):
        if kind != "residential":
            continue
        # named_area stored extend(ring) -> list of points
        pts = np.array(rings)
        cx, cy = (pts[:, 0].min() + pts[:, 0].max()) / 2, (pts[:, 1].min() + pts[:, 1].max()) / 2
        inside_pts = pts
        lab(cx, cy + (110 if name == "הדסים" else 0), EN.get(name, name), name, size=15, color="#7a1010")
    # other named areas worth showing
    for (kind, name), rings in named_area.items():
        if kind in ("cemetery", "water", "forest", "park") and name:
            pts = np.array(rings)
            cx, cy = (pts[:, 0].min() + pts[:, 0].max()) / 2, (pts[:, 1].min() + pts[:, 1].max()) / 2
            ax.text(cx, cy, rtl(name), fontsize=6.5 * scale, color="#355", ha="center", va="center", zorder=9,
                    bbox=dict(boxstyle="round,pad=0.15", fc="white", ec="none", alpha=0.6))
    # landmarks
    for b in bld_named:
        nm = b["name"]
        if "דרורים" in nm or "אבן יהודה" in nm and "קניון" in nm:
            xs = [p[0] for p in b["ring"]]; ys = [p[1] for p in b["ring"]]
            cx, cy = sum(xs) / len(xs), sum(ys) / len(ys)
            ax.plot([cx], [cy], marker="*", ms=11 * scale, color="#d01020", mec="black", mew=0.5, zorder=11)
            lab(cx, cy - 75, b.get("name_en") or nm, nm, size=9, color="#000")
    for p in pois:
        nm = p.get("name") or ""
        if p["kind"] == "amenity:school" and ("הדסים" in nm or "בית יהושע" in nm):
            ax.plot([p["x"]], [p["y"]], marker="s", ms=6 * scale, color="#ffcc00", mec="black", mew=0.5, zorder=11)
            lab(p["x"], p["y"] - (110 if "הדסים" in nm else 40), p.get("name_en") or nm, nm, size=8, bold=False)
        if p["kind"] == "public_transport:platform" and "צומת הדסים" in nm:
            pass
    # junction label (one)
    hj = [p for p in pois if p.get("name") == "צומת הדסים"]
    if hj:
        hx = sum(p["x"] for p in hj) / len(hj); hy = sum(p["y"] for p in hj) / len(hj)
        lab(hx, hy + 45, "Hadassim Junction", "צומת הדסים", size=8, bold=False)

    # axis ticks on edges (metres)
    for gx in range(int(x0 // 512) * 512, int(x1) + 1, 512):
        ax.text(gx, y0 - PAD + 8, f"{gx} m", fontsize=6 * scale, ha="center", va="bottom", color="#444", zorder=9)
    for gy in range(int(y0 // 512) * 512, int(y1) + 1, 512):
        ax.text(x0 - PAD + 6, gy, f"{gy} m", fontsize=6 * scale, ha="left", va="center", color="#444", zorder=9, rotation=90)

    # north arrow + scale bar (top-left corner, over empty margin)
    ax_ = x0 + 140; ay_ = y1 - 120
    ax.annotate("", xy=(ax_, ay_ + 130), xytext=(ax_, ay_), arrowprops=dict(arrowstyle="-|>", lw=2.2 * scale, color="black"), zorder=12)
    ax.text(ax_, ay_ + 150, "N", fontsize=16 * scale, ha="center", va="bottom", fontweight="bold", zorder=12)
    sb_x, sb_y = x0 + 100, y0 + 90
    for i in range(4):
        ax.add_patch(Rectangle((sb_x + i * 250, sb_y), 250, 18, fc="black" if i % 2 == 0 else "white", ec="black", lw=0.8, zorder=12))
    for i in range(5):
        ax.text(sb_x + i * 250, sb_y + 28, f"{i * 250} m" if i < 4 else "1 km", fontsize=8 * scale, ha="center", va="bottom", zorder=12)

    # legend / title
    ax.text(x1 - 20, y1 + 40, "Even Yehuda: everything in the game data (chunks index, 256 m tiles, labels = ix,iy)",
            fontsize=8.5 * scale, ha="right", va="bottom", zorder=12)
    handles = [
        ("#d01020", "Play area edge" if TRIMMED else "Municipal boundary (OSM 1395619)"),
        ("#6a8fc4", "Shaded blue: 200 m ring (no buildings)" if TRIMMED else "Shaded blue: outside_town margin (500 m)"),
        ("#8f8a86", "Building in town"),
        *([] if TRIMMED else [("#b07a68", "Building in margin (outside_town)")]),
        ("#2a6fd0", "Tile grid 256 m"),
    ]
    lx, ly = x0 + 100, y0 + 230
    for i, (c, t) in enumerate(handles):
        ax.add_patch(Rectangle((lx, ly + i * 80), 50, 40, fc=c, ec="black", lw=0.4, alpha=0.9, zorder=12))
        ax.text(lx + 70, ly + i * 80 + 20, t, fontsize=8 * scale, va="center", zorder=12)

    fig.savefig(path, dpi=dpi, facecolor="white")
    plt.close(fig)
    print("wrote", path)


NAME = "map-after" if TRIMMED else "map-overview"
render(os.path.join(OUT, NAME + ".png"), 4000, 1.0)
render(os.path.join(OUT, NAME + "-small.png"), 1500, 1.15)
