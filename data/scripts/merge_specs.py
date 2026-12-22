#!/usr/bin/env python3
"""Compact merge of building specs into tiles at build time. Re-runnable, runs on trimmed data, after improve_defaults.py.
Reads data/specs/<id>.json (examples/ is not read; `--dir X` reads another folder, `--dry` prints instead of writing).
Each tile building gets `spec` = the compact spec: {status, kind?, parts?[...], walls?, windows?, balconies?, roof_equipment?, ac_units?, plot?, signs?}
- values only: every {v, src, conf, ...} becomes just v;
- only fields that differ from what the tile already has by rule (roof form/colour/material, wall colour/material, solar heaters) are kept;
- a part gets `trusted: true` when any of its floors / floor_height_m / base_m / pilotis / roof.height_m came from photo, fact, owner, osm or the aerial
  (the spec then wins over the record's height; otherwise the record's height drives);
- buildings with the same `campus` get one wall colour and material (campus_walls); `campus` is kept, so the generator can pick one when no spec of the group names a wall;
- specs with status `default` are not shipped; a spec that reduces to nothing is not shipped either.
Buildings without a spec (or whose spec was removed) lose any old `spec` field, so a re-run is stable."""
import glob, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tilelib as L
TRUST = {"photo", "fact", "owner", "osm", "measured", "aerial"}      # ranked: photo, owner, fact, osm, measured > aerial (read on the 2026 orthophoto, +-1.5 m) > rule
PAR = (0.25, 0.24)      # rings marked "frame": "aerial_true" get the picture's own offset and nothing else
HEIGHT_KEYS = ("floors", "floor_height_m", "base_m", "pilotis")

def val(o):
    """strip {v, src, conf, refs, note} to v, recursively"""
    if isinstance(o, dict):
        if "v" in o and ("src" in o or "conf" in o): return o["v"]
        return {k: val(v) for k, v in o.items() if k not in ("refs", "note", "meta")}
    if isinstance(o, list): return [val(x) for x in o]
    return o

def placed(area):
    """area without `frame`; aerial-true coordinates in the game's frame"""
    if not isinstance(area, dict): return area
    a = {k: v for k, v in area.items() if k != "frame"}
    if area.get("frame") == "aerial_true":
        mv = lambda p: [round(p[0] + PAR[0], 1), round(p[1] + PAR[1], 1)]
        if "ring" in a: a["ring"] = [mv(p) for p in a["ring"]]
        if isinstance((a.get("circle") or {}).get("centre"), list): a["circle"] = {**a["circle"], "centre": mv(a["circle"]["centre"])}
    return a

def trusted(part):
    def ok(o): return isinstance(o, dict) and o.get("src") in TRUST
    if any(ok(part.get(k)) for k in HEIGHT_KEYS): return True
    p = part.get("pilotis") or {}
    if any(ok(x) for x in p.values()): return True
    return ok((part.get("roof") or {}).get("height_m"))

def campus_walls(specs):
    """name -> the wall (sourced fields) all buildings of a campus share: per field the first seen value by building id, else the first rule value"""
    out = {}
    for seen in (True, False):
        for i in sorted(specs):
            sp = specs[i]
            for k, o in (sp.get("walls") or {}).items() if sp.get("campus") else ():
                if k in ("colour", "material") and (not seen or (isinstance(o, dict) and o.get("src") in TRUST)): out.setdefault(sp["campus"], {}).setdefault(k, o)
    return out

def share_campus(sp, shared):
    """the spec with its campus's wall wherever its own wall is missing or only a rule"""
    own = sp.get("walls") or {}; keep = {k: o for k, o in own.items() if k not in ("colour", "material") or (isinstance(o, dict) and o.get("src") in TRUST)}
    return {**sp, "walls": {**own, **shared.get(sp.get("campus"), {}), **keep}} if sp.get("campus") else sp

def compact(sp, b):
    out = {}
    if sp.get("campus"): out["campus"] = sp["campus"]
    if sp.get("status") != "default": out["status"] = sp["status"]
    if sp.get("kind"): out["kind"] = val(sp["kind"])
    rule = {("roof", "form"): b.get("roof"), ("roof", "colour"): b.get("roof_color"), ("roof", "material"): b.get("roof_material")}
    parts = []
    for part in sp.get("parts", []):
        q = {k: val(v) for k, v in part.items() if k not in ("roof", "walls")}
        if "area" in q: q["area"] = placed(q["area"])
        if part.get("roof"):
            r = {k: val(v) for k, v in part["roof"].items() if rule.get(("roof", k)) != val(v)}
            if r: q["roof"] = r
        if part.get("walls"): q["walls"] = val(part["walls"])
        if trusted(part): q["trusted"] = True
        if len(q) > 1 or "trusted" in q: parts.append(q)
    if parts: out["parts"] = parts
    w = {k: val(v) for k, v in (sp.get("walls") or {}).items() if {"colour": b.get("color"), "material": b.get("wall_material")}.get(k) != val(v)}
    if w: out["walls"] = w
    for k in ("windows", "balconies", "plot", "signs", "awnings", "entrances"):
        if sp.get(k): out[k] = val(sp[k])
    if sp.get("ac_units"): out["ac_units"] = val(sp["ac_units"])
    re_ = {k: val(v) for k, v in (sp.get("roof_equipment") or {}).items() if not (k == "solar_heaters" and b.get("solar_heaters") == val(v))}
    if re_: out["roof_equipment"] = re_
    return out if set(out) - {"status"} else None

def main():
    d = L.D + "/specs"; dry = "--dry" in sys.argv
    if "--dir" in sys.argv: d = os.path.abspath(sys.argv[sys.argv.index("--dir") + 1])
    specs = {}
    for f in glob.glob(d + "/*.json"):
        sp = json.load(open(f)); specs[sp["id"]] = sp
    shared = campus_walls(specs); specs = {i: share_campus(sp, shared) for i, sp in specs.items()}
    idx = L.load_index(); tiles = L.load_tiles(idx); shipped = skipped = 0
    for T in tiles.values():
        for b in T["buildings"]:
            b.pop("spec", None); sp = specs.get(b["id"])
            if not sp: continue
            if sp.get("status") == "default": skipped += 1; continue
            c = compact(sp, b)
            if not c: skipped += 1; continue
            shipped += 1
            if dry: print(b["id"], json.dumps(c, ensure_ascii=False)[:700])
            else: b["spec"] = c
    if not dry: L.save_tiles(idx, tiles)
    print(f"specs read {len(specs)}, shipped {shipped}, not shipped {skipped}")

if __name__ == "__main__": main()
