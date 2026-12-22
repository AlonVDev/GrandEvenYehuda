#!/usr/bin/env python3
"""Phase 3: per-building records, real tiers, Commons photo links, coverage report + photo wishlist.
Run after build_tiles.py (patches tier/ref_photos into chunks/ tiles and index.json). Writes buildings/b_{ix}_{iy}.json, reports/."""
import json, os, hashlib, collections, math, sys, zlib
FILL = "--fill" in sys.argv  # after trim_to_playarea.py: only add records for buildings that have none (no raw/commons.json needed)
from pyproj import Transformer
from shapely.geometry import Point, Polygon
from shapely.strtree import STRtree
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."); RAW = D + "/raw"
P = json.load(open(D + "/config/params.json")); O = P["origin"]
tm = f"+proj=tmerc +lat_0={O['lat']} +lon_0={O['lon']} +k=1 +x_0=0 +y_0=0 +datum=WGS84 +units=m"
fwd = Transformer.from_crs("EPSG:4326", tm, always_xy=True); inv = Transformer.from_crs(tm, "EPSG:4326", always_xy=True)
idx = json.load(open(D + "/chunks/index.json")); town = Polygon(idx["town_polygon"])
LANDMARK_POI = {"amenity": {"townhall", "place_of_worship", "school", "library", "police", "fire_station", "community_centre", "hospital", "theatre", "cinema", "marketplace", "college", "kindergarten", "courthouse", "post_office", "bank", "pharmacy"},
                "tourism": {"museum", "attraction", "gallery", "hotel"}, "historic": None, "leisure": {"sports_centre", "stadium"}}
def landmark_poi(k):
    a, b = k.split(":", 1)
    return a in LANDMARK_POI and (LANDMARK_POI[a] is None or b in LANDMARK_POI[a])
# Commons files inside the town (+100 m)
commons = []
for c in (json.load(open(RAW + "/commons.json")) if os.path.exists(RAW + "/commons.json") else []):
    x, y = fwd.transform(c["lon"], c["lat"])
    if town.buffer(100).contains(Point(x, y)): c["x"], c["y"] = x, y; commons.append(c)
tiles = {}; B = []
for t in idx["tiles"]:
    T = json.load(open(f"{D}/chunks/{t['file']}")); tiles[(t["ix"], t["iy"])] = T
    for b in T["buildings"]: b["_t"] = (t["ix"], t["iy"]); B.append(b)
polys = [Polygon(b["ring"]) for b in B]; tree = STRtree(polys)
def near(x, y, r):
    p = Point(x, y); return [i for i in tree.query(p.buffer(r)) if polys[i].distance(p) <= r]
poi_hit = collections.defaultdict(list); photos = collections.defaultdict(list)
for T in tiles.values():
    for p in T["pois"]:
        if not landmark_poi(p["kind"]): continue
        hit = near(p["x"], p["y"], 3)   # POI point inside / on the footprint
        if hit: poi_hit[hit[0]].append(p)
for c in commons:
    hit = sorted(near(c["x"], c["y"], 25), key=lambda i: polys[i].distance(Point(c["x"], c["y"])))
    if hit: photos[hit[0]].append(c)
FACTS = json.load(open(D + "/config/photo_facts.json"))
RANK = {"landmark": 0, "main": 1, "rest": 2}
recs = collections.defaultdict(list); stat = collections.Counter(); wish = []
have = set()
if FILL:
    import glob
    for f in glob.glob(D + "/buildings/b_*.json"): have.update(b["id"] for b in json.load(open(f))["buildings"])
