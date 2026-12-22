#!/usr/bin/env python3
"""The ORIGINAL geometry, frozen once in data/base/ (2026-12-22, before the map correction). apply_alignment.py always computes result = base + current moves, so newer measurements can be
applied at any time and nothing is ever moved twice. Made from the tiles of the commit before the correction plus the trees and sidewalks of commit 89677f9 (before fix_tree_positions.py
pushed trees off roads that were in the wrong place, and before the sidewalks were re-cut). The raw OSM and canopy files are gone and must not be fetched again: ids would change.
Files, all {"tiles": {"ix,iy": [...]}}: roads.json, sidewalks.json, buildings.json (id, ring, holes), areas.json, points.json (pois, traffic), trees.json (trees_v2, ring_trees_v2) and roads_graph.json.
Usage: make_base.py <old chunks folder> [--force]   (never needed again unless build_tiles.py is run on new raw data)."""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tilelib as L
B = L.D + "/base"
def main():
    if os.path.exists(B + "/roads.json") and "--force" not in sys.argv: sys.exit("data/base exists: the base is frozen (use --force only after a new build_tiles.py run)")
    old_dir = sys.argv[1]; os.makedirs(B, exist_ok=True)
    now = L.load_tiles(L.load_index()); old = {(e["ix"], e["iy"]): json.load(open(f"{old_dir}/{e['file']}")) for e in json.load(open(old_dir + "/index.json"))["tiles"]}
    def put(name, fn):
        out = {f"{k[0]},{k[1]}": v for k in now if (v := fn(k))}
        open(f"{B}/{name}.json", "w").write(json.dumps({"tiles": out}, ensure_ascii=False, separators=(",", ":")).replace('],"', '],\n"')); print(name, os.path.getsize(f"{B}/{name}.json"))
    put("roads", lambda k: now[k]["roads"]); put("sidewalks", lambda k: old[k]["sidewalks"])
    put("buildings", lambda k: [{q: b[q] for q in ("id", "ring", "holes") if b.get(q)} for b in now[k]["buildings"]])
    put("areas", lambda k: [a for a in now[k]["areas"] if a.get("src") not in ("worldcover", "rule_orchard", "derived")])
    put("points", lambda k: {q: now[k][q] for q in ("pois", "traffic") if now[k][q]})
    put("trees", lambda k: {q: old[k][q] for q in ("trees_v2", "ring_trees_v2") if old[k].get(q)})
    open(B + "/roads_graph.json", "w").write(open(L.CH + "/roads_graph.json").read())
if __name__ == "__main__": main()
