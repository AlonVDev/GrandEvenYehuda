#!/usr/bin/env python3
"""Fill the 3 terrain-only ring tiles with roads and land-use areas (owner answer 11). Re-runnable, runs on trimmed data.
Source: raw/ring_overture.json (fetch_ring_overture.py). OSM/Overpass is not reachable from this environment, so the
OSM-derived Overture transportation and land_use layers are used instead (same OSM origin, ODbL). Only the ring zone
(200 m strip outside the play area) of those tiles is filled; no buildings, no POIs. Records get `ring: true` (roads) or
`ring_zone: true` (areas) and `src: "overture"`. Generated sidewalks use the same rule as build_tiles.py for road classes
that get sidewalks. Road-graph edges are not added (ring roads are decor in the game)."""
import json, os, sys
from shapely import wkt
from shapely.geometry import LineString, Polygon, box
from shapely.geometry.polygon import orient
from shapely.ops import unary_union
from pyproj import Transformer
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tilelib as L

PARAM = json.load(open(L.D + "/config/params.json")); O = PARAM["origin"]
fwd = Transformer.from_crs("EPSG:4326", f"+proj=tmerc +lat_0={O['lat']} +lon_0={O['lon']} +k=1 +x_0=0 +y_0=0 +datum=WGS84 +units=m", always_xy=True)
from shapely.ops import transform as _tr
tf = lambda g: _tr(lambda x, y, z=None: fwd.transform(x, y), g)
CLASS = {"motorway": "motorway", "trunk": "trunk", "primary": "primary", "secondary": "secondary", "tertiary": "tertiary", "residential": "residential",
         "living_street": "living_street", "service": "service", "unclassified": "unclassified", "pedestrian": "pedestrian", "footway": "footway",
         "steps": "steps", "path": "path", "bridleway": "path", "cycleway": "cycleway", "track": "track", "driveway": "service", "alley": "service",
         "parking_aisle": "service"}
LANDUSE = {"farmland": "farmland", "orchard": "farmland", "vineyard": "farmland", "plant_nursery": "farmland", "greenhouse_horticulture": "farmland",
           "park": "park", "garden": "park", "grass": "grass", "meadow": "grass", "forest": "forest", "wood": "forest", "residential": "residential",
           "industrial": "industrial", "commercial": "commercial", "retail": "commercial", "cemetery": "cemetery", "military": "military",
           "recreation_ground": "park", "playground": "playground", "pitch": "pitch"}
rnd = lambda v: round(float(v), 1)
def lines_of(g): return [g] if g.geom_type == "LineString" else [x for x in getattr(g, "geoms", []) if x.geom_type == "LineString"]
def polys_of(g): return [g] if g.geom_type == "Polygon" else [x for x in getattr(g, "geoms", []) if x.geom_type == "Polygon"]

def main():
    idx = L.load_index(); tiles = L.load_tiles(idx)
    if "playarea" not in idx: sys.exit("run after trim_to_playarea.py")
    P = Polygon(idx["playarea"]["polygon"]); RZ = P.buffer(idx["playarea"]["ring_m"], join_style=2).difference(P)
    src = json.load(open(L.D + "/raw/ring_overture.json"))
    sw = PARAM["sidewalk"]; rep = []
    for key, rec in src["tiles"].items():
        ix, iy = map(int, key.split(",")); T = tiles[(ix, iy)]; tb = box(ix * 256, iy * 256, (ix + 1) * 256, (iy + 1) * 256); zone = RZ.intersection(tb)
        T["roads"] = [r for r in T["roads"] if r.get("src") != "overture"]; T["sidewalks"] = [r for r in T["sidewalks"] if r.get("src_run") != "overture"]
        T["areas"] = [a for a in T["areas"] if a.get("src") != "overture"]
        roads = []
        for s in rec["segment"]:
            if s["subtype"] != "road" or s["class"] not in CLASS: continue
            g = tf(wkt.loads(s["wkt"])).intersection(zone); pieces = [p for p in lines_of(g) if p.length >= 2]
            for k, p in enumerate(pieces):
                kind = CLASS[s["class"]]
                r = {"id": "ov_" + s["id"][:13] + (f"_p{k}" if len(pieces) > 1 else ""), "kind": kind, "w": PARAM["road_width_m"].get(kind, 4),
                     "pts": [[rnd(x), rnd(y)] for x, y in p.coords], "ring": True, "src": "overture"}
                if s.get("names"): r["name"] = s["names"]
                roads.append(r)
        gen = []
        if roads:
            surf = unary_union([LineString(r["pts"]).buffer(r["w"] / 2) for r in roads])
            for r in roads:
                if r["kind"] not in sw["generated_for"]: continue
                off = r["w"] / 2 + sw["gap_m"] + sw["width_m"] / 2
                for side in (1, -1):
                    for seg in lines_of(LineString(r["pts"]).offset_curve(off * side)):
                        for pc in lines_of(seg.difference(surf.difference(LineString(r["pts"]).buffer(r["w"] / 2 + 0.5)))):
                            if pc.length >= 3: gen.append({"id": f"g{r['id']}{'l' if side > 0 else 'r'}", "kind": "sidewalk", "w": sw["width_m"], "pts": [[rnd(x), rnd(y)] for x, y in pc.coords], "ring": True, "src": "generated", "src_run": "overture"})
        areas = []
        for a in rec["land_use"]:
            kind = LANDUSE.get(a["class"])
            if not kind: continue
            for k, pg in enumerate(polys_of(tf(wkt.loads(a["wkt"])).intersection(zone))):
                if pg.area < 20: continue
                pg = orient(pg, 1.0)
                d = {"id": "ov_" + a["id"][:13] + f"_p{k}", "kind": kind, "ring": [[rnd(x), rnd(y)] for x, y in list(pg.exterior.coords)[:-1]], "ring_zone": True, "src": "overture"}
                if pg.interiors: d["holes"] = [[[rnd(x), rnd(y)] for x, y in list(i.coords)[:-1]] for i in pg.interiors]
                areas.append(d)
        T["roads"] += roads; T["sidewalks"] += gen; T["areas"] += areas
        if roads or gen or areas: T.pop("empty", None)
        else: T["empty"] = True
        e = next(e for e in idx["tiles"] if (e["ix"], e["iy"]) == (ix, iy)); e["empty"] = bool(T.get("empty"))
        rep.append(f"({ix},{iy}): ring zone {zone.area:.0f} m2; roads {len(roads)}, sidewalks {len(gen)}, areas {len(areas)}")
    L.save_tiles(idx, tiles, only={tuple(map(int, k.split(","))) for k in src["tiles"]})
    print("; ".join(rep))
if __name__ == "__main__": main()
