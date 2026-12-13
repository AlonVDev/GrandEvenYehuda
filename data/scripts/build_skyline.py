"""skyline.json: one small file for the far skyline. Buildings: ring simplified to <=8 points, height, tile. Tiles: 9x9 terrain grid in cm."""
import json, os, zlib, hashlib
from shapely.geometry import Polygon
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
idx = json.load(open(D + "/chunks/index.json")); b_out, t_out = [], []
def simp(ring):
    p = Polygon(ring)
    for tol in (0.3, 0.6, 1.0, 1.6, 2.5, 4.0):
        q = p.simplify(tol)
        if q.geom_type == "Polygon" and len(q.exterior.coords) - 1 <= 8: return [[round(x, 1), round(y, 1)] for x, y in list(q.exterior.coords)[:-1]]
    return [[round(x, 1), round(y, 1)] for x, y in list(p.minimum_rotated_rectangle.exterior.coords)[:-1]]
for t in idx["tiles"]:
    T = json.load(open(f"{D}/chunks/{t['file']}")); n = T["terrain"]["n"]; cm = T["terrain"]["cm"]
    t_out.append({"ix": t["ix"], "iy": t["iy"], "cm9": [cm[r * n + c] for r in range(0, n, (n - 1) // 8) for c in range(0, n, (n - 1) // 8)]})
    for b in T["buildings"]:
        if b["outside_town"] or Polygon(b["ring"]).area < 12: continue
        b_out.append({"id": b["id"], "t": [t["ix"], t["iy"]], "h": b["h"], "ring": simp(b["ring"])})
s = json.dumps({"v": 1, "note": "terrain: 9x9 grid per tile (row 0 = south, col 0 = west, 32 m spacing, cm above sea level); buildings in town only, footprints under 12 m2 omitted", "tiles": t_out, "buildings": b_out}, separators=(",", ":")).encode()
open(D + "/chunks/skyline.json", "wb").write(s)
idx["skyline"] = {"file": "skyline.json", "bytes": len(s), "gzip_bytes": len(zlib.compress(s, 6)), "sha1": hashlib.sha1(s).hexdigest()[:12], "buildings": len(b_out), "tiles": len(t_out)}
json.dump(idx, open(D + "/chunks/index.json", "w"), indent=1, ensure_ascii=False)
print(idx["skyline"])
