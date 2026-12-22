#!/usr/bin/env python3
"""Pipeline check: every building's `roof` and `roof_material` in the tiles, and `roof.v` / `roof.material` in the records, must be a value config/building_spec.schema.json
allows. The game draws an unknown roof form flat. Read-only; exit 1 on any bad value."""
import collections, glob, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tilelib as L
roof = json.load(open(L.D + "/config/building_spec.schema.json"))["$defs"]["roof"]["properties"]
FORM, MAT = (set(roof[k]["allOf"][1]["properties"]["v"]["enum"]) for k in ("form", "material"))
bad = collections.Counter()
def check(where, v, allowed):
    if v is not None and v not in allowed: bad[(where, str(v))] += 1
for T in L.load_tiles(L.load_index()).values():
    for b in T["buildings"]: check("tile roof", b.get("roof"), FORM); check("tile roof_material", b.get("roof_material"), MAT)
for f in glob.glob(L.D + "/buildings/b_*.json"):
    for b in json.load(open(f))["buildings"]:
        r = b.get("roof") or {}; check("record roof", r.get("v"), FORM); check("record roof material", r.get("material"), MAT)
print("roof values outside the schema:", {f"{w} = {v}": n for (w, v), n in sorted(bad.items())} or 0)
if bad: sys.exit("check_roofs FAILED")
