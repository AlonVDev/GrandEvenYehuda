#!/usr/bin/env python3
"""English names for Overture POIs that have only a Hebrew name (request 8). Re-runnable; run after add_overture_places.py.
Sources, in order (a name is only taken from data, never translated or transliterated):
  1. Overture names.rules with language en (`name_en_src: "overture_rules_en"`) or names.common en (`overture_common_en`)
  2. Overture brand name in Latin script (`overture_brand`)
  3. a same-name OSM POI within 30 m that has name:en (`osm_name_en`)
Otherwise name_en stays unset and the game shows the Hebrew name. Report: reports/overture_english.md"""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tilelib as L
LATIN = re.compile(r"^[A-Za-z0-9 .,'&\-+!/()]+$")
def main():
    idx = L.load_index(); tiles = L.load_tiles(idx)
    raw = {p["id"]: p for p in json.load(open(L.D + "/raw/overture_places.json"))["places"]}
    osm = [p for T in tiles.values() for p in T["pois"] if p.get("src") != "overture" and p.get("name") and p.get("name_en")]
    norm = lambda s: re.sub(r"[\s\-'\".,]+", "", (s or "").casefold())
    cnt = {"overture_rules_en": 0, "overture_common_en": 0, "overture_brand": 0, "osm_name_en": 0}; hebrew_only = 0; total = 0; left = []
    for T in tiles.values():
        for p in T["pois"]:
            if p.get("src") != "overture": continue
            if p.get("name_en_src") and p["name_en_src"] != "overture_primary": p.pop("name_en", None); p.pop("name_en_src", None)    # re-run
            if p.get("name_en") and not p.get("name_en_src"): p["name_en_src"] = "overture_primary"      # Latin part of the primary name
            if not re.search(r"[֐-׿]", p["name"]): continue      # name itself is Latin: the game shows it as is
            total += 1
            if p.get("name_en"): continue
            r = raw.get(p["overture_id"], {}); en = src = None
            for x in r.get("rules") or []:
                if x.get("language") == "en" and x.get("value") and LATIN.match(x["value"]): en, src = x["value"], "overture_rules_en"; break
            if not en and isinstance(r.get("common"), dict) and r["common"].get("en"): en, src = r["common"]["en"], "overture_common_en"
            if not en:
                for b in (r.get("brand"), (r.get("brand_common") or {}).get("en") if isinstance(r.get("brand_common"), dict) else None):
                    if b and LATIN.match(b): en, src = b, "overture_brand"; break
            if not en:
                for o in osm:
                    if norm(o["name"]) == norm(p["name"]) and ((o["x"] - p["x"]) ** 2 + (o["y"] - p["y"]) ** 2) ** .5 <= 30: en, src = o["name_en"], "osm_name_en"; break
            if en: p["name_en"], p["name_en_src"] = en, src; cnt[src] += 1
            else: hebrew_only += 1; left.append(p["name"])
    L.save_tiles(idx, tiles)
    rep = f"# Overture English names (add_overture_english.py)\nOverture POIs with a Hebrew name and no Latin part in the primary name: {total}. English name found: {sum(cnt.values())} {cnt}. Left Hebrew-only: {hebrew_only}.\n"
    open(L.D + "/reports/overture_english.md", "w").write(rep); print(rep)
if __name__ == "__main__": main()
