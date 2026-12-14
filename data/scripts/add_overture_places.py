#!/usr/bin/env python3
"""Add Overture Maps places inside the play area as POIs (owner decision 2026-12-14, answer 9). Re-runnable.
Input: raw/overture_places.json (fetch_overture_places.py). Output: pois[] in tiles (kind "overture:<category>",
src "overture", conf, protected true), chunks/protected_ids.json, reports/overture_places.md.
Filters (all counted in the report):
  - inside the play area (the ring has no shops), confidence >= MIN_CONF (0.7), not closed;
  - skip if a same-name OSM POI is within 30 m (names compared after removing punctuation/case; bilingual names are split);
  - drop a place that looks like a private person's name only: no business word, no digit, 2-3 words (no repeated word, not starting with the Hebrew article), and either a
    professional/personal-service category or no category (names with a business word, such as a clinic or a shop, stay);
  - same name within 30 m among Overture places: keep the higher confidence.
Every added POI carries protected:true and goes into chunks/protected_ids.json together with all other named POIs and
the buildings that hold them: no crime or fight may target them."""
import json, os, re, sys
from pyproj import Transformer
from shapely.geometry import Point, Polygon
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tilelib as L

MIN_CONF, NEAR = 0.7, 30.0
PARAM = json.load(open(L.D + "/config/params.json")); O = PARAM["origin"]
fwd = Transformer.from_crs("EPSG:4326", f"+proj=tmerc +lat_0={O['lat']} +lon_0={O['lon']} +k=1 +x_0=0 +y_0=0 +datum=WGS84 +units=m", always_xy=True)
# words that make a name a business or place, not a person (Hebrew and English)
BIZ = set("""קליניקה קליניקת מרכז חנות מספרת מסעדת מסעדה קפה בית גן מוסך סוכנות סוכנויות נדלן נדל"ן בעמ בע"מ סטודיו בוטיק פיצה
 מאפיית מכון מרפאת מרפאה משרד משרדי אולפני אולפן ספרייה הספרייה בנק קניון סופר מחסן משתלת משתלה צמיגי אופטיקה פרחי חצר מגדל
 שירותי שירות ייצוא יבוא עיצוב הדפסות הוצאה חברת קבוצת ארגון עמותת מועצה בית-ספר ספר גנון מעון פיזיותרפיה פילאטיס יוגה
 אבן spaces innovate clinic studio shop store salon cafe coffee pizza bar restaurant gym fitness school kindergarten center centre garage market
 boutique design agency ltd real estate marketing group bakery pharmacy optic bank mall village club car wash hair barber""".split())
PERSONISH_CATS = {None, "attorney_or_law_firm", "professional_service", "financial_service", "real_estate_service", "personal_or_beauty_service",
                  "wellness_service", "animal_or_pet_service", "behavioral_or_mental_health_clinic", "physical_medicine_and_rehabilitation",
                  "complementary_and_alternative_medicine", "b2b_office_and_professional_service", "home_service", "technical_service",
                  "media_service", "fitness_studio", "sport_or_recreation_club", "event_or_party_service", "education_service"}
def norm(s): return re.sub(r"[\s\-–_.,'\"״׳`’()/|]+", "", (s or "").casefold())
def parts(s):
    ps = [p.strip() for p in re.split(r"\s+[-–/|]\s+|\s*/\s*", s or "") if p.strip()]
    return ps or ([s] if s else [])
def looks_like_person(name, cat):
    if cat not in PERSONISH_CATS: return False
    toks = re.findall(r"[^\s\-–,.|/()]+", name)
    if not (2 <= len(toks) <= 3) or re.search(r"\d", name): return False        # a single word is a brand, not "first last"
    if len({t.casefold() for t in toks}) < len(toks) or toks[0].startswith("ה"): return False   # repeated word or definite article: a brand or noun
    return not any(t.casefold() in BIZ or t.strip('"״') in BIZ for t in toks)
def he_en(name):
    ps = parts(name); he = [p for p in ps if re.search(r"[֐-׿]", p)]; en = [p for p in ps if re.search(r"[A-Za-z]", p) and not re.search(r"[֐-׿]", p)]
    if he and en: return " - ".join(he), " - ".join(en)
    if en: return " - ".join(en), " - ".join(en)
    return name, None