for i, b in enumerate(B):
    if b["outside_town"] or (FILL and b["id"] in have): continue
    tier = b["tier"]; why = []
    if poi_hit[i]: tier = "landmark"; why.append("poi:" + ",".join(sorted({p["kind"] for p in poi_hit[i]})))
    if photos[i]: tier = "landmark"; why.append("commons_photo")
    if b.get("name") and b["type"] in ("school", "college", "civic", "synagogue", "kindergarten", "sports_hall", "train_station"): tier = "landmark"
    b["tier"] = tier; b["ref_photos"] = len(photos[i])
    F = FACTS.get(b["id"], {})
    if F.get("color"): b["color"] = F["color"]["v"]
    if F.get("floors"): b["levels"] = F["floors"]["v"]
    if F.get("roof"): b["roof"], b["roof_src"] = F["roof"]["v"], "photo"
    osmh = b["height_src"] == "osm"; seen = b.get("height_rule", "").startswith("read with the outline")      # added from the aerial (insert_outlines.py)
    names = [b["name"]] if b.get("name") else []
    names += [p["name"] for p in poi_hit[i] if p.get("name") and p["name"] not in names]
    r = {"id": b["id"], "tier": tier, "rank": RANK[tier], "why": why, "type": b["type"],
         "shape": ({"v": F["shape"]["v"], "src": "photo", "conf": F["shape"]["conf"]} if F.get("shape") else {"src": "aerial" if seen else "osm_footprint", "conf": "inferred"}),
         "height_m": {"v": b["h"], "src": b["height_src"], "conf": "inferred" if osmh else "guess"},
         "floors": ({"v": F["floors"]["v"], "src": "photo", "conf": F["floors"]["conf"]} if F.get("floors") else {"v": b.get("levels") or max(1, round(b["h"] / P["floor_height_m"])), "src": b["height_src"] if seen else "osm" if b.get("levels") else "guess", "conf": "guess" if seen or not b.get("levels") else "inferred"}),
         "color": ({"v": F["color"]["v"], "src": "photo", "conf": F["color"]["conf"]} if F.get("color") else {"v": b.get("color"), "src": "osm" if b.get("color") else None, "conf": "inferred" if b.get("color") else "unknown"}),
         "roof": {"v": b["roof"], "src": b["roof_src"], "conf": F["roof"]["conf"] if F.get("roof") else ("inferred" if b["roof_src"] in ("osm", "aerial") else "guess"), **({"color": b["roof_color"]} if b.get("roof_color") else {})},
         "signs": [{"text": n, "src": "osm_name"} for n in names],   # names only; how signs look is an owner decision
         "photos": [{"title": c["title"], "page": c["page"], "license": c["license"], "match": "inferred_by_coordinates"} for c in photos[i]]}
    # real visual info = a tagged height/levels/colour/roof, or a reference photo (not yet inspected by us)
    has_tag = bool(F) or osmh or (b.get("levels") and not seen) or b.get("color") or b["roof_src"] == "osm"
    r["visual"] = "photo_facts" if F else "photo_ref" if photos[i] else ("osm_tags" if has_tag else "aerial" if seen else "guess")
    stat[(tier, r["visual"])] += 1; recs[b["_t"]].append(r)
    if tier == "landmark" and not photos[i]:
        lon, lat = inv.transform(*polys[i].centroid.coords[0]); wish.append((b["id"], names[0] if names else (why[0] if why else b["type"]), round(lat, 5), round(lon, 5)))
os.makedirs(D + "/buildings", exist_ok=True)
for k, v in recs.items():
    fn = f"{D}/buildings/b_{k[0]}_{k[1]}.json"
    if FILL and os.path.exists(fn): v = json.load(open(fn))["buildings"] + v
    json.dump({"v": 1, "ix": k[0], "iy": k[1], "buildings": v}, open(fn, "w"), ensure_ascii=False, separators=(",", ":"))
# patch tier/ref_photos into tile files (additive fields only) and refresh index entries
for e in idx["tiles"]:
    T = tiles[(e["ix"], e["iy"])]
    for b in T["buildings"]:
        b.pop("_t", None)
        if not b["ref_photos"] if "ref_photos" in b else True: b.pop("ref_photos", None)
    s = json.dumps(T, separators=(",", ":"), ensure_ascii=False).encode()
    open(f"{D}/chunks/{e['file']}", "wb").write(s); e["bytes"] = len(s); e["gzip_bytes"] = len(zlib.compress(s, 6)); e["sha1"] = hashlib.sha1(s).hexdigest()[:12]
json.dump(idx, open(D + "/chunks/index.json", "w"), indent=1, ensure_ascii=False)
if FILL:
    print("fill: added", sum(len(v) for v in recs.values()), "records"); sys.exit(0)
# main-street wishlist: named main roads with the most main-tier buildings nearby
streets = collections.Counter()
for T in tiles.values():
    for r in T["roads"]:
        if r["kind"] in ("primary", "secondary", "tertiary", "trunk") and r.get("name"): streets[r["name"]] += 1
