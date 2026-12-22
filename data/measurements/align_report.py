#!/usr/bin/env python3
"""Turns the working files (raw/road_fit.json, raw/building_fit2.json) into measurements/road-alignment.json and building-alignment.json. Seconds; read-only on game data.
Also gives other scripts the measured road surface (road_surface). Offsets are given against the parcels: the picture's own (-0.25, -0.24) m is taken off."""
import json, os, sys
import numpy as np
from shapely.geometry import Polygon
D = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")); PAR = np.array([-0.25, -0.24])

def side_conf(z, k):
    """high | low | unknown for one edge at one station (thresholds set on 24 hand-read sections, tested on 36 others)"""
    st, kerb, vis, mar, rough, beyond = z["q" + k]
    if not z["cov"] or vis < 0.4: return "unknown"        # no picture, or hidden by a tree crown
    if z["junction"]: return "junction"
    if st >= 0.30 and vis >= 0.55 and rough <= 0.35 and mar > -0.05: return "high"
    return "low"

def road_surface():
    """measured road surface as polygons (picture frame), only where both edges are 'high', pulled in by 0.4 m"""
    out = []
    for r in json.load(open(D + "/raw/road_fit.json")):
        S = r["st"]
        for a, b in zip(S[:-1], S[1:]):
            if any(side_conf(q, k) != "high" for q in (a, b) for k in "lr"): continue
            P = [(q["x"] + q["nx"] * o, q["y"] + q["ny"] * o) for q, o in ((a, a["l"] + .4), (b, b["l"] + .4), (b, b["r"] - .4), (a, a["r"] - .4))]; g = Polygon(P)
            if g.is_valid and g.area > 1: out.append(g)
    return out
