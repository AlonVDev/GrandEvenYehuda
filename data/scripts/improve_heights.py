#!/usr/bin/env python3
"""Better building height guesses on trimmed data (owner decision 2026-12-14). Re-runnable: output depends only on
type, footprint, id and neighbours, never on a previous height.

Order of authority (first match wins):
  1. height_src "osm"        : OSM height / building:levels tag, kept as is.
  2. height_src "photo"      : hand-set landmark height from config/photo_facts.json `height_m` (conf in height_conf).
  3. height_src "guess"      : rule below, with a short `height_rule` and deterministic jitter from the id.
Rules (floor = 3.0 m + 0.7 m roof/parapet; one-storey 3.9 m; type table x0.92; see RULES in the code):
  tiny, outbuilding, house1, house2, villa, villa_big, block (apartment block), district_block, wide_low, big_public, by_type.
`block` = footprint 280-1500 m2, rectangular (>= 0.85 of its minimum rotated rectangle) and >= 2 similar-sized
neighbours within 40 m; `district_block` lowers the footprint limit to 200 m2 where >= 4 such blocks stand within 120 m.
Outputs: tiles (h, height_src, height_rule, height_conf), buildings/ records (height_m, floors), then run build_skyline.py.
"""
import collections, glob, hashlib, json, os, sys
import numpy as np
from shapely.geometry import Point, Polygon
from shapely.strtree import STRtree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tilelib as L, basemap as BM

PARAM = json.load(open(L.D + "/config/params.json"))
FACTS = json.load(open(L.D + "/config/photo_facts.json"))
BY_TYPE = PARAM["height_guess"]["by_type"]
# types that name a use: keep the type table (apartments/residential get floors below)
KEEP_TYPES = {"school", "kindergarten", "college", "synagogue", "train_station", "sports_hall", "civic", "greenhouse", "roof",
              "garage", "garages", "shed", "carport", "hut", "retail", "commercial", "office", "industrial", "warehouse"}

USE = {}      # building id -> type for the height table, from the use in its spec (kind, src fact)
for _f in glob.glob(L.D + "/specs/*.json"):
    _s = json.load(open(_f)); _k = _s.get("kind") or {}
    if _k.get("src") == "fact" and _k.get("v") in ("school", "public"): USE[_s["id"]] = {"school": "school", "public": "civic"}[_k["v"]]

def hid(s): return int(hashlib.md5(str(s).encode()).hexdigest()[:8], 16)
def unit(s, salt=""): return (hid(str(s) + salt) % 10000) / 10000.0      # deterministic in [0, 1)
def jit(s, amp, salt=""): return (unit(s, salt) * 2 - 1) * amp
def storey_h(f): return round(3.0 * f + 0.7, 1) if f > 1 else 3.9      # measured 2026-12-16: council street buildings were 10-25% too tall

