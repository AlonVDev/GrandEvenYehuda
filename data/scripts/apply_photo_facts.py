#!/usr/bin/env python3
"""Apply config/photo_facts.json to the tiles and records of trimmed data (build_records.py does it only for new buildings). Re-runnable; run BEFORE improve_heights.py.
For each building with facts: wall colour (`color`, `color_src: "photo"`), floors (`levels`), roof form (`roof`, `roof_src: "photo"`; the rule roof colour/material is removed),
shape (`shape`, e.g. cylinder) and the same in buildings/ records (`shape`, `color`, `roof`, `floors`, with the fact's conf). Rule-made look fields (style_rule, solar_heaters,
wall_material, roof_material, roof_color) are cleared so improve_defaults.py leaves the building alone. Heights are handled by improve_heights.py (`height_m`)."""
import glob, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tilelib as L
def main():
    FACTS = {k: v for k, v in json.load(open(L.D + "/config/photo_facts.json")).items() if k.startswith(("w", "r"))}
    idx = L.load_index(); tiles = L.load_tiles(idx); hit = {}
    for T in tiles.values():
        for b in T["buildings"]:
            F = FACTS.get(b["id"])
            if not F: continue
            hit[b["id"]] = b
            if F.get("color"): b["color"], b["color_src"] = F["color"]["v"], "photo"
            if F.get("floors"): b["levels"] = F["floors"]["v"]
            if F.get("roof"): b["roof"], b["roof_src"] = F["roof"]["v"], "photo"
            if F.get("shape"): b["shape"] = F["shape"]["v"]
            if F.get("color") or F.get("roof"):
                for k in ("style_rule", "solar_heaters", "equip_src", "wall_material", "roof_material"): b.pop(k, None)
                if F.get("roof") and F["roof"]["v"] == "flat" and b.get("roof_src") == "photo": b.pop("roof_color", None)
    L.save_tiles(idx, tiles); n = 0
    for f in glob.glob(L.D + "/buildings/b_*.json"):
        R = json.load(open(f)); dirty = False
        for r in R["buildings"]:
            b = hit.get(r["id"]); F = FACTS.get(r["id"])
            if not b: continue
            if F.get("color"): r["color"] = {"v": F["color"]["v"], "src": "photo", "conf": F["color"]["conf"]}
            if F.get("floors"): r["floors"] = {"v": F["floors"]["v"], "src": "photo", "conf": F["floors"]["conf"]}
            if F.get("roof"): r["roof"] = {"v": F["roof"]["v"], "src": "photo", "conf": F["roof"]["conf"]}
            if F.get("shape"): r["shape"] = {"v": F["shape"]["v"], "src": "photo", "conf": F["shape"]["conf"]}
            for k in ("style_rule", "solar_heaters"): r.pop(k, None)
            r["visual"] = "photo_facts"; dirty = True; n += 1
        if dirty: json.dump(R, open(f, "w"), ensure_ascii=False, separators=(",", ":"))
    print(len(hit), "buildings with photo facts applied;", n, "records")
if __name__ == "__main__": main()
