import json, os, collections
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
i = json.load(open(f"{D}/chunks/index.json")); c = collections.Counter(); named = []
for t in i["tiles"]:
    T = json.load(open(f"{D}/chunks/{t['file']}"))
    for b in T["buildings"]:
        if b["outside_town"]: continue
        c["total"] += 1; c["h_" + b["height_src"]] += 1; c["roof_" + b["roof_src"]] += 1; c["tier_" + b["tier"]] += 1
        c["color_known"] += "color" in b; c["name"] += "name" in b
        if b["tier"] == "landmark": named.append(b.get("name") or b["id"])
open(f"{D}/reports/phase2_coverage.md", "w").write(f"""# Phase 2 coverage (buildings inside the town boundary)
Total buildings: {c['total']}
- Height from OSM (levels/height tag): {c['h_osm']}; guessed from type and footprint: {c['h_guess']}; floors read by eye on the aerial (a guess): {c['h_aerial']}
- Roof shape from OSM: {c['roof_osm']}; guessed: {c['roof_guess']}; read on the aerial with the outline: {c['roof_aerial']}
- Colour known: {c['color_known']}; named: {c['name']}
- Provisional tiers: landmark {c['tier_landmark']}, main street {c['tier_main']}, rest {c['tier_rest']}
- Real visual information (photo-based): 0. No photos yet; every shape is an OSM footprint, everything else is a guess.
Landmark candidates: {', '.join(named)}
""")
