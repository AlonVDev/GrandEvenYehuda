#!/usr/bin/env python3
"""Buildings read from the aerial (specs/added/outlines.json): `gone` = buildings that no longer stand (checked twice on the 2026 aerial, removal approved by the lead 2026-12-22), taken out first;
`replace` = better outlines for buildings whose OSM shape is wrong; `add` = missing buildings (our ids, w9000000001 and up). Outlines are aerial-true: they get the picture's own offset
(basemap.PAR, +0.25 E, +0.24 N) and never a building move. Run right after apply_alignment.py and before build_records.py --fill. Re-runnable: an added building that left the list disappears, one that
left `gone` comes back (apply_alignment.py restores it from the base). `pos: "aerial"`. An added building keeps the source of its reading (`src`: "photo" or "aerial"; an aerial height is floors
estimated by eye, `height_conf: "guess"`), the roof colour of its spec, and the normal tier (main within 35 m of a named main street, else rest); only the photo ones are landmarks.
`areas` = ground areas seen where a wrong outline stood (a pool, a garden; one tile each). An id in `gone` or `replace` that is not in data/base stops the build: a typing mistake must not pass in silence.
New named buildings go into chunks/protected_ids.json (ids are only ever added there; a protected building in `gone` stops the build)."""
import collections, json, os, sys
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tilelib as L, basemap as BM
MAIN = {"primary", "secondary", "tertiary", "trunk"}

def shifted(ring): return [[BM.rnd(x + BM.PAR[0]), BM.rnd(y + BM.PAR[1])] for x, y in ring]
def spec_roof(i):
    """roof colour and material of the spec's main part"""
    p = f"{L.D}/specs/{i}.json"; r = (json.load(open(p)).get("parts") or [{}])[0].get("roof", {}) if os.path.exists(p) else {}
    return {k: r[q]["v"] for k, q in (("roof_color", "colour"), ("roof_material", "material")) if q in r}
def ccw(ring):
    if Polygon(ring).exterior.is_ccw: return ring
    raise SystemExit("outline is clockwise: main_facade edges count along a counter-clockwise ring")
def main():
    idx = L.load_index(); tiles = L.load_tiles(idx); J = json.load(open(L.D + "/specs/added/outlines.json")); rec = {b["id"]: b for T in tiles.values() for b in T["buildings"]}; new = {a["id"] for a in J["add"]}
    gone = {g["id"] for g in J["gone"]}; known = set(BM.rings()) | new; unknown = sorted(i for k in ("gone", "replace") for i in (x["id"] for x in J[k]) if i not in known)
    if unknown: raise SystemExit(f"outlines.json: ids that are not in our data: {unknown}")
    twice = [i for i, n in collections.Counter(x["id"] for k in ("gone", "replace") for x in J[k]).items() if n > 1]
    if twice: raise SystemExit(f"outlines.json: listed twice in gone / replace: {twice}")
    bad = gone & set(json.load(open(L.CH + "/protected_ids.json"))["ids"])
    if bad: raise SystemExit(f"protected buildings listed as gone: {sorted(bad)}")
    n_gone = sum(b["id"] in gone for T in tiles.values() for b in T["buildings"])
    for T in tiles.values(): T["buildings"] = [b for b in T["buildings"] if b["id"] not in gone]
    main = unary_union([LineString(r["pts"]) for T in tiles.values() for r in T["roads"] if r["kind"] in MAIN and r.get("name") and not r.get("ring")]).buffer(35)
    for T in tiles.values(): T["buildings"] = [b for b in T["buildings"] if not (b["id"].startswith("w9") and len(b["id"]) == 11) and b["id"] not in {r["id"] for r in J["replace"]}]
    for r in J["replace"]:
        b = rec[r["id"]]; b["ring"] = ccw(shifted(r["ring"])); b.pop("holes", None); b["pos"] = "aerial"; L.put_building(tiles, b)
    for a in J["add"]:
        ring = ccw(shifted(a["ring"])); photo = a["src"] == "photo"; b = rec.get(a["id"], {"id": a["id"]})
        b.update({"tier": b.get("tier") or ("landmark" if photo else "main" if main.intersects(Polygon(ring).centroid) else "rest"), "type": a["type"], "roof": a["roof"], "roof_src": a["src"], "levels": a["levels"], "conf": a["conf"], "outside_town": False, "pos": "aerial", "ring": ring, **({} if photo else spec_roof(a["id"]))})
        b.update({"h": a["h"], "height_src": a["src"], "height_conf": "inferred" if photo and a["conf"] != "guess" else "guess", "height_rule": "read with the outline (specs/added/outlines.json)"})
        for k in ("name", "name_en"): b.pop(k, None)
        if a.get("name") or a.get("name_en"): b["name"] = a.get("name") or a["name_en"]; b["name_en"] = a.get("name_en") or a["name"]
        L.put_building(tiles, b)
    mine = {a["id"] for a in J.get("areas", [])}
    for T in tiles.values(): T["areas"] = [a for a in T["areas"] if a["id"] not in mine]
    for a in J.get("areas", []):
        ring = ccw(shifted(a["ring"])); ks = {(int(x // 256), int(y // 256)) for x, y in ring}
        if len(ks) > 1: raise SystemExit(f"area {a['id']} crosses a tile border: split it")
        tiles[ks.pop()]["areas"].append({"id": a["id"], "kind": a["kind"], "ring": ring, "src": "aerial"})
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
    print(f"gone {len(gone)} (taken out now {n_gone}), added {len(new)}, outlines replaced {len(J['replace'])}; protected ids {n0} -> {len(ids)}")
if __name__ == "__main__": main()
