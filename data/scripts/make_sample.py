"""Copy the 4 center tiles from chunks/ to sample/ with a filtered index.json."""
import json, shutil, os
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
i = json.load(open(D + "/chunks/index.json")); keep = {(-1, -1), (0, -1), (-1, 0), (0, 0)}
i.pop("graph", None); i.pop("skyline", None); i.pop("protected_ids", None)  # sample has neither
i["tiles"] = [t for t in i["tiles"] if (t["ix"], t["iy"]) in keep]
for t in i["tiles"]: shutil.copy(f"{D}/chunks/{t['file']}", f"{D}/sample/{t['file']}")
json.dump(i, open(D + "/sample/index.json", "w"), indent=1, ensure_ascii=False)
