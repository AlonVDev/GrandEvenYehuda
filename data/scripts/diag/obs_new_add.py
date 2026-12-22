#!/usr/bin/env python3
"""Record one sheet of obs_new_sheets.py marks. Usage: obs_new_add.py <NN> < lines `N KIND x1 y1 x2 y2 [w] [s|l|g] [+bays]` (N = cell 1-4 on the sheet, pixels = the cell's rulers, 0-511).
Kinds as obs_add.py. X: the two END POINTS of the walking line, kerb to kerb (one line per carriageway half). B: the ends of the centre line BETWEEN the two bump lines.
Stored like obs_add.py (384 px per 44 m) in readings/marks.txt; crossings also get the flag `e` = the ends are true kerb-to-kerb ends."""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import obs_common as O
nn = int(sys.argv[1]); cells = json.load(open(f"{O.SHEETS}/new.json"))[nn - 1]["cells"]; out = []
for ln in sys.stdin.read().split("\n"):
    f = ln.split()
    if not f: continue
    c = cells[int(f[0]) - 1]; f = f[1:]; conf = f.pop() if f[-1] in ("s", "l", "g") else "s"
    n = next((x[1:] for x in f if x.startswith("+")), None); f = [x for x in f if not x.startswith("+")]
    x1, y1, x2, y2 = (float(v) * 0.75 for v in f[1:5]); w = float(f[5]) * 0.75 if len(f) > 5 else 0
    out.append(f"{c} {f[0]} {x1:.1f} {y1:.1f} {x2:.1f} {y2:.1f} {w:.1f} {conf}" + (f" +{n}" if n else "") + (" e" if f[0] in "XH" else ""))
open(O.OBS + "/readings/marks.txt", "a").write("".join(l + "\n" for l in out))
done = set(open(O.OBS + "/readings/cells_done.txt").read().split())
open(O.OBS + "/readings/cells_done.txt", "a").write("".join(c + "\n" for c in cells if c not in done))
print(len(out), "marks,", cells)
