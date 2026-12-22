#!/usr/bin/env python3
"""Record roofs read by eye from a contact sheet into config/roof_eye.json (committed; it survives the loss of the raw tiles). Usage:
roof_eye_add.py <label> <sheet number> "<entry>,<entry>,..."  one entry per crop in order, `FORM colour extras CONF`:
FORM F flat, H hipped (also pyramid), G gable (also shed/two planes), M mixed (both pitched and flat parts), U unsure;
colour red|brown|dark|grey|white|other; extras letters S solar water heater, P solar panels, R parapet, T water tank, G pergola, O roof room, or -;
FORM followed by x (Fx, Hx, Gx) = that form covers most of the building but part differs (stored as mixed: true); CONF 3 clear, 2 fairly sure, 1 unsure."""
import json, os, sys
D = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
label, n, text = sys.argv[1], int(sys.argv[2]), sys.argv[3]
ids = json.load(open(f"{D}/review/roof-sheets/{label}.json"))[n - 1]["ids"]
ents = [e.split() for e in text.split(",")]
if len(ents) != len(ids): sys.exit(f"{len(ents)} entries for {len(ids)} crops")
p = D + "/config/roof_eye.json"; out = json.load(open(p)) if os.path.exists(p) else {}
for bid, (form, colour, extras, conf) in zip(ids, ents):
    out[bid] = {"form": {"F": "flat", "H": "hipped", "G": "gable", "M": "mixed", "U": "unsure"}[form[0]], "colour": colour,
                "extras": [{"S": "solar_heater", "P": "panels", "R": "parapet", "T": "water_tank", "G": "pergola", "O": "roof_room"}[c] for c in extras if c != "-"], "conf": {"3": 0.9, "2": 0.75, "1": 0.4}[conf]}
    if form.endswith("x"): out[bid]["mixed"] = True
json.dump(out, open(p, "w"), indent=0, sort_keys=True); print(len(ids), "recorded; total", len(out))
