#!/usr/bin/env python3
"""Better look defaults for buildings with no photo/OSM information (plan step 4). Re-runnable on trimmed data; run after
improve_heights.py (it reads `height_rule` but never changes heights). Everything here is a RULE, marked `src: rule`,
conf guess, never a fact: the owner/surveyor replace it building by building.
Sets, only where roof_src is guess/rule (not osm/photo) and colour is not from OSM/photo:
  roof (flat|hipped), roof_src "rule", roof_color, color (wall), color_src "rule", wall_material, solar_heaters (+ equip_src "rule"), style_rule (short text).
Local style assumptions (to be checked against photos):
  - walls: white/cream/sand plaster; ~10% Jerusalem-stone cladding on villas; light grey on industrial/commercial sheds.
  - apartment blocks (height_rule block/district_block, type apartments/residential): flat roof, solar heaters + tanks, light concrete roof.
  - houses and villas: red-tile hipped roof where that is the local pattern: old centre (<500 m from the start point; 45% after the GovMap pilot, was 85%) and
    Hadassim 85%, rest of Even Yehuda 65%, Bnei Dror (newer) 45%; otherwise flat roof with parapet, solar heater and tank.
  - sheds/outbuildings: flat metal/concrete roof, no heaters. Industrial/commercial wide sheds: grey walls, grey flat roof.
Neighbourhood comes from the named residential landuse areas (אבן יהודה, בני דרור, הדסים); anything else counts as Even Yehuda."""
import collections, hashlib, json, os, sys
from shapely.geometry import Point, Polygon
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tilelib as L, basemap as BM

START = (850.0, 195.0)
CREAM = [("#F3EEE2", .28), ("#EBE2CC", .27), ("#E6DAC0", .2), ("#F7F5EE", .15), ("#DDD0B6", .10)]       # plaster, light to sand
STONE = [("#D9CBA9", .5), ("#CDBE98", .3), ("#E0D3B2", .2)]                                              # Jerusalem stone cladding
BLOCK_WALL = [("#F1EDE2", .3), ("#EAE2D0", .3), ("#E1D7BF", .15), ("#DCD9D0", .15), ("#E4C9B0", .10)]
SHED_WALL = [("#D8D5CD", .4), ("#C9C6BE", .3), ("#BFC5C8", .2), ("#E4E0D6", .1)]
TILE_ROOF = [("#B5523B", .45), ("#A84B35", .2), ("#C05F42", .2), ("#9E4A38", .1), ("#8A5A44", .05)]
FLAT_ROOF = [("#CFCAC0", .4), ("#C2BDB2", .3), ("#D8D3C9", .2), ("#B3AEA4", .1)]
SHED_ROOF = [("#A9A59C", .5), ("#9A9A96", .3), ("#B9B5AC", .2)]
PITCHED_SHARE = {"core": .45, "hadassim": .85, "main": .65, "bnei_dror": .45}
HOUSEY = ("yes", "house", "detached", "semidetached_house", "villa")

def u(s, salt): return int(hashlib.md5((str(s) + salt).encode()).hexdigest()[:8], 16) / 0xFFFFFFFF
def pick(table, s, salt):
    r, a = u(s, salt), 0
    for v, w in table:
        a += w
        if r <= a: return v
    return table[-1][0]

