#!/usr/bin/env python3
"""Buildings read from the aerial (specs/added/outlines.json): `add` = missing buildings (our ids, w9000000001 and up), `replace` = better outlines for buildings whose OSM shape is wrong.
Both are aerial-true: they get the picture's own offset (basemap.PAR, +0.25 E, +0.24 N) and never a building move. Run right after apply_alignment.py and before build_records.py --fill. Re-runnable:
an added building that left the list disappears. `pos: "aerial"`. New named buildings go into chunks/protected_ids.json (ids are only ever added there)."""
import json, os, sys
from shapely.geometry import Point, Polygon
from shapely.geometry.polygon import orient
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tilelib as L, basemap as BM

def shifted(ring): return [[BM.rnd(x + BM.PAR[0]), BM.rnd(y + BM.PAR[1])] for x, y in ring]
def ccw(ring):
    if Polygon(ring).exterior.is_ccw: return ring
    raise SystemExit("outline is clockwise: main_facade edges count along a counter-clockwise ring")
def main():
    idx = L.load_index(); tiles = L.load_tiles(idx); J = json.load(open(L.D + "/specs/added/outlines.json")); rec = {b["id"]: b for T in tiles.values() for b in T["buildings"]}; new = {a["id"] for a in J["add"]}
    for T in tiles.values(): T["buildings"] = [b for b in T["buildings"] if not (b["id"].startswith("w9") and len(b["id"]) == 11) and b["id"] not in {r["id"] for r in J["replace"]}]
    for r in J["replace"]:
        b = rec[r["id"]]; b["ring"] = ccw(shifted(r["ring"])); b.pop("holes", None); b["pos"] = "aerial"; L.put_building(tiles, b)
    for a in J["add"]:
        b = rec.get(a["id"], {"id": a["id"], "tier": "landmark"}); b.update({"type": a["type"], "h": a["h"], "height_src": "photo", "height_conf": "guess" if a["conf"] == "guess" else "inferred", "height_rule": "read with the outline (specs/added/outlines.json)", "roof": a["roof"], "roof_src": "photo", "levels": a["levels"], "conf": a["conf"], "outside_town": False, "pos": "aerial", "ring": ccw(shifted(a["ring"]))})
        b["name"] = a.get("name") or a["name_en"]; b["name_en"] = a["name_en"]; L.put_building(tiles, b)
    L.save_tiles(idx, tiles); L.regroup_records(tiles)
    P = json.load(open(L.CH + "/protected_ids.json")); ids = set(P["ids"]); n0 = len(ids)      # same rule as add_overture_places.py: named buildings, named POIs and the buildings that hold them
    for T in tiles.values():
        for b in T["buildings"]:
            if b.get("name"): ids.add(b["id"])
    B = [(b["id"], Polygon(b["ring"])) for T in tiles.values() for b in T["buildings"]]
    for T in tiles.values():
        for p in T["pois"]:
            if not p.get("name"): continue
            ids.add(p["id"]); q = Point(p["x"], p["y"]); ids.update(i for i, g in B if abs(g.bounds[0] - q.x) < 300 and g.contains(q))
    P["ids"] = sorted(ids); s = L.dump(P); open(L.CH + "/protected_ids.json", "wb").write(s); idx["protected_ids"].update({"bytes": len(s), "ids": len(ids)})
    json.dump(idx, open(L.CH + "/index.json", "w"), indent=1, ensure_ascii=False)
    print(f"added {len(new)}, outlines replaced {len(J['replace'])}; protected ids {n0} -> {len(ids)}")
if __name__ == "__main__": main()
