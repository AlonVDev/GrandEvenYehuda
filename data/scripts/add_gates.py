#!/usr/bin/env python3
"""Rule-made car gate (driveway mouth) per plot: `plots[].gate = {x, y, w, edge, src: "rule", conf: "guess"}` for plots of houses and villas (not blocks, sheds or wide
buildings) that have a street edge of 6 m or more. Position = 30% or 70% along the longest street edge (hash of the building id, at least 2.5 m from the edge ends), width 3.2 m.
A guess for the garden-wall generator and the kerb drops; the surveyor replaces it from photos. Re-runnable, after add_plots.py."""
import hashlib, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tilelib as L
def u(s): return int(hashlib.md5((s + "gate").encode()).hexdigest()[:8], 16) / 0xFFFFFFFF
def main():
    idx = L.load_index(); tiles = L.load_tiles(idx); n = 0; tot = 0
    for T in tiles.values():
        bl = {b["id"]: b for b in T["buildings"]}
        for p in T["plots"]:
            p.pop("gate", None); tot += 1; b = bl.get(p["id"])
            if not b or b.get("street_edge") is None: continue
            rule = b.get("height_rule", "")
            home = rule.startswith("read with the outline") and b["type"] == "yes" and b["tier"] != "landmark"      # an added house
            if not ((home or rule.startswith(("villa", "house"))) and not rule.startswith("villa_big")) or p["area_m2"] > 3000: continue
            r = p["ring"]; best = None
            for i, t in enumerate(p["edges"]):
                if t != "street": continue
                (x0, y0), (x1, y1) = r[i], r[(i + 1) % len(r)]; ln = math.hypot(x1 - x0, y1 - y0)
                if ln >= 6 and (best is None or ln > best[0]): best = (ln, i, x0, y0, x1, y1)
            if not best: continue
            ln, i, x0, y0, x1, y1 = best; f = (0.3 if u(p["id"]) < 0.5 else 0.7); f = min(max(f, 2.5 / ln), 1 - 2.5 / ln)
            p["gate"] = {"x": round(x0 + (x1 - x0) * f, 1), "y": round(y0 + (y1 - y0) * f, 1), "w": 3.2, "edge": i, "src": "rule", "conf": "guess"}; n += 1
    L.save_tiles(idx, tiles); print(f"gates on {n} of {tot} plots")
if __name__ == "__main__": main()
