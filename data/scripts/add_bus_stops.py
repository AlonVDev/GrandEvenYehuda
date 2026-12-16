#!/usr/bin/env python3
"""Bus stops (realistic-world plan, map item 6). Re-runnable on trimmed data, after road_attrs.py. Tile field `bus_stops[]` from the OSM platform/bus-stop POIs:
 {id, poi (POI id), x, y, name?, road (way id), side "left"|"right" (of the road direction), facing (degrees: direction from the stop toward the road, the way passengers look),
  shelter: bool, shelter_src: "rule", bench: bool, ring_zone?: true, src: "osm", conf}.
Position = the OSM platform point, moved to 1.2 m behind the kerb if it lies on or within 0.8 m of the road surface. The nearest car road within 25 m is used, else none (stop kept
with road null, side null, facing null). Shelter and bench are RULE GUESSES (OSM shelter tags were not kept): a shelter (and a bench) on stops beside tertiary or larger roads; otherwise a pole only. Replace from photos later."""
import collections, math, os, sys
from shapely.geometry import LineString, Point
from shapely.ops import nearest_points
from shapely.strtree import STRtree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tilelib as L
CAR = {"motorway", "motorway_link", "trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link", "tertiary", "tertiary_link", "unclassified", "residential", "living_street", "service"}
MAIN = {"trunk", "primary", "secondary", "tertiary"}
rnd = lambda v: round(float(v), 1)
def main():
    idx = L.load_index(); tiles = L.load_tiles(idx)
    roads = [(r, LineString(r["pts"])) for T in tiles.values() for r in T["roads"] if r["kind"] in CAR and not r.get("tunnel") and not r.get("bridge")]
    rt = STRtree([g for _, g in roads]); n = collections.Counter()
    for T in tiles.values(): T["bus_stops"] = []
    for T in list(tiles.values()):
        for p in T["pois"]:
            if p["kind"] not in ("public_transport:platform", "highway:bus_stop"): continue
            pt = Point(p["x"], p["y"]); best = None
            for j in rt.query(pt.buffer(25)):
                d = roads[j][1].distance(pt)
                if d <= 25 and (best is None or d < best[0]): best = (d, j)
            rec = {"id": "bs_" + p["id"], "poi": p["id"], "x": p["x"], "y": p["y"], "src": "osm", "conf": "known"}
            if p.get("name"): rec["name"] = p["name"]
            if p.get("ring"): rec["ring_zone"] = True
            if best:
                r, g = roads[best[1]]; s = g.project(pt); c = g.interpolate(s); c2 = g.interpolate(min(g.length, s + 1)); c0 = g.interpolate(max(0, s - 1))
                tx, ty = c2.x - c0.x, c2.y - c0.y; tl = math.hypot(tx, ty) or 1; nx, ny = -ty / tl, tx / tl
                side = (pt.x - c.x) * nx + (pt.y - c.y) * ny; sg = 1 if side >= 0 else -1
                eo = L.edge_off(r, "left" if sg > 0 else "right")
                if best[0] < eo + 0.8: rec["x"], rec["y"] = rnd(c.x + nx * sg * (eo + 1.2)), rnd(c.y + ny * sg * (eo + 1.2)); rec["moved"] = True
                rec.update({"road": r["id"].split("_p")[0], "side": "left" if sg > 0 else "right", "facing": round(math.degrees(math.atan2(-ny * sg, -nx * sg)), 1)})
                rec["shelter"] = bool(r["kind"] in MAIN); rec["bench"] = rec["shelter"]
            else: rec.update({"road": None, "side": None, "facing": None, "shelter": False, "bench": False})
            rec["shelter_src"] = "rule"; tk = (int(rec["x"] // 256), int(rec["y"] // 256))
            if tk in tiles: tiles[tk]["bus_stops"].append(rec); n["stops"] += 1; n["with road"] += bool(best); n["shelter"] += rec["shelter"]
    L.save_tiles(idx, tiles); print(dict(n))
if __name__ == "__main__": main()
