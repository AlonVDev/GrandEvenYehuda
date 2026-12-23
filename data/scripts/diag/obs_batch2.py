#!/usr/bin/env python3
"""Second batch (2026-12-23): road cells that the tiles fetched since 2026-12-23 00:00 UTC cover for the first time (never read, 30%+ imagery) or largely (read before, 25%+ of the cell new).
  obs_batch2.py plan      list the cells once -> observed/readings/batch2_cells.json (main roads first)
  obs_batch2.py marks     sheets b2-NN.png: 9 cells, 44 m at 384 px; the already-read part of a cell is dimmed
  obs_batch2.py trees     sheets b2t-NN.png: 9 cells, 40 m at 384 px, automatic candidates numbered (partial cells: only those in the new part). One process.
  obs_batch2.py addm NN < `i KIND x1 y1 x2 y2 [w] [s|l|g] [+bays]`   (i = 1-9 on the sheet, cell pixels; kinds as obs_new_add.py)
  obs_batch2.py addt NN < `i [x 3,4] [t 2:P] [a px,py,r,T ...]`       (i = 1-9; cells of the sheet not listed are recorded as checked)"""
import calendar, glob, json, math, os, sys, time
from PIL import Image, ImageDraw
from shapely.geometry import LineString
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import obs_common as O
R = O.OBS + "/readings"; LIST = R + "/batch2_cells.json"; D = O.L.D + "/review/observed-trees"; CAND = O.SHEETS + "/b2t-cand.json"
CUT = calendar.timegm((2026, 12, 23, 0, 0, 0))
def new_tile(tx, ty):
    p = f"{O.R.ORTHO}/{O.R.LAYER}/{O.R.Z}/{tx}/{ty}.jpg"
    return os.path.exists(p) and os.path.getmtime(p) > CUT
def box(x0, y0, x1, y1):
    X0, Y1 = O.loc_px(x0, y0); X1, Y0 = O.loc_px(x1, y1); return tuple(int(round(float(v))) for v in (X0, Y0, X1, Y1))
