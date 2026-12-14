"""skyline.json: one small file for the far skyline. Buildings: ring simplified to <=8 points, height, tile. Tiles: 9x9 terrain grid in cm."""
import json, math, os, zlib, hashlib
from PIL import Image, ImageDraw
from shapely.geometry import Polygon
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
idx = json.load(open(D + "/chunks/index.json")); b_out, t_out = [], []
# Ground colour per tile (request: far ground and fog match fields/orchards/parks). Same palette and paint order as the game's
# ground texture (src/world/bake.ts AREA_COLOR / ORDER / BASE_GROUND), rasterised at 2 m per pixel; roads and buildings are not painted.
AREA_COLOR = {"farmland": "#c8b97c", "residential": "#c9c4a2", "commercial": "#c8c0b0", "industrial": "#b6b0a5", "education": "#cfc4a4",
  "religious": "#cfc4a4", "military": "#aaa780", "railway": "#a59b8c", "construction": "#bba077", "cemetery": "#9fae7f",
  "grass": "#93bd5d", "park": "#82b451", "nature": "#93a862", "scrub": "#a1a763", "forest": "#6a9645", "sports": "#82b451",
  "pitch": "#5fa24a", "playground": "#d8b88a", "parking": "#8d8c88", "square": "#d6cfbf", "sand": "#e1d3a0", "rock": "#a9a49b",
  "pool": "#5ec4e6", "water": "#4f97c9"}
ORDER = ["farmland", "residential", "commercial", "industrial", "education", "religious", "military", "railway", "construction",
  "cemetery", "grass", "nature", "scrub", "forest", "park", "sports", "pitch", "playground", "parking", "square", "sand", "rock", "pool", "water"]
BASE_GROUND = "#c6b98e"
def ground_colour(T):
    n = 128; x0, y0, x1, y1 = T["bounds"]; im = Image.new("P", (n, n), 0)
    kinds = ["base"] + ORDER; pal = [BASE_GROUND] + [AREA_COLOR[k] for k in ORDER]
    im.putpalette([c for h in pal for c in (int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16))]); d = ImageDraw.Draw(im)
    px = lambda ring: [((x - x0) / 2, (y1 - y) / 2) for x, y in ring]
    for a in sorted((a for a in T["areas"] if a["kind"] in AREA_COLOR), key=lambda a: ORDER.index(a["kind"])):
        c = ORDER.index(a["kind"]) + 1
        d.polygon(px(a["ring"]), fill=c)
        for h in a.get("holes") or []: d.polygon(px(h), fill=0)   # holes show what is below (approximation of evenodd)
    cnt = im.histogram()[:len(kinds)]
    rgb = [sum(int(pal[i][k:k + 2], 16) * cnt[i] for i in range(len(kinds))) / (n * n) for k in (1, 3, 5)]
    use = kinds[max(range(len(kinds)), key=lambda i: cnt[i])]
    r_trees = T.get("trees_v2") or []; canopy = sum(math.pi * r * r for _, _, r in r_trees) / 65536.0   # in-play-area trees only
    return "#%02x%02x%02x" % tuple(round(v) for v in rgb), use, round(min(canopy, 1.0), 3)

def simp(ring):
    p = Polygon(ring)
    for tol in (0.3, 0.6, 1.0, 1.6, 2.5, 4.0):
        q = p.simplify(tol)
        if q.geom_type == "Polygon" and len(q.exterior.coords) - 1 <= 8: return [[round(x, 1), round(y, 1)] for x, y in list(q.exterior.coords)[:-1]]
    return [[round(x, 1), round(y, 1)] for x, y in list(p.minimum_rotated_rectangle.exterior.coords)[:-1]]
for t in idx["tiles"]:
    T = json.load(open(f"{D}/chunks/{t['file']}")); n = T["terrain"]["n"]; cm = T["terrain"]["cm"]
    col, use, tree = ground_colour(T)
    t_out.append({"ix": t["ix"], "iy": t["iy"], "cm9": [cm[r * n + c] for r in range(0, n, (n - 1) // 8) for c in range(0, n, (n - 1) // 8)], "col": col, "use": use, "tree": tree})
    for b in T["buildings"]:
        if b["outside_town"] or Polygon(b["ring"]).area < 12: continue
        b_out.append({"id": b["id"], "t": [t["ix"], t["iy"]], "h": b["h"], "ring": simp(b["ring"])})
s = json.dumps({"v": 1, "note": "col = average ground colour of the tile from land use (same palette as the game ground texture, roads and buildings not painted), use = dominant land-use kind (base = none), tree = canopy fraction 0-1 of in-play-area trees; terrain: 9x9 grid per tile (row 0 = south, col 0 = west, 32 m spacing, cm above sea level); buildings in town only, footprints under 12 m2 omitted", "tiles": t_out, "buildings": b_out}, separators=(",", ":")).encode()
open(D + "/chunks/skyline.json", "wb").write(s)
idx["skyline"] = {"file": "skyline.json", "bytes": len(s), "gzip_bytes": len(zlib.compress(s, 6)), "sha1": hashlib.sha1(s).hexdigest()[:12], "buildings": len(b_out), "tiles": len(t_out)}
json.dump(idx, open(D + "/chunks/index.json", "w"), indent=1, ensure_ascii=False)
print(idx["skyline"])
