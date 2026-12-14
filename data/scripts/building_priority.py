#!/usr/bin/env python3
"""Priority list for the building specs (docs/plans/buildings.md step 3). Re-runnable, reads trimmed tiles + buildings/ records.
Output: reports/building_priority.csv and reports/building_priority.md (top 30 and counts per band).
Bands (plan order): A landmark with photo | B main street with photo | C other with photo | D main street no photo | E rest.
  "photo" = a Commons photo matched by coordinates (record `photos`) or inspected facts in config/photo_facts.json.
Information score (what we already know): 4 photo_facts entry; 2 per Commons photo (max 6); 3 written facts (photo_facts note/state/name_en);
  OSM tags: 2 height, 1 levels, 1 colour, 1 roof, 2 name; 3 holds a named OSM place/shop; 2 holds an Overture place.
Visibility score (how much the player sees it): tier landmark 5 / main 3; main-street frontage (named primary/secondary/tertiary/trunk road within
  15 m: 3, within 35 m: 2); closeness to the start point (850,195): 5 * (1 - d/1500) if closer than 1500 m; size min(3, area/400).
Sort: band, then total (information + visibility) descending, then id."""
import collections, csv, json, os, sys
from shapely.geometry import LineString, Point, Polygon
from shapely.strtree import STRtree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tilelib as L

START = (850.0, 195.0)
MAIN = {"primary", "secondary", "tertiary", "trunk"}
FACTS = json.load(open(L.D + "/config/photo_facts.json"))

def main():
    idx = L.load_index(); tiles = L.load_tiles(idx)
    rec = {}
    for f in os.listdir(L.D + "/buildings"):
        for r in json.load(open(f"{L.D}/buildings/{f}"))["buildings"]: rec[r["id"]] = r
    roads = [LineString(r["pts"]) for T in tiles.values() for r in T["roads"] if r["kind"] in MAIN and r.get("name") and not r.get("ring")]
    rt = STRtree(roads)
    pois = [(Point(p["x"], p["y"]), p) for T in tiles.values() for p in T["pois"] if p.get("name") and not p.get("ring") and not p["kind"].startswith(("highway:", "public_transport:"))]
    pt = STRtree([p for p, _ in pois])
    rows = []
    for k, T in tiles.items():
        for b in T["buildings"]:
            poly = Polygon(b["ring"]); c = poly.centroid; r = rec.get(b["id"], {}); F = FACTS.get(b["id"])
            area = poly.area; tier = b.get("tier", "rest")
            ph = len(r.get("photos", [])); facts = bool(F and (F.get("state") or F.get("name_en") or F.get("note")))
            info = (4 if F else 0) + min(6, 2 * ph) + (3 if facts else 0)
            osm = [n for n, ok in (("height", b.get("height_src") == "osm"), ("levels", bool(b.get("levels")) and not F), ("colour", bool(b.get("color")) and not F and b.get("color_src") != "rule"), ("roof", b.get("roof_src") == "osm"), ("name", bool(b.get("name")))) if ok]
            info += sum({"height": 2, "levels": 1, "colour": 1, "roof": 1, "name": 2}[n] for n in osm)
            near = [pois[i][1] for i in pt.query(poly.buffer(3)) if poly.distance(pois[i][0]) <= 3]
            osm_named = [p for p in near if p.get("src") != "overture"]; ov = [p for p in near if p.get("src") == "overture"]
            info += (3 if osm_named else 0) + (2 if ov else 0)
            dm = min((roads[i].distance(c) for i in rt.query(c.buffer(40))), default=99)
            front = 3 if dm <= 15 else 2 if dm <= 35 else 0
            ds = ((c.x - START[0]) ** 2 + (c.y - START[1]) ** 2) ** 0.5
            vis = {"landmark": 5, "main": 3}.get(tier, 0) + front + max(0.0, 5 * (1 - ds / 1500)) + min(3.0, area / 400)
            has_photo = bool(F) or ph > 0
            band = "A" if tier == "landmark" and has_photo else "B" if front and has_photo and tier == "main" else "C" if has_photo else "D" if tier == "main" or front else "E"
            names = [b["name"]] if b.get("name") else []
            names += [p["name"] for p in near if p["name"] not in names]
            rows.append({"id": b["id"], "band": band, "tile": f"{k[0]},{k[1]}", "x": round(c.x), "y": round(c.y), "area_m2": round(area), "tier": tier,
                         "info": round(info, 1), "visibility": round(vis, 1), "total": round(info + vis, 1), "commons_photos": ph, "photo_facts": int(bool(F)),
                         "osm_tags": "+".join(osm), "named_place": int(bool(osm_named)), "overture_poi": int(bool(ov)), "dist_start_m": round(ds), "main_frontage_m": round(dm) if dm < 99 else "", "names": " | ".join(names)})
    rows.sort(key=lambda r: ("ABCDE".index(r["band"]), -r["total"], r["id"]))
    for i, r in enumerate(rows): r["rank"] = i + 1
    cols = ["rank", "id", "band", "tile", "x", "y", "area_m2", "tier", "info", "visibility", "total", "commons_photos", "photo_facts", "osm_tags", "named_place", "overture_poi", "dist_start_m", "main_frontage_m", "names"]
    with open(L.D + "/reports/building_priority.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, cols); w.writeheader(); w.writerows(rows)
    cnt = collections.Counter(r["band"] for r in rows)
    md = "# Building priority (data/scripts/building_priority.py)\nFull list: building_priority.csv (sorted by band A-E, then information + visibility score).\n\nBands: A landmark with photo, B main street with photo, C other with photo, D main street without photo, E the rest.\n"
    md += "Counts: " + ", ".join(f"{b} {cnt[b]}" for b in "ABCDE") + f" (total {len(rows)}). With a Commons photo: {sum(1 for r in rows if r['commons_photos'])}; with photo_facts: {sum(r['photo_facts'] for r in rows)}; holding an OSM named place: {sum(r['named_place'] for r in rows)}; holding an Overture place: {sum(r['overture_poi'] for r in rows)}.\n\n## Top 30\n| # | id | band | tier | info | vis | photos | names | dist to start m |\n|---|---|---|---|---|---|---|---|---|\n"
    for r in rows[:30]: md += f"| {r['rank']} | {r['id']} | {r['band']} | {r['tier']} | {r['info']} | {r['visibility']} | {r['commons_photos']} | {r['names']} | {r['dist_start_m']} |\n"
    open(L.D + "/reports/building_priority.md", "w").write(md); print(md[:1500])

if __name__ == "__main__": main()
