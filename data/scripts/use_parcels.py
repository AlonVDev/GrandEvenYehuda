#!/usr/bin/env python3
"""Real land-registry parcels (GovMap parcel_all, Survey of Israel) replace our approximate plots (owner decision 2026-12-19). Re-runnable, after add_plots.py and before add_gates.py.
Input: raw/govmap/api/identify_all.json (govmap_parcels.py all all, then node govmap_identify.mjs all; cached, dev only). Without it the approximate plots stay.
For each building: the parcel (WKT in ITM, converted to the local frame) that contains the building's representative point, else the parcel with the largest overlap. One plot per parcel:
  - buildings sharing a parcel: the largest footprint owns the plot (`plot.buildings` lists all ids on it); the others get no plot record (the game draws one garden wall per parcel);
  - plot = parcel polygon cut back to the outer sidewalk edge (and 0.9 m beyond the asphalt) (unioned with the footprints so the building stays inside), largest part if it falls apart, with holes kept;
  - format as before {id (owner building), ring, holes?, edges[], area_m2} plus new fields `src: "parcel"`, `parcel {gush, parcel, legal_area_m2}`, `buildings[]` (when shared), `plan` (planning plot land use text);
  - edge tags per edge i = ring[i] -> ring[i+1]: side = within 0.4 m of another parcel that carries buildings; street = within 8 m of the road asphalt (the frontage line sits behind the sidewalk, and road or open parcels lie across it); back = the rest.
Buildings with no parcel found keep their approximate plot (`src` absent). Report: reports/parcels_plots.md"""
import collections, json, os, sys
import numpy as np
from pyproj import Transformer
from shapely import wkt
from shapely.geometry import LineString, Point, Polygon
from shapely.geometry.polygon import orient
from shapely.ops import transform, unary_union
from shapely.strtree import STRtree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tilelib as L, seen as SN
CAR = {"motorway", "motorway_link", "trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link", "tertiary", "tertiary_link", "unclassified", "residential", "living_street", "service"}
rnd = lambda v: round(float(v), 1)
def polys(g):
    if g.is_empty: return []
    return [g] if g.geom_type == "Polygon" else [x for x in getattr(g, "geoms", []) if x.geom_type == "Polygon"]