def main():
    idx = L.load_index(); tiles = L.load_tiles(idx); stat = collections.Counter(); chg = {}; R0 = BM.rings() if BM.exists() else {}
    for k, T in tiles.items():
        hoods = [(Polygon(a["ring"]), a["name"]) for a in T["areas"] if a["kind"] == "residential" and a.get("name") and not a.get("ring_zone")]
        for b in T["buildings"]:
            if b.get("roof_src") in ("osm", "photo") or b.get("color_src") in ("osm", "photo") or (b.get("color") and b.get("color_src") != "rule"): continue
            P0 = Polygon(R0.get(b["id"], b["ring"])); c = P0.centroid; bid = b["id"]; area = P0.area; hr = b.get("height_rule", ""); t = b["type"]
            name = next((n for pg, n in sorted(hoods, key=lambda h: h[0].area) if pg.contains(c)), "אבן יהודה")
            hood = "hadassim" if name == "הדסים" else "bnei_dror" if name == "בני דרור" else "main"
            core = hood == "main" and ((c.x - START[0]) ** 2 + (c.y - START[1]) ** 2) ** .5 < 500
            key = "core" if core else hood
            floors = max(1, round((b["h"] - 0.7) / 3.0)) if b["h"] > 4.5 else 1
            if hr.startswith(("block", "district_block", "by_type: apartments")) or t in ("apartments", "residential"):
                roof, rc, wall, mat, solar, why = "flat", pick(FLAT_ROOF, bid, "rc"), pick(BLOCK_WALL, bid, "w"), "plaster", max(1, round(floors * 0.75)), "apartment block: flat roof with solar heaters"
            elif hr.startswith(("wide_low", "big_public")) or t in ("industrial", "warehouse", "commercial", "retail", "office"):
                roof, rc, wall, mat, solar, why = "flat", pick(SHED_ROOF, bid, "rc"), pick(SHED_WALL, bid, "w"), "plaster", 0, "wide commercial/industrial building: grey flat roof"
            elif hr.startswith(("tiny", "outbuilding")) or t in ("garage", "garages", "shed", "carport", "hut", "roof", "greenhouse"):
                roof, rc, wall, mat, solar, why = "flat", pick(SHED_ROOF, bid, "rc"), pick(CREAM, bid, "w"), "plaster", 0, "outbuilding: flat sheet roof"
            elif t in HOUSEY or hr.startswith(("house", "villa")):
                pitched = u(bid, "p") < PITCHED_SHARE[key]
                stone = u(bid, "s") < .10
                wall, mat = (pick(STONE, bid, "w"), "stone") if stone else (pick(CREAM, bid, "w"), "plaster")
                if pitched: roof, rc, solar, why = "hipped", pick(TILE_ROOF, bid, "rc"), 1, f"{key} house: red-tile hipped roof ({int(PITCHED_SHARE[key]*100)}% local share)"
                else: roof, rc, solar, why = "flat", pick(FLAT_ROOF, bid, "rc"), 1, f"{key} house: flat roof with parapet, solar heater and tank"
            else: continue   # named public types (school, synagogue...) keep their existing rule look
            if b.get("roof_src") == "aerial": roof = b["roof"]      # an added building: its roof was read with the outline, only walls and heaters are rules
            else: b["roof"], b["roof_src"], b["roof_color"] = roof, "rule", rc
            if b["roof_src"] == "rule": b["roof_material"] = "clay_tile" if roof == "hipped" else "concrete" if why.startswith("apartment") else "metal" if why.startswith(("wide", "outbuilding")) else "bitumen"
            b["color"], b["color_src"], b["wall_material"] = wall, "rule", mat
            if solar: b["solar_heaters"] = solar; b["equip_src"] = "rule"
            else: b.pop("solar_heaters", None); b.pop("equip_src", None)
            b["style_rule"] = why; chg[bid] = b; stat[why.split(":")[0] + ":" + roof] += 1
    L.save_tiles(idx, tiles)
    import glob
    n = 0
    for f in glob.glob(L.D + "/buildings/b_*.json"):
        R = json.load(open(f))
        for r in R["buildings"]:
            b = chg.get(r["id"])
            if not b: continue
            r["roof"] = {"v": b["roof"], "src": b["roof_src"], "conf": "inferred" if b["roof_src"] == "aerial" else "guess", "color": b.get("roof_color")}
            r["color"] = {"v": b["color"], "src": "rule", "conf": "guess", "material": b["wall_material"]}
            r["roof"]["material"] = b.get("roof_material")
            if b.get("solar_heaters"): r["solar_heaters"] = {"v": b["solar_heaters"], "src": "rule", "conf": "guess"}
            r["style_rule"] = b["style_rule"]; n += 1
        json.dump(R, open(f, "w"), ensure_ascii=False, separators=(",", ":"))
    print(len(chg), "buildings styled;", n, "records;", dict(stat.most_common()))

if __name__ == "__main__": main()
