#!/usr/bin/env python3
"""Writes observed/roundabout_islands.json: what stands on the roundabout islands that are not in config tree_areas, read by eye on 2026-12-23 (frame: aerial local metres).
Positions below are pixels of a 512 px crop of half-width H centred on the roundabout way's centre."""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import obs_common as O
# way, (cx, cy), H, island centre px, island radius px, description, [items: kind, px, py, radius px]
R = [
("w28194852", (62.0, 208.1), 48.7, (253, 262), 165, "very large island: round concrete tank or tower in a walled court, mown lawn ring cut by radial paths, small young trees on the lawn, dry planting in the south-west half", [("round_structure", 265, 245, 55)]),
("w37085996", (713.0, 526.7), 10.0, (283, 265), 52, "mini island in brick paving: low shrubs only", [("shrub", 283, 265, 40)]),
("w379458210", (-234.4, -362.1), 17.8, (312, 245), 141, "paved apron, then a red-gravel bed with a pale rock in the middle and two small shrubs east of it", [("rock", 318, 245, 32), ("shrub", 356, 215, 20), ("shrub", 378, 224, 16)]),
("w805222824", (1421.0, -776.8), 16.7, (240, 320), 130, "gravel rim, dense dark low planting, three trees, a white three-blade ornament", [("tree", 305, 252, 42), ("tree", 228, 390, 50), ("tree", 170, 255, 34), ("ornament", 228, 305, 14)]),
("w1082005483", (-263.2, -320.5), 14.8, (322, 225), 117, "brown brick ring, three olive-grey trees around a metal sculpture", [("tree", 320, 180, 38), ("tree", 295, 262, 34), ("tree", 355, 255, 34), ("sculpture", 325, 232, 20)]),
("w1086910412", (1102.3, 1791.6), 18.3, (235, 265), 176, "long oval (about 25 x 12 m, long axis north-west to south-east) edged with stone blocks: conifer-like and olive trees, dark shrubs, small flags", [("tree", 150, 195, 34), ("tree", 228, 260, 52), ("shrub", 310, 335, 40)]),
("w1086910450", (1224.2, 1191.9), 14.0, (260, 260), 90, "small paved ring with one dense tree", [("tree", 262, 265, 66)]),
("w1235564528", (610.2, 1240.5), 14.7, (255, 210), 105, "gravel bed with many small plants and one clipped hedge patch, no trees", [("hedge", 302, 248, 45)]),
("w1246002412", (1320.5, -299.6), 14.0, (250, 250), 118, "bare soil, nothing standing (new road)", []),
]
NONE = ["w37048357", "w37082893", "w37083015", "w37084395", "w851884749", "w1086910200", "w1086910433", "w1235564531", "w1235564534", "w1235564537", "w1242495403"]
out = []
for way, (cx, cy), H, (ix, iy), ir, text, items in R:
    s = 2 * H / 512; X = lambda px: round(cx - H + px * s, 1); Y = lambda py: round(cy + H - py * s, 1)
    out.append({"way": way, "at": [X(ix), Y(iy)], "island_radius_m": round(ir * s, 1), "what": text, "items": [{"kind": k, "at": [X(a), Y(b)], "radius_m": round(r * s, 1)} for k, a, b, r in items], "by": "eye"})
json.dump({"frame": "aerial local metres (game = aerial + (0.25, 0.24))", "islands": out, "still_no_imagery": NONE}, open(O.OBS + "/roundabout_islands.json", "w"), indent=1)
print(len(out), "islands,", len(NONE), "still without imagery")