def main():
    idx = L.load_index(); tiles = L.load_tiles(idx)
    PA = Polygon(idx["playarea"]["polygon"])
    src = json.load(open(L.D + "/raw/overture_places.json")); release = src["release"]
    for T in tiles.values(): T["pois"] = [p for p in T["pois"] if p.get("src") != "overture"]   # re-runnable
    osm = [p for T in tiles.values() for p in T["pois"] if p.get("name")]
    osm_n = [({norm(x) for x in parts(p["name"]) + parts(p.get("name_en"))} - {""}, p["x"], p["y"]) for p in osm]
    stat = {"in_box": len(src["places"]), "outside_play_area": 0, "low_confidence": 0, "closed": 0, "same_name_osm_poi_within_30m": 0,
            "person_name_only": 0, "duplicate_overture": 0, "no_name": 0}
    dropped_person, dropped_osm, kept = [], [], []
    for pl in sorted(src["places"], key=lambda p: -p["conf"]):
        x, y = fwd.transform(pl["lon"], pl["lat"])
        if not PA.contains(Point(x, y)): stat["outside_play_area"] += 1; continue
        if pl["conf"] < MIN_CONF: stat["low_confidence"] += 1; continue
        if pl.get("status") in ("closed", "permanently_closed"): stat["closed"] += 1; continue
        name = (pl["name"] or "").strip()
        if not name: stat["no_name"] += 1; continue
        names = {norm(p) for p in parts(name)} - {""}
        if any(names & n and ((x - px) ** 2 + (y - py) ** 2) ** .5 <= NEAR for n, px, py in osm_n):
            stat["same_name_osm_poi_within_30m"] += 1; dropped_osm.append(name); continue
        if looks_like_person(name, pl["cat"]): stat["person_name_only"] += 1; dropped_person.append(f"{name} [{pl['cat']}]"); continue
        if any(k["names"] & names and ((x - k["x"]) ** 2 + (y - k["y"]) ** 2) ** .5 <= NEAR for k in kept):
            stat["duplicate_overture"] += 1; continue
        kept.append({"names": names, "x": x, "y": y, "pl": pl, "name": name})
    for k in kept:
        pl = k["pl"]; he, en = he_en(k["name"]); ix, iy = int(k["x"] // 256), int(k["y"] // 256)
        poi = {"id": "ov_" + pl["id"][:13], "kind": "overture:" + (pl["cat"] or "place"), "x": round(k["x"], 1), "y": round(k["y"], 1), "name": he}
        if en and en != he: poi["name_en"] = en
        elif en: poi["name_en"] = en
        poi.update({"src": "overture", "conf": round(pl["conf"], 2), "protected": True, "overture_id": pl["id"]})
        tiles[(ix, iy)]["pois"].append(poi)
    L.save_tiles(idx, tiles)
    # protected ids: every named POI, named building, and the building holding a named POI (same rule as the game's protectedIds)
    ids = set()
    for T in tiles.values():
        for b in T["buildings"]:
            if b.get("name"): ids.add(b["id"])
        for p in T["pois"]:
            if not p.get("name"): continue
            ids.add(p["id"])
            pt = Point(p["x"], p["y"])
            for b in T["buildings"]:
                if Polygon(b["ring"]).contains(pt): ids.add(b["id"]); break
    ov = sorted(p["id"] for T in tiles.values() for p in T["pois"] if p.get("src") == "overture")
    pj = {"v": 1, "note": "Ids that no crime or fight may target: named buildings, named POIs (OSM and Overture) and the buildings that hold them. Same rule as protectedIds() in src/world/mesher.ts.",
          "overture_release": release, "ids": sorted(ids), "overture_poi_ids": ov}
    s = L.dump(pj); open(L.CH + "/protected_ids.json", "wb").write(s)
    credit = "Shop names: places data (c) Overture Maps Foundation (release " + release + "), CDLA Permissive 2.0 (Meta, Microsoft and other sources). https://docs.overturemaps.org"
    idx["attribution"] = [a for a in idx["attribution"] if not a.startswith("Shop names: places data")] + [credit]
    idx["protected_ids"] = {"file": "protected_ids.json", "bytes": len(s), "ids": len(ids), "overture": len(ov)}
    json.dump(idx, open(L.CH + "/index.json", "w"), indent=1, ensure_ascii=False)
    import collections
    cats = collections.Counter(p["kind"] for T in tiles.values() for p in T["pois"] if p.get("src") == "overture")
    rep = f"""# Overture places added (data/scripts/add_overture_places.py)
Release {release}, confidence >= {MIN_CONF}. Places in the town box: {stat['in_box']}. Added: {len(ov)}.
Dropped: {', '.join(f'{k} {v}' for k, v in stat.items() if k != 'in_box')}.
Protected ids total: {len(ids)} (all {len(ov)} Overture POIs included), file chunks/protected_ids.json.
Person-name-only filter: no business word, no digit, 2-3 words (no repeated word, no leading Hebrew article), category professional/personal or missing. Dropped for that: {len(dropped_person)}:
""" + "\n".join(f"- {n}" for n in dropped_person) + "\n\nDropped as same-name OSM POI within 30 m: " + "; ".join(dropped_osm) + "\n\nBy category: " + str(dict(cats.most_common())) + "\n"
    open(L.D + "/reports/overture_places.md", "w").write(rep)
    print(len(ov), "added;", stat, "protected", len(ids))
if __name__ == "__main__": main()
