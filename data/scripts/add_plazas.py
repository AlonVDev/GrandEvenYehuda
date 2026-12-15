#!/usr/bin/env python3
"""Plaza, pedestrian and parking polygons with surfaces (realistic-world plan, map item 8). Re-runnable on trimmed data, after add_landcover.py (it reads `sport_guess`).
- parking areas: `surface: "asphalt"`, `bay_dir` (degrees, long axis of the lot: the way rows of bays run) and `bays: true` (guess); lots under 120 m2 get no bays.
- pedestrian ways (road kind `pedestrian`) become polygons of kind `pedestrian` (road centreline buffered by half its width, per tile piece), surface `paving_stones`;
  a closed pedestrian way of 40-400 m perimeter also gets its filled inside as kind `plaza` (a square: the Founders' Square ring is one), surface `paving_stones`.
  Pedestrian and plaza areas are added with `src: "derived"` and `road` = the way id, and are rebuilt on every run.
- playground `rubber`; pitches by `sport_guess`: football `grass`, basketball/tennis `acrylic`, pumptrack `asphalt`, other `grass`; sports hall areas none.
- every `surface` here has `surface_src: "rule"` (OSM surface tags were not kept for areas)."""
import math, os, sys
from shapely.geometry import LineString, Polygon, box
from shapely.geometry.polygon import orient
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tilelib as L
rnd = lambda v: round(float(v), 1)
def polys_of(g):
    if g.is_empty: return []
    return [g] if g.geom_type == "Polygon" else [x for x in getattr(g, "geoms", []) if x.geom_type == "Polygon"]
def long_dir(pg):
    co = list(pg.minimum_rotated_rectangle.exterior.coords); e = max(range(4), key=lambda i: math.hypot(co[i + 1][0] - co[i][0], co[i + 1][1] - co[i][1]))
    return round(math.degrees(math.atan2(co[e + 1][1] - co[e][1], co[e + 1][0] - co[e][0])) % 180)
def rec(pg, rid, kind, **kw):
    pg = orient(pg, 1.0); d = {"id": rid, "kind": kind, "ring": [[rnd(x), rnd(y)] for x, y in list(pg.exterior.coords)[:-1]], **kw}
    if pg.interiors: d["holes"] = [[[rnd(x), rnd(y)] for x, y in list(i.coords)[:-1]] for i in pg.interiors]
    return d
def main():
    idx = L.load_index(); tiles = L.load_tiles(idx); n = {"parking": 0, "pedestrian": 0, "plaza": 0, "playground": 0, "pitch": 0}
    for (ix, iy), T in tiles.items():
        T["areas"] = [a for a in T["areas"] if a.get("src") != "derived"]
        tb = box(ix * 256, iy * 256, (ix + 1) * 256, (iy + 1) * 256)
        for a in T["areas"]:
            if a["kind"] == "parking":
                pg = Polygon(a["ring"]).buffer(0); a["surface"] = "asphalt"; a["surface_src"] = "rule"; a["bays"] = pg.area >= 120
                if a["bays"]: a["bay_dir"] = long_dir(pg)
                else: a.pop("bay_dir", None)
                n["parking"] += 1
            elif a["kind"] == "playground": a["surface"] = "rubber"; a["surface_src"] = "rule"; n["playground"] += 1
            elif a["kind"] in ("pitch", "sports") and a.get("sport_guess"):
                a["surface"] = {"basketball": "acrylic", "tennis": "acrylic", "pumptrack": "asphalt"}.get(a["sport_guess"], "grass"); a["surface_src"] = "rule"; n["pitch"] += 1
        add = []
        for r in T["roads"]:
            if r["kind"] != "pedestrian": continue
            ls = LineString(r["pts"])
            for k, pg in enumerate(polys_of(ls.buffer(r["w"] / 2, cap_style=2).intersection(tb))):
                if pg.area < 4: continue
                add.append(rec(pg, f"ped_{r['id']}_{k}", "pedestrian", surface="paving_stones", surface_src="rule", src="derived", road=r["id"].split("_p")[0])); n["pedestrian"] += 1
            if len(r["pts"]) > 8 and r["pts"][0] == r["pts"][-1] and 40 <= ls.length <= 400:
                for k, pg in enumerate(polys_of(Polygon(r["pts"]).buffer(0).intersection(tb))):
                    if pg.area < 30: continue
                    add.append(rec(pg, f"plaza_{r['id']}_{k}", "plaza", surface="paving_stones", surface_src="rule", src="derived", road=r["id"].split("_p")[0])); n["plaza"] += 1
        T["areas"] += add
    L.save_tiles(idx, tiles); print(n)
if __name__ == "__main__": main()
