#!/usr/bin/env python3
"""Second look at batch 2.
  obs_batch2_check.py draw            30 cells (seed 20261224: 12+ with a zebra or bump, 8+ with no mark at all), fresh crops, no marks -> chk-NN.png (4 per sheet, 44 m at 640 px)
  obs_batch2_check.py score           reads observed/readings/batch2_check_reading.txt (`cell X|B x1 y1 x2 y2`, pixels of the 640 px crop) and compares with the batch 2 marks -> validation.json "batch2"
  obs_batch2_check.py missing         every crossing of crossings_compare.missing_from_game on its own crop (24 m), numbered -> miss-NN.png + miss.json"""
import json, math, os, random, sys
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import obs_common as O
from obs_batch2 import LIST, R, xy, dim_old
B = json.load(open(LIST))
def marks():
    out = {}
    for ln in open(R + "/marks.txt"):
        f = ln.split()
        if "z" not in f[8:]: continue
        cx, cy = xy(f[0]); K = 44 / 384; P = lambda u, v: (cx * 40 - 2 + float(u) * K, cy * 40 + 42 - float(v) * K)
        out.setdefault(f[0], []).append((f[1], P(f[2], f[3]), P(f[4], f[5]), f[7]))
    return out
def sample():
    m = marks(); r = random.Random(20261224); names = [e["c"] for e in B]
    a = r.sample([c for c in names if any(k[0] in "XB" for k in m.get(c, []))], 14)
    b = r.sample([c for c in names if c not in m], 10); c = r.sample([x for x in names if x not in a + b], 6); s = a + b + c; r.shuffle(s); return s
def draw():
    part = {e["c"]: e["partial"] for e in B}; S = sample()
    for n in range(0, len(S), 4):
        sheet = Image.new("RGB", (1312, 1312), (255, 0, 255))
        for i, c in enumerate(S[n:n + 4]):
            cx, cy = xy(c); b = (cx * 40 - 2, cy * 40 - 2, cx * 40 + 42, cy * 40 + 42); im, _ = O.crop(*b, 640)
            if part[c]: im = dim_old(im, *b)
            t = Image.new("RGB", (652, 652), "black"); t.paste(im, (12, 12)); d = ImageDraw.Draw(t)
            for v in range(0, 640, 64):
                d.line([(12 + v, 6), (12 + v, 12)], fill="yellow"); d.text((14 + v, 1), str(v), fill="yellow"); d.line([(6, 12 + v), (12, 12 + v)], fill="yellow"); d.text((0, 14 + v), str(v), fill="yellow")
            d.rectangle([580, 0, 651, 11], fill="black"); d.text((582, 1), c, fill="white"); sheet.paste(t, ((i % 2) * 660, (i // 2) * 660))
        sheet.save(f"{O.SHEETS}/chk-{n // 4 + 1:02d}.png")
    print(len(S), "cells", (len(S) + 3) // 4, "sheets")
def score():
    S = sample(); m = marks(); seen = {}
    for ln in open(R + "/batch2_check_reading.txt"):
        f = ln.split()
        if not f or f[0][0] == "#": continue
        cx, cy = xy(f[0]); P = lambda u, v: (cx * 40 - 2 + float(u) * 44 / 640, cy * 40 + 42 - float(v) * 44 / 640)
        seen.setdefault(f[0], []).append((f[1], P(f[2], f[3]), P(f[4], f[5])))
    mid = lambda a, b: ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); res = {"cells": S, "reader": "same reader as batch 2, fresh crops without marks (not independent)"}
    for k, name in (("X", "zebra"), ("B", "bump")):
        old = [(c, x) for c in S for x in m.get(c, []) if x[0] == k]; new = [(c, x) for c in S for x in seen.get(c, []) if x[0] == k]
        pairs = sorted((math.dist(mid(o[1], o[2]), mid(n[1], n[2])), i, j) for i, (c, o) in enumerate(old) for j, (d, n) in enumerate(new) if c == d)
        ui, uj, mm, ee = set(), set(), [], []
        for d, i, j in pairs:
            if d > 4 or i in ui or j in uj: continue
            ui.add(i); uj.add(j); o, n = old[i][1], new[j][1]; mm.append(d)
            ee += min(([math.dist(o[1], n[1]), math.dist(o[2], n[2])], [math.dist(o[1], n[2]), math.dist(o[2], n[1])]), key=sum)
        q = lambda v, p: round(sorted(v)[min(len(v) - 1, int(p * len(v)))], 2) if v else None
        res[name] = {"recorded": len(old), "read_again": len(new), "matched": len(mm), "recorded_not_seen_again": [[c, x[0], x[3]] for i, (c, x) in enumerate(old) if i not in ui],
                     "seen_now_not_recorded": [[c, [round(v, 1) for v in mid(x[1], x[2])]] for j, (c, x) in enumerate(new) if j not in uj],
                     "centre_error_m": {"median": q(mm, .5), "p90": q(mm, .9)}, "end_error_m": {"median": q(ee, .5), "p90": q(ee, .9), "max": q(ee, 1)}}
    print(json.dumps({k: v for k, v in res.items() if k != "cells"}))
    p = O.OBS + "/validation.json"; v = json.load(open(p)); v["batch2"] = res; json.dump(v, open(p, "w"), indent=1)
def missing():
    M = json.load(open(O.OBS + "/crossings_compare.json"))["missing_from_game"]
    for n in range(0, len(M), 12):
        sheet = Image.new("RGB", (4 * 404, 3 * 404), (255, 0, 255))
        for i, s in enumerate(M[n:n + 12]):
            im, _ = O.crop(s["x"] - 7, s["y"] - 7, s["x"] + 7, s["y"] + 7, 400); d = ImageDraw.Draw(im)
            for dx, dy in ((0, -1), (0, 1), (-1, 0), (1, 0)): d.line([(200 + dx * 185, 200 + dy * 185), (200 + dx * 199, 200 + dy * 199)], fill=(255, 255, 0), width=3)
            d.rectangle([0, 0, 26, 12], fill="black"); d.text((2, 1), str(n + i), fill="white"); sheet.paste(im, ((i % 4) * 404, (i // 4) * 404))
        sheet.save(f"{O.SHEETS}/miss-{n // 12 + 1:02d}.png")
    json.dump(M, open(O.SHEETS + "/miss.json", "w")); print(len(M), "crops", (len(M) + 11) // 12, "sheets")
if __name__ == "__main__": {"draw": draw, "score": score, "missing": missing}[sys.argv[1]]()