def main():
    idx = L.load_index(); tiles = L.load_tiles(idx)
    B = []   # (tile key, building)
    for k, T in tiles.items():
        for b in T["buildings"]: B.append((k, b))
    R0 = BM.rings() if BM.exists() else {}      # original outlines: moving a house must not change its guessed height
    J = json.load(open(L.D + "/specs/added/outlines.json")); redrawn = {r["id"] for r in J["replace"]}      # these have their true size now
    def shape(ps): a = np.array([p.area for p in ps]); return a, np.array([v / max(p.minimum_rotated_rectangle.area, 1e-6) for v, p in zip(a, ps)]), [p.centroid for p in ps]
    area, rect, cen = shape([Polygon(b["ring"] if b["id"] in redrawn else R0.get(b["id"], b["ring"])) for _, b in B])
    nid = list(R0) or [b["id"] for _, b in B]; nb = [Polygon(R0[i]) for i in R0] or [Polygon(b["ring"]) for _, b in B]      # neighbours are counted on the original map: an added or removed house never changes the guess of the one next to it
    narea, nrect, ncen = shape(nb); tree = STRtree(nb)
    # land use at the centroid (non-generic kinds win over the town-wide "residential")
    SPECIAL = {"industrial", "commercial", "education", "religious", "parking", "construction", "military", "railway"}
    zone = []
    for (k, b), c in zip(B, cen):
        z = None
        for a in tiles[k]["areas"]:
            if a["kind"] in SPECIAL and Polygon(a["ring"]).contains(c): z = a["kind"]; break
        zone.append(z)
    def neighbours(c, i, r): return [j for j in tree.query(c.buffer(r)) if nid[j] != i and ncen[j].distance(c) <= r]
    similar = lambda c, i: sum(1 for j in neighbours(c, i, 40) if 200 <= narea[j] <= 1500 and nrect[j] >= 0.8)
    block = lambda a, r, n: (a >= 280) & (a <= 1500) & (r >= 0.85) & (n >= 2)
    ncand = block(narea, nrect, np.array([similar(c, i) for c, i in zip(ncen, nid)]))
    sim = np.array([similar(c, b["id"]) for c, (_, b) in zip(cen, B)]); cand = block(area, rect, sim)
    dist_blocks = np.array([sum(1 for j in neighbours(c, b["id"], 120) if ncand[j]) for c, (_, b) in zip(cen, B)])
    stat = collections.Counter(); before = collections.Counter(); changed = {}
    for i, (k, b) in enumerate(B):
        a, bid, t = float(area[i]), b["id"], b["type"]
        if b.get("height_src") == "osm":
            stat["osm"] += 1; continue
        F = FACTS.get(bid, {}).get("height_m")
        if F:
            b["h"], b["height_src"], b["height_conf"] = F["v"], F.get("src", "photo"), F["conf"]
            if F.get("unc_m") is not None: b["height_unc_m"] = F["unc_m"]
            b["height_rule"] = "measured from photo (data/measurements)" if F.get("src") == "measured" else "photo_facts hand estimate"; stat["photo"] += 1; continue
        if b.get("height_rule", "").startswith("read with the outline"): stat["added building"] += 1; continue
        if t not in KEEP_TYPES and bid in USE: t = USE[bid]      # a public use known from the council programme beats the house and block rules
        u = unit(bid)
        if t in ("apartments", "residential"):
            f = 4 if a < 500 else 5; rule = "by_type: apartments 4-5 floors"
            if t == "residential": f = 3 + (u > 0.5)
            h = storey_h(f) + jit(bid, 0.4)
        elif t in KEEP_TYPES:
            base, amp = BY_TYPE[t]; h = base * 0.92 + jit(bid, amp); rule = f"by_type: {t}"
            if t in ("retail", "commercial", "office", "industrial", "warehouse") and a > 1500: h = max(h, 8.0)
        elif a < 25:
            h = 2.8 + jit(bid, 0.2); rule = "tiny: shed or utility, under 25 m2"
        elif a < 60:
            h = 3.2 + unit(bid, "x") * 0.8; rule = "outbuilding: 25-60 m2, one low storey"
        elif a >= 1500:
            if zone[i] in ("industrial", "commercial"): h = 8.0 + jit(bid, 1.5); rule = f"wide_low: over 1500 m2 in {zone[i]} area"
            else: h = storey_h(3) + jit(bid, 0.6); rule = "big_public: over 1500 m2, 3 floors"
        elif cand[i] or (a >= 200 and rect[i] >= 0.85 and sim[i] >= 2 and dist_blocks[i] >= 4):
            f = 4 if u < 0.5 else (3 if u < 0.75 else 5)
            h = storey_h(f) + jit(bid, 0.3)
            rule = "district_block: apartment-block pattern in a district of blocks" if not cand[i] else "block: 280-1500 m2, rectangular, similar neighbours"
            rule += f" ({f} floors)"
        elif zone[i] in ("industrial", "commercial") and a >= 250:
            h = 7.5 + jit(bid, 1.5); rule = f"wide_low: {zone[i]} area"
        elif a < 110:
            if u < 0.6: h = 3.9 + jit(bid, 0.25); rule = "house1: 60-110 m2, one floor"
            else: h = storey_h(2) + jit(bid, 0.3); rule = "house2: 60-110 m2, two floors"
        elif a < 280:
            if u < 0.18: h = 4.0 + jit(bid, 0.25); rule = "villa: 110-280 m2, one floor"
            elif u < 0.85: h = storey_h(2) + jit(bid, 0.35); rule = "villa: 110-280 m2, two floors"
            else: h = storey_h(3) + jit(bid, 0.4); rule = "villa: 110-280 m2, three floors"
        else:
            if u < 0.55: h = storey_h(2) + jit(bid, 0.4); rule = "villa_big: 280-1500 m2 not in a block pattern, two floors"
            else: h = storey_h(3) + jit(bid, 0.4); rule = "villa_big: 280-1500 m2 not in a block pattern, three floors"
        b["h"] = round(max(2.5, h), 1); b["height_src"] = "guess"; b["height_rule"] = rule
        stat[rule.split(":")[0].split(" ")[0]] += 1
    L.save_tiles(idx, tiles)
    # per-building records
    hs = {b["id"]: b for _, b in B}; n = 0
    for f in glob.glob(L.D + "/buildings/b_*.json"):
        R = json.load(open(f))
        for r in R["buildings"]:
            b = hs.get(r["id"])
            if not b: continue
            src = b["height_src"]
            r["height_m"] = {"v": b["h"], "src": src, "conf": "inferred" if src == "osm" else (b.get("height_conf") or "guess")}
            if src != "osm": r["height_m"]["rule"] = b.get("height_rule")
            fl = r.get("floors", {})
            if fl.get("src") == "guess": r["floors"] = {"v": max(1, round((b["h"] - 0.7) / 3.0)) if b["h"] > 4.5 else 1, "src": "guess", "conf": "guess"}
            n += 1
        json.dump(R, open(f, "w"), ensure_ascii=False, separators=(",", ":"))
    print("rules:", dict(stat), "| records updated:", n)

if __name__ == "__main__":
    main()
