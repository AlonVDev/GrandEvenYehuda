#!/usr/bin/env python3
"""Roof extras seen on the aerial -> tiles. Re-runnable, any time after the buildings are final (keyed by building id, so moving outlines doesn't matter).
Reads config/roof_eye.json (`extras` per building, read by eye) and writes `roof_extras: ["panels" | "solar_heater" | "pergola" | "roof_room", ...]` on the tile building.
A tag adds something; a missing tag proves nothing (many readings skipped them), so nothing is ever removed because of it. `parapet` and `water_tank` are not copied:
the generator already gives flat roofs a parapet and blocks their tanks. Buildings without a tag lose any old field. `--dry` only counts."""
import collections, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tilelib as L
ORDER = ("panels", "solar_heater", "pergola", "roof_room")

def main():
    eye = json.load(open(L.D + "/config/roof_eye.json")); idx = L.load_index(); tiles = L.load_tiles(idx); n = collections.Counter(); changed = set(); found = set()
    for k, T in tiles.items():
        for b in T["buildings"]:
            old = b.pop("roof_extras", None); tags = (eye.get(b["id"]) or {}).get("extras", []); new = [t for t in ORDER if t in tags] or None
            if new: b["roof_extras"] = new; n.update(new); n["buildings"] += 1; found.add(b["id"])
            if new != old: changed.add(k)
    if "--dry" not in sys.argv and changed: L.save_tiles(idx, tiles, changed)
    lost = [i for i, r in eye.items() if set(r.get("extras", [])) & set(ORDER) and i not in found]
    print(dict(n), "tiles changed", len(changed), "readings without a building", lost)

if __name__ == "__main__": main()