tot = sum(stat.values()); lm = sum(v for (t, _), v in stat.items() if t == "landmark"); mn = sum(v for (t, _), v in stat.items() if t == "main")
vis = collections.Counter(); [vis.update({k[1]: v}) for k, v in stat.items()]
os.makedirs(D + "/reports", exist_ok=True)
open(D + "/reports/phase3_coverage.md", "w").write(f"""# Phase 3 coverage (buildings inside the town boundary)
Total: {tot}. Tiers: landmark {lm}, main street {mn}, rest {tot-lm-mn}.
Real visual information (by best source per building):
- Facts read from an inspected Commons photo (colour/floors/roof/shape): {vis['photo_facts']}
- Commons photo nearby, not usable or not informative (faces, interior, aerial) or not yet inspected: {vis['photo_ref']}
- OSM tags only (height/levels/colour/roof): {vis['osm_tags']}
- Pure guess (footprint is real, everything else is a rule): {vis['guess']}
Colour from photo: {sum(1 for k in FACTS if k.startswith('w') and FACTS[k].get('color'))} buildings. Roof red-tile hipped (guess, rule c): see tiles roof_color. Sign text: names from OSM only.
By tier (landmark/main/rest) x visual: {dict((f'{t}/{v}', n) for (t, v), n in sorted(stat.items()))}
Commons files inside the town: {len(commons)} (logged in docs/sources.md). about 55 were downloaded and checked for faces and plates (3 unusable, 7 not informative, see sources.md); no image is shipped in the game.
Per-building records: data/buildings/b_{{ix}}_{{iy}}.json, same tile grid as chunks. Fields: tier, rank, why, shape, height_m, floors, color, roof (each v/src/conf), signs[] (names only), photos[], visual.
""")
open(D + "/reports/photo_wishlist.md", "w").write("# Photo wishlist for the owner\nPhotograph from the public street/sidewalk. Avoid faces and license plates (or blur later). Shoot each facade straight on, plus a corner view, in daylight. Note roof colour if visible from a nearby high point.\n\n## 1. Landmark candidates with no reference photo\n" + "\n".join(f"- {n} (id {i}) at {la}, {lo}" for i, n, la, lo in wish) + "\n\n## 2. Main streets (walk each and photograph the facades, one photo about every 20 m)\n" + "\n".join(f"- {s}" for s, _ in streets.most_common()) + "\n\n## 3. Sample of typical residential streets and apartment blocks\nPick 3 villa streets and 3 apartment-block streets, about 10 photos each, so the type-based guesses can be corrected.\n")
print(tot, lm, mn, dict(vis), len(commons))

# Commons file log -> docs/sources.md (between markers)
REVIEW = json.load(open(D + "/config/photo_review.json"))
import re, html
SRC = D + "/../docs/sources.md"; txt = open(SRC).read().split("<!-- commons-log -->")[0].rstrip() + "\n\n<!-- commons-log -->\n"
clean = lambda v: re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", v or ""))).strip()[:60]
txt += "## Commons files downloaded and inspected (kept in gitignored data/raw/photos/, 1000 px copies; not shipped in the game)\nLicenses are CC BY 2.5 (PikiWiki Israel) and CC BY-SA 4.0/3.0 (other authors); license, author and date per file are in the table further below. Credit: author, license, via Wikimedia Commons. The owner relaxed license limits (private game); credits still required where possible.\n\n| File id | Result | Faces/plates check |\n|---|---|---|\n"
for fid, res, note in REVIEW:
    m = [c for c in commons if fid in c["title"]]
    txt += f"| {fid} {m[0]['page'] if m else ''} | {res} | {note} |\n"
txt += "\n## Wikimedia Commons files inside the town (metadata only; images NOT downloaded or used yet)\nEach file keeps its own license; credit = author + license + link. Faces and license plates not yet checked: check before using any as a reference. Coordinates are the photo location (approximate).\n\n| File | License | Date | Author | Lat, Lon |\n|---|---|---|---|---|\n"
for c in sorted(commons, key=lambda c: c["title"]):
    txt += f"| [{c['title'][5:]}]({c['page']}) | {c['license']} | {clean(c['date'])[:10]} | {clean(c['author'])} | {c['lat']:.4f}, {c['lon']:.4f} |\n"
open(SRC, "w").write(txt)