def xy(c): return tuple(int(v) for v in c[1:].split("_"))
def shares(c):
    a, b, cc, d = box(c[0] * 40, c[1] * 40, c[0] * 40 + 40, c[1] * 40 + 40); cov = nw = 0
    for tx in range(a // 256, (cc - 1) // 256 + 1):
        for ty in range(b // 256, (d - 1) // 256 + 1):
            ar = (min(cc, tx * 256 + 256) - max(a, tx * 256)) * (min(d, ty * 256 + 256) - max(b, ty * 256))
            if O.has(tx, ty): cov += ar; nw += ar if new_tile(tx, ty) else 0
    t = (cc - a) * (d - b); return cov / t, nw / t
def plan():
    done = set(open(R + "/cells_done.txt").read().split()); cells = {}
    for r in O.roads(O.CAR):
        ls = LineString([(x + O.R.SHIFT[0], y + O.R.SHIFT[1]) for x, y in r["pts"]])
        for i in range(int(ls.length // 3) + 1):
            p = ls.interpolate(i * 3); c = (math.floor(p.x / 40), math.floor(p.y / 40)); n, q = cells.get(c, (0, 1)); cells[c] = (n + 1, 0 if r["kind"] in O.MAIN else q)
    out = []
    for c, (n, q) in cells.items():
        name = f"c{c[0]}_{c[1]}"
        if n < 3: continue
        cov, nw = shares(c)
        if (name not in done and cov >= 0.3 and nw > 0) or (name in done and nw >= 0.25): out.append({"c": name, "main": q == 0, "partial": name in done})
    out.sort(key=lambda e: (not e["main"], xy(e["c"])[1] // 4, xy(e["c"])[0] // 4, xy(e["c"])[1], xy(e["c"])[0]))
    json.dump(out, open(LIST, "w")); print(len(out), "cells,", sum(e["main"] for e in out), "main,", sum(e["partial"] for e in out), "partial,", math.ceil(len(out) / 9), "sheets")
def dim_old(im, x0, y0, x1, y1):
    a, b, c, d = box(x0, y0, x1, y1); s = im.size[0] / (c - a); dark = Image.eval(im, lambda v: v * 2 // 5)
    for tx in range(a // 256, (c - 1) // 256 + 1):
        for ty in range(b // 256, (d - 1) // 256 + 1):
            if O.has(tx, ty) and not new_tile(tx, ty):
                q = (max(0, int((tx * 256 - a) * s)), max(0, int((ty * 256 - b) * s)), min(im.size[0], int((tx * 256 + 256 - a) * s) + 1), min(im.size[1], int((ty * 256 + 256 - b) * s) + 1))
                if q[2] > q[0] and q[3] > q[1]: im.paste(dark.crop(q), q[:2])
    return im
def marks():
    L = json.load(open(LIST))
    for s in range(0, len(L), 9):
        sheet = Image.new("RGB", (3 * 404, ((len(L[s:s + 9]) - 1) // 3 + 1) * 404), (255, 0, 255))
        for i, e in enumerate(L[s:s + 9]):
            cx, cy = xy(e["c"]); b = (cx * 40 - 2, cy * 40 - 2, cx * 40 + 42, cy * 40 + 42); im, _ = O.crop(*b, 384)
            if e["partial"]: im = dim_old(im, *b)
            t = Image.new("RGB", (400, 400), "black"); t.paste(im, (16, 16)); d = ImageDraw.Draw(t)
            for v in range(0, 384, 64):
                d.line([(16 + v, 11), (16 + v, 16)], fill="yellow"); d.text((18 + v, 3), str(v), fill="yellow")
                d.line([(11, 16 + v), (16, 16 + v)], fill="yellow"); d.text((0, 18 + v), str(v), fill="yellow")
            d.rectangle([330, 0, 399, 13], fill="black"); d.text((332, 2), e["c"], fill="white"); sheet.paste(t, ((i % 3) * 404, (i // 3) * 404))
        sheet.save(f"{O.SHEETS}/b2-{s // 9 + 1:02d}.png")
    print(math.ceil(len(L) / 9), "sheets")
def trees():
    from obs_trees import detect
    L = json.load(open(LIST)); cand = {}; os.makedirs(D, exist_ok=True)
    for s in range(0, len(L), 9):
        sheet = Image.new("RGB", (3 * 387, ((len(L[s:s + 9]) - 1) // 3 + 1) * 387), (255, 0, 255))
        for i, e in enumerate(L[s:s + 9]):
            c = e["c"]; cx, cy = xy(c); b = (cx * 40, cy * 40, cx * 40 + 40, cy * 40 + 40); f = f"{D}/{c}.json"
            if not e["partial"] and os.path.exists(f): det = json.load(open(f))
            else:
                det = detect((cx, cy)) or []
                if not e["partial"]: json.dump(det, open(f, "w"))
                else: det = [t for t in det if new_tile(*(int(float(v)) // 256 for v in O.loc_px(t[0], t[1])))]
            cand[c] = det; im, _ = O.crop(*b, 384)
            if e["partial"]: im = dim_old(im, *b)
            d = ImageDraw.Draw(im); k = 9.6
            for n, (x, y, dm, _t) in enumerate(det, 1):
                px, py, r = (x - cx * 40) * k, (cy * 40 + 40 - y) * k, dm / 2 * k
                d.ellipse([px - r, py - r, px + r, py + r], outline=(0, 255, 255)); d.text((px - 4, py - 5), str(n), fill=(255, 255, 0))
            d.rectangle([0, 0, 62, 13], fill="black"); d.text((2, 1), c, fill="white"); sheet.paste(im, ((i % 3) * 387, (i // 3) * 387))
        sheet.save(f"{O.SHEETS}/b2t-{s // 9 + 1:02d}.png"); json.dump(cand, open(CAND, "w"))
    print(math.ceil(len(L) / 9), "tree sheets")
def addm(nn):
    cells = json.load(open(LIST))[(nn - 1) * 9:nn * 9]; out = []
    for ln in sys.stdin.read().replace(";", "\n").split("\n"):
        f = ln.split()
        if not f: continue
        c = cells[int(f[0]) - 1]["c"]; f = f[1:]; conf = f.pop() if f[-1] in ("s", "l", "g") else "s"
        n = next((x[1:] for x in f if x.startswith("+")), None); f = [x for x in f if not x.startswith("+")]
        x1, y1, x2, y2 = (float(v) for v in f[1:5]); w = float(f[5]) if len(f) > 5 else 0
        out.append(f"{c} {f[0]} {x1:.0f} {y1:.0f} {x2:.0f} {y2:.0f} {w:.0f} {conf}" + (f" +{n}" if n else "") + (" e" if f[0] in "XH" else "") + " z")
    open(R + "/marks.txt", "a").write("".join(l + "\n" for l in out))
    done = set(open(R + "/cells_done.txt").read().split())
    open(R + "/cells_done.txt", "a").write("".join(e["c"] + "\n" for e in cells if e["c"] not in done))
    print(nn, len(out), "marks")
def addt(nn):
    cells = json.load(open(LIST))[(nn - 1) * 9:nn * 9]; cand = json.load(open(CAND)); C = {e["c"]: {"false": [], "types": {}, "add": []} for e in cells}
    for ln in sys.stdin.read().split("\n"):
        f = ln.split()
        if not f: continue
        c = cells[int(f[0]) - 1]["c"]; cx, cy = xy(c); mode = None
        for tok in f[1:]:
            if tok in ("x", "t", "a"): mode = tok; continue
            if mode == "x": C[c]["false"] += [int(v) for v in tok.split(",")]
            elif mode == "t": C[c]["types"].update({int(a): b for a, b in (p.split(":") for p in tok.split(","))})
            else:
                px, py, r, t = tok.split(","); k = 40 / 384
                C[c]["add"].append([round(cx * 40 + float(px) * k, 1), round(cy * 40 + 40 - float(py) * k, 1), round(2 * float(r) * k, 1), t])
    with open(R + "/trees_eye.jsonl", "a") as fh:
        for e in cells:
            c = e["c"]; r = C[c]
            if e["partial"]:          # candidates of the new part are not in the cached pre-pass: the ones kept become additions
                code = {"broadleaf": "B", "olive_grey": "O", "unsure": "U"}
                r = {"false": [], "types": {}, "add": r["add"] + [[x, y, d, r["types"].get(n, code[t])] for n, (x, y, d, t) in enumerate(cand[c], 1) if n not in r["false"]]}
            fh.write(json.dumps({"cell": c, **r}, separators=(",", ":")) + "\n")
    open(R + "/tree_cells_done.txt", "a").write("".join(e["c"] + "\n" for e in cells))
    print(nn, sum(len(v["false"]) for v in C.values()), "removed,", sum(len(v["add"]) for v in C.values()), "added")
if __name__ == "__main__":
    a = sys.argv[1]
    if a in ("addm", "addt"): {"addm": addm, "addt": addt}[a](int(sys.argv[2]))
    else: {"plan": plan, "marks": marks, "trees": trees}[a]()
