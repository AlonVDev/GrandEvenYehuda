#!/usr/bin/env python3
"""Scores the fits against the blind readings in alignment-validation.json (metres; two values for one edge = driving edge and outer edge of a parking row, either counts). Run after road_fit.py / building_fit2.py, before align_report.py."""
import json
import numpy as np
import align_report as A
F = A.D + "/measurements/alignment-validation.json"; V = json.load(open(F)); R = {(r["id"], r["part"]): r for r in json.load(open(A.D + "/raw/road_fit.json"))}
def st(e): e = np.array(e, float); return {"n": len(e)} if not len(e) else {"n": len(e), "median_abs_m": round(float(np.median(np.abs(e))), 2), "median_m": round(float(np.median(e)), 2), "worse_than_0.7_m": int((np.abs(e) > .7).sum()), "worst_m": round(float(np.abs(e).max()), 1)}
E = {k: [] for k in ("high", "medium", "low")}; un = {k: 0 for k in E}; C = []; sw = []; seen = 0; now = []
for q in V["road_readings"]:
    z = min(R[(q["way"], q["part"])]["st"], key=lambda z: abs(z["s"] - q["s"])); seen += bool(q["left"] or q["right"]); er = {}
    for k, nm in (("l", "left"), ("r", "right")):
        c = A.side_conf(z, k)
        if c not in E: continue
        if not q[nm]: un[c] += 1; continue
        er[k] = min((z[k] - t for t in q[nm]), key=abs); E[c].append(er[k])
        if c == "low": er.pop(k)
    if len(er) == 2: C.append((er["l"] + er["r"]) / 2); now.append(-(z["l"] - er["l"] + z["r"] - er["r"]) / 2)
for q in V["sidewalk_readings"]:
    z = min(R[(q["way"], q["part"])]["st"], key=lambda z: abs(z["s"] - q["s"])); g = z["sw"]["lr".index(q["side"])]
    if A.ok(A.side_conf(z, q["side"])) and g and g[0] <= 7 and g[1] < .3 and g[2] < .3: sw.append(g[0] - q["width"])
V["roads"] = {"sections": len(V["road_readings"]), "sections_readable_by_eye": seen, "edges": {k: st(v) for k, v in E.items()}, "edges_not_readable_by_eye": un, "centre_where_both_edges_medium_or_high": st(C), "same_sections_our_line_now": st(now), "sidewalk_width": st(sw), "eye_reading_error_m": "about 0.2"}
B = {b["id"]: b for b in A.buildings()}; g = {}
for q in V["building_readings"]:
    b = B.get(q["id"]); d = g.setdefault(b["status"], {"clear": [], "unclear": [], "no_matching_building": 0}) if b else None
    if d is None: continue
    if q["reading"] is None: d["no_matching_building"] += 1
    else: d["clear" if q["clear"] else "unclear"].append(float(np.hypot(*(np.array(b["move"]) + A.PAR - q["reading"]))))
V["buildings"] = {"buildings": len(V["building_readings"]), "by_status": {k: {"clear": {kk: vv for kk, vv in st(d["clear"]).items() if kk != "median_m"}, "unclear": {kk: vv for kk, vv in st(d["unclear"]).items() if kk != "median_m"}, "no_matching_building": d["no_matching_building"]} for k, d in g.items()}, "eye_reading_error_m": "about 0.3-0.5"}
json.dump(V, open(F, "w"), ensure_ascii=False, indent=None); print(json.dumps({"roads": V["roads"], "buildings": V["buildings"]}, indent=1))
