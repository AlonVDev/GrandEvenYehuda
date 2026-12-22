"""The cells of the new batch, in reading order: the surveyor's list (observed/faults.json f2)."""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import obs_common as O
F = json.load(open(O.OBS + "/faults.json"))["faults"]
main, other = F[1]["cells_main_roads"], F[1]["cells_other"]
rb = [c for r in F[0]["roundabouts"] for c in r["cell"].split(", ")]
CELLS = main + [c for c in other if c in rb] + [c for c in other if c not in rb]