def main():
    path = L.D + "/raw/govmap/api/identify_all.json"
    if not os.path.exists(path): print("skip: no identify_all.json (run govmap_identify.mjs all)"); return
    O = json.load(open(L.D + "/config/params.json"))["origin"]
    i2l = Transformer.from_crs("EPSG:2039", f"+proj=tmerc +lat_0={O['lat']} +lon_0={O['lon']} +k=1 +x_0=0 +y_0=0 +datum=WGS84 +units=m", always_xy=True)
    tf = lambda g: transform(lambda x, y, z=None: i2l.transform(x, y), g)
    D_ = json.load(open(path))
    parcels = {k: (tf(wkt.loads(v["geom"])), v["fields"]) for k, v in D_["entities"].get("parcel_all", {}).items() if v["geom"]}
    plans = {k: (tf(wkt.loads(v["geom"])), v["fields"]) for k, v in D_["entities"].get("retzefmigrashim", {}).items() if v["geom"]}
    pids = list(parcels); ptree = STRtree([parcels[i][0] for i in pids])
    idx = L.load_index(); tiles = L.load_tiles(idx)
    B = [(k, b, Polygon(b["ring"], b.get("holes") or []).buffer(0)) for k, T in tiles.items() for b in T["buildings"]]
    asph = unary_union([L.asphalt(r) for T in tiles.values() for r in T["roads"] if r["kind"] in CAR and not r.get("tunnel") and not r.get("bridge")])
    surf = unary_union([asph] + [LineString(s["pts"]).buffer(s["w"] / 2) for T in tiles.values() for s in T["sidewalks"]])
    # plots stop at the outer sidewalk edge, and at least 0.9 m beyond the asphalt so kerb-side poles stay in the street
    keep_out = unary_union([asph.buffer(0.9)] + [g.buffer(0.3, join_style=2) for g in SN.bay_areas(tiles)] + [LineString(s["pts"]).buffer(s["w"] / 2 + 0.05) for T in tiles.values() for s in T["sidewalks"]])
    sb = surf.boundary
    bfp = [fp for _, _, fp in B]; bid_of = [b['id'] for _, b, _ in B]; btree = STRtree(bfp)
    owner = {}; groups = collections.defaultdict(list); nopar = 0
    for k, b, fp in B:
        c = fp.representative_point(); hit = [pids[j] for j in ptree.query(c) if parcels[pids[j]][0].contains(c)]
        if not hit:
            cand = [(parcels[pids[j]][0].intersection(fp).area, pids[j]) for j in ptree.query(fp)]; cand = [x for x in cand if x[0] > 0.5 * fp.area]
            hit = [max(cand)[1]] if cand else []
        if hit: groups[hit[0]].append((k, b, fp))
        else: nopar += 1
    for T in tiles.values():
        T["plots"] = [p for p in T["plots"] if p.get("src") != "parcel"]
    approx = {p["id"]: (k, p) for k, T in tiles.items() for p in T["plots"]}
    all_geoms = [parcels[i][0] for i in pids]; stat = collections.Counter(); areas = []
    for pid, bl in groups.items():
        bl.sort(key=lambda t: -t[2].area); k, b, fp = bl[0]; P = parcels[pid][0]
        g = unary_union([P.difference(keep_out)] + [x[2] for x in bl]).buffer(0)
        parts = polys(g)
        if not parts: continue
        g = max(parts, key=lambda x: x.intersection(fp).area)
        cut = [fpx for j in btree.query(g) for fpx in [bfp[j]] if bid_of[j] != b["id"]]
        if cut: g = max(polys(g.difference(unary_union(cut))) or [g], key=lambda x: x.area)      # every other building (same parcel or a neighbour's overlap) is cut out: no lawn inside any other building
        g = orient(g, 1.0)
        co = list(g.exterior.coords)[:-1]; tags = []
        others = [parcels[pids[j]][0] for j in ptree.query(g.buffer(0.6)) if pids[j] != pid and pids[j] in groups]    # neighbours that carry buildings
        for a in range(len(co)):
            m = LineString([co[a], co[(a + 1) % len(co)]]).interpolate(0.5, normalized=True)
            if any(o.distance(m) <= 0.4 for o in others): tag = "side"
            elif asph.distance(m) <= 8.0 and not asph.contains(m): tag = "street"
            else: tag = "back"
            tags.append(tag)
        f = parcels[pid][1]
        rec = {"id": b["id"], "ring": [[rnd(x), rnd(y)] for x, y in co], "edges": tags, "area_m2": round(g.area), "src": "parcel",
               "parcel": {"gush": f.get("מספר גוש"), "parcel": f.get("חלקה"), "legal_area_m2": f.get("שטח רשום (מ\"ר)")}}
        if g.interiors: rec["holes"] = [[[rnd(x), rnd(y)] for x, y in list(i.coords)[:-1]] for i in g.interiors]
        if len(bl) > 1: rec["buildings"] = [x[1]["id"] for x in bl]
        pc = fp.representative_point(); pl = [e for e, (pg, _) in plans.items() if pg.contains(pc)]
        if pl: rec["plan"] = plans[pl[0]][1].get("תרגום יעוד") or plans[pl[0]][1].get("יעוד")
        # replace: drop the approximate plots of all buildings on this parcel, add one
        for _, bb, _ in bl:
            if bb["id"] in approx: ak, ap = approx[bb["id"]]; tiles[ak]["plots"] = [p for p in tiles[ak]["plots"] if p["id"] != bb["id"]]
        tiles[k]["plots"].append(rec); stat["parcel plots"] += 1; stat["shared parcels"] += len(bl) > 1; stat["buildings on shared parcels"] += len(bl) if len(bl) > 1 else 0; areas.append(g.area)
        for t_ in tags: stat["edge " + t_] += 1
    L.save_tiles(idx, tiles)
    for e in idx["tiles"]: e["counts"]["plots"] = len(tiles[(e["ix"], e["iy"])]["plots"])
    json.dump(idx, open(L.CH + "/index.json", "w"), indent=1, ensure_ascii=False)
    kept = sum(1 for T in tiles.values() for p in T["plots"] if p.get("src") != "parcel")
    rep = f"# Parcels as plots (use_parcels.py)\nParcels fetched {len(parcels)}, planning plots {len(plans)}. Buildings without a parcel {nopar} (approximate plot kept: {kept}).\nParcel plots {stat['parcel plots']} (shared by several buildings: {stat['shared parcels']}, covering {stat['buildings on shared parcels']} buildings); plot area median {np.median(areas):.0f} m2 (p10 {np.percentile(areas, 10):.0f}, p90 {np.percentile(areas, 90):.0f}); edges: street {stat['edge street']}, side {stat['edge side']}, back {stat['edge back']}.\n"
    open(L.D + "/reports/parcels_plots.md", "w").write(rep); print(rep)

if __name__ == "__main__": main()
