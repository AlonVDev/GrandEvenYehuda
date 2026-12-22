#!/usr/bin/env python3
"""Per road (OSM way) crossing record -> observed/streets_crossings.json: how much of it was read on the aerial and how many zebra marks lie on it, so a rule-made crossing can be
removed where the whole way was read and none was seen. Read-only on the game data; re-runnable."""
import collections, json, math, os, sys
from shapely.geometry import LineString, Point
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import obs_common as O
SX, SY = O.R.SHIFT
done = set(open(O.OBS + "/readings/cells_done.txt").read().split())
marks = [m for m in json.load(open(O.OBS + "/street_marks.json"))["marks"] if m["type"] == "crossing_zebra"]
ways = collections.defaultdict(list)
for r in O.roads(O.CAR - {"construction"}): ways[r["id"].split("_p")[0]].append(r)
out = []
for wid, parts in sorted(ways.items()):
    lines = [LineString([(x + SX, y + SY) for x, y in r["pts"]]) for r in parts]; tot = seen = 0.0
    for l in lines:
        n = max(1, int(l.length / 2)); step = l.length / n
        for i in range(n):
            p = l.interpolate((i + .5) * step); tot += step; seen += step if f"c{math.floor(p.x / 40)}_{math.floor(p.y / 40)}" in done else 0
    w = max(r["w"] for r in parts)
    z = [m["id"] for m in marks if min(l.distance(Point(m["x"], m["y"])) for l in lines) <= w / 2 + 4]
    share = seen / tot if tot else 0
    status = "not_read" if share == 0 else ("has_crossings" if z else ("read_none_here" if share >= 0.98 else "partly_read_none_seen"))
    out.append({"way": wid, "name": parts[0].get("name"), "kind": parts[0]["kind"], "length_m": round(tot), "read_share": round(share, 2), "zebra_marks": z, "status": status})
c = collections.Counter(s["status"] for s in out)
json.dump({"v": 1, "note": "read_none_here: the whole way was read and no zebra was seen within its width + 4 m (tree shade can still hide one). Only this status is safe for removing rule-made crossings. partly_read_none_seen is not.",
           "counts": dict(c), "ways": out}, open(O.OBS + "/streets_crossings.json", "w"), separators=(",", ":"), ensure_ascii=False)
print(dict(c))
