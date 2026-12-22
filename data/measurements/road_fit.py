#!/usr/bin/env python3
"""Real road surface edges on the cached 2026 aerial, for every car road with imagery (no network). Re-runnable: run again when more tiles arrive.
Writes raw/road_fit.json (working file, all stations); road_report.py turns it into measurements/road-alignment.json.
Usage: road_fit.py [--all] [way id ...]      (2 processes; without --all only roads that gained tiles are measured again)

How it works, per OSM way (tile pieces joined again), in a picture straightened along our centre line (x = metres to the right of it, +-16 m):
 1. street space: the gap between private parcels (cadastre) at each station, 4 m apart; parcels that are planned or shaped as streets do not count as private;
 2. seed: the 4 m wide strip that looks most like one even road surface, near the middle of the street space and near our line moved by the usual shift;
 3. the surface colour is learned from the seed strip, lit and shaded separately. Tree crowns are 'unknown', never surface or not-surface;
 4. each edge = where the surface colour stops, helped by the bright kerb line and the parcel limit, solved along the whole road at once so single cars cannot pull it;
 5. confidence per station and side: colour step, kerb line, share of the edge that is not hidden (crowns), agreement with neighbours."""
import json, math, os, sys
import numpy as np
from multiprocessing import Pool
from scipy import ndimage as ndi
from shapely.geometry import LineString, MultiPolygon, Point, box
from shapely.ops import unary_union
from shapely.strtree import STRtree
from align_lib import *
DX, DS, ST, HALF = 0.125, 0.25, 4.0, 16.0        # across step, along step, station spacing, half width of the strip (m)
OFF = np.arange(-HALF, HALF, DX) + DX / 2; NX = len(OFF); USUAL = np.array([-1.0, -1.7])

NF = 15       # edge cues: colour step, surface run, bright kerb line, painted-kerb rhythm, past the parcel line, on the parcel line, any colour change, near our own edge, past the twin's middle, redder outside, greener outside, kerb line x colour step, rhythm x colour step, surface goes on 0.5-3 m outside, dark or light clutter (cars) just inside
WT = np.array([1.3, 0.55, 0.9, 0.0, -1.6, 0.0, 0.0, 0.0, -1.6, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0]); LAM = 0.10
if os.path.exists(os.path.dirname(os.path.abspath(__file__)) + "/road_fit_weights.json"): _w = json.load(open(os.path.dirname(os.path.abspath(__file__)) + "/road_fit_weights.json")); WT, LAM = np.array(_w["weights"]), _w["lam"]
def ways(G):
    """join the tile pieces of each way in order; pieces that do not touch stay apart (id, part)"""
    by = {}
    for r in G["roads"]:
        if r["kind"] in CAR and not r.get("tunnel") and not r.get("bridge"): by.setdefault(r["id"], []).append(r)
    out = []
    for wid, rs in by.items():
        ch = [{"pts": [tuple(p) for p in r["pts"]], "nodes": list(r.get("nodes") or [None] * len(r["pts"]))} for r in rs]; again = True
        while again:
            again = False
            for a in ch:
                for b in ch:
                    if a is not b and math.dist(a["pts"][-1], b["pts"][0]) < 0.25: a["pts"] += b["pts"][1:]; a["nodes"] += b["nodes"][1:]; ch.remove(b); again = True; break
                if again: break
        for k, c in enumerate(ch):
            if len(c["pts"]) > 1 and LineString(c["pts"]).length > 6: out.append({"id": wid, "part": k, "kind": rs[0]["kind"], "w": rs[0]["w"], "name": rs[0].get("name"), "oneway": rs[0].get("oneway"), "parking": rs[0].get("parking"), "sidewalk_w": rs[0].get("sidewalk_w"), **c})
    return out

def street_space():
    """union of the private parcels (everything that is not a street parcel)"""
    P = [p for p, _ in parcels() if p.area > 5]; road = [p for p, f in parcels("retzefmigrashim") if "דרך" in str(f.get("יעוד")) or "דרכים" in str(f.get("תרגום יעוד"))]
    ru = unary_union(road); priv = []
    for p in P:
        thin = 2 * p.area / p.length < 9 and p.length > 150      # mean width under ~9 m and long
        if p.intersection(ru).area / p.area > 0.55 or thin: continue
        priv.append(p)
    return priv

def frame(ls, step=DS):
    n = max(2, int(ls.length / step)); s = (np.arange(n) + 0.5) * ls.length / n
    p = np.array([ls.interpolate(a).coords[0] for a in s]); a_ = np.array([ls.interpolate(min(a + 2, ls.length)).coords[0] for a in s]); b_ = np.array([ls.interpolate(max(a - 2, 0)).coords[0] for a in s])
    t = a_ - b_; t /= np.maximum(np.hypot(*t.T), 1e-6)[:, None]; return s, p, t, np.stack([t[:, 1], -t[:, 0]], 1)

def chain(S, lam, cap):
    """best offset index per station: maximise sum S[i, k] - lam * min(|dk|, cap)"""
    S = S.astype(np.float32); n, m = S.shape; k = np.arange(m, dtype=np.float32); C = lam * np.minimum(np.abs(k[:, None] - k[None]), cap); V = S[0].copy(); B = np.zeros((n, m), int)
    for i in range(1, n): T = V[None] - C; B[i] = T.argmax(1); V = T.max(1) + S[i]
    out = np.zeros(n, int); out[-1] = V.argmax()
    for i in range(n - 1, 0, -1): out[i - 1] = B[i, out[i]]
    return out

def marginal(S, lam, cap):
    """probability of every offset at every station, neighbours taken into account (forward-backward on the same chain; windows overlap, so scores are damped by 0.6)"""
    S = np.maximum(0.6 * S, -40); n, m = S.shape; k = np.arange(m); T = np.exp(-0.6 * lam * np.minimum(np.abs(k[:, None] - k[None]), cap)); E = np.exp(S - S.max(1, keepdims=True)); f = E.copy(); b = np.ones((n, m))
    for i in range(1, n): f[i] = (f[i - 1] @ T) * E[i]; f[i] /= f[i].sum()
    for i in range(n - 2, -1, -1): b[i] = T @ (b[i + 1] * E[i + 1]); b[i] /= b[i].sum()
    p = f * b; return p / p.sum(1, keepdims=True)

def tiles_near(ls):
    q = to_px(np.array([ls.interpolate(a).coords[0] for a in np.arange(0, ls.length + 1, 12)])); T = {(int(a), int(b)) for d in (-110, 0, 110) for f in (-110, 0, 110) for a, b in (q + (d, f)) // 256}
    return sum(os.path.exists(f"{R.ORTHO}/{R.LAYER}/{R.Z}/{x}/{y}.jpg") for x, y in T)

def run_way(w, dbg=False):
    ls = LineString(w["pts"]); s, p, t, nrm = frame(ls); xy = p[:, None] + OFF[None, :, None] * nrm[:, None]
    rgb, ok = sample(xy)
    cov = ok[:, np.abs(OFF) < 9].mean(1) > 0.98
    if cov.sum() * DS < 6: return None
    n = max(1, int(round(ls.length / ST))); st = (np.arange(n) + 0.5) * ls.length / n; si = np.clip((st / ls.length * len(s)).astype(int), 0, len(s) - 1)
    lum = rgb @ LUM.astype(np.float32); r, g, b = np.moveaxis(rgb, -1, 0)
    veg = ok & (((g > r + 0.005) & (g > b + 0.025) & (lum < 0.5)) | ((g > r + 0.03) & (g > b + 0.03))); veg = ndi.binary_dilation(ndi.binary_opening(veg, iterations=2), iterations=2)
    c1, c2 = (r - g) / (lum + 0.08), (g - b) / (lum + 0.08); shade = lum < 0.24; use = ok & ~veg
    # street space at each station: nearest private parcel to the left / right of the road's own gap
    lim = np.full((n, 2), np.nan)
    for i in range(n):
        k = si[i]; q = LineString([p[k] - nrm[k] * HALF, p[k] + nrm[k] * HALF]); ins = np.zeros(NX, bool); pts = xy[k]
        for j in TREE.query(q):
            it = PRIV[j].intersection(q)
            for z in getattr(it, "geoms", [it]):
                if z.geom_type != "LineString" or z.is_empty: continue
                d = sorted(float(np.dot(np.array(c) - p[k], nrm[k])) for c in (z.coords[0], z.coords[-1])); ins |= (OFF >= d[0]) & (OFF <= d[1])
        lab, m = ndi.label(~ins); best = None; exp = float(np.dot(USUAL, nrm[k]))
        for a in range(1, m + 1):
            e = np.nonzero(lab == a)[0]; lo, hi = OFF[e[0]], OFF[e[-1]]
            if hi - lo < 3.5: continue
            d = max(lo - exp, exp - hi, 0)
            if d < 4 and (best is None or d < best[0]): best = (d, lo, hi, e[0] > 0, e[-1] < NX - 1)
        if best: lim[i] = (best[1] if best[3] else np.nan, best[2] if best[4] else np.nan)
    # twin carriageway: a parallel car road next to us, so neither may cross the middle between the two lines
    twin = np.full((n, 2), np.nan)
    for i in range(n):
        k = si[i]; q = LineString([p[k] - nrm[k] * 13, p[k] + nrm[k] * 13])
        for j in WTREE.query(q):
            if WS[j]["id"] == w["id"] or WS[j]["kind"] == "service": continue
            it = WL[j].intersection(q)
            for z_ in getattr(it, "geoms", [it]):
                if z_.is_empty or z_.geom_type != "Point": continue
                d = float(np.dot(np.array(z_.coords[0]) - p[k], nrm[k])); a = WL[j].project(z_); v = np.subtract(WL[j].interpolate(min(a + 1, WL[j].length)).coords[0], WL[j].interpolate(max(a - 1, 0)).coords[0])
                if abs(d) < 4 or abs(np.dot(v / max(np.hypot(*v), 1e-6), t[k])) < 0.9: continue
                m_ = int(d > 0); twin[i, m_] = d / 2 if np.isnan(twin[i, m_]) or abs(d / 2) < abs(twin[i, m_]) else twin[i, m_]
    exp_ = nrm[si] @ USUAL      # both carriageways moved alike
    # seed strip
    win = [slice(max(0, k - int(14 / DS)), k + int(14 / DS)) for k in si]; cen = np.arange(-8, 8.01, 0.5); S = np.zeros((n, len(cen)))
    for i in range(n):
        W = win[i]; u, l_, a_, b_ = use[W], lum[W], c1[W], c2[W]; exp = float(np.dot(USUAL, nrm[si[i]])); mid = np.nanmean(lim[i]) if np.isfinite(lim[i]).all() else None
        for j, c in enumerate(cen):
            x = np.abs(OFF - c) < 1.75; m = u[:, x]; tot = m.size; lit = m & (l_[:, x] >= 0.24)
            if lit.sum() < 0.12 * tot: S[i, j] = -0.35
            else:
                L_, A_, B_ = l_[:, x][lit], a_[:, x][lit], b_[:, x][lit]; mm = np.median(L_), np.median(A_), np.median(B_)
                same = (np.abs(L_ - mm[0]) < 0.07) & (np.abs(A_ - mm[1]) < 0.06) & (np.abs(B_ - mm[2]) < 0.07); S[i, j] = same.sum() / tot + 0.5 * (m & (l_[:, x] < 0.24)).sum() / tot - 0.8 * max(0, mm[2] - 0.32) - 0.4 * max(0, mm[0] - 0.62)
            S[i, j] -= 0.012 * (c - exp) ** 2 + (0.012 * (c - mid) ** 2 if mid is not None else 0)
            if np.isfinite(lim[i, 0]): S[i, j] -= 0.15 * max(0, lim[i, 0] + 1.75 - c)
            if np.isfinite(lim[i, 1]): S[i, j] -= 0.15 * max(0, c + 1.75 - lim[i, 1])
            if np.isfinite(twin[i, 0]): S[i, j] -= 0.15 * max(0, twin[i, 0] + exp + 1.75 - c)
            if np.isfinite(twin[i, 1]): S[i, j] -= 0.15 * max(0, c + 1.75 - twin[i, 1] - exp)
    seed = cen[chain(S, 0.10, 6)]
    # surface likelihood with the learned colours, two rounds (the second round is centred on the first result)
    e = None
    for rnd in range(2):
        A = np.zeros((n, NX)); V = np.zeros((n, NX)); K = np.zeros((n, NX)); Gd = np.zeros((n, NX)); model = np.zeros((n, 3)); ALT = np.zeros((n, NX)); MC = np.zeros((n, NX, 3))
        for i in range(n):
            half = 1.5 if e is None else float(np.clip((e[1][i] - e[0][i]) / 2 - 0.8, 1.2, 2.5)); c = seed[i] if e is None else (e[0][i] + e[1][i]) / 2
            W = slice(max(0, si[i] - int(16 / DS)), si[i] + int(16 / DS)); x = np.abs(OFF - c) < half
            f = np.stack([lum[W], c1[W], c2[W]], -1); u = use[W]; sh = shade[W]; core = u[:, x]; F = f[:, x]; lit = core & ~sh[:, x]; dk = core & sh[:, x]
            like = np.zeros(u.shape, np.float32); tol = np.array([0.065, 0.045, 0.055])
            if lit.sum() > 60:
                m0 = np.median(F[lit], 0); q = np.abs(F[lit] - m0); sd = np.clip(1.48 * np.median(q, 0), tol * 0.6, tol * 1.2); d2 = (((f - m0) / sd) ** 2).sum(-1); like = np.where(~sh, np.exp(-d2 / 6), 0); model[i] = m0
            if dk.sum() > 60:
                m1 = np.median(F[dk], 0); d2 = (((f - m1) / np.array([0.04, 0.10, 0.12])) ** 2).sum(-1); like = np.where(sh, np.exp(-d2 / 6), like)
            else: u = u & ~sh      # shade with no reference on the road itself says nothing
            N = slice(max(0, si[i] - int(5 / DS)) - W.start, si[i] - W.start + int(5 / DS)); ul, lk = u[N], like[N]
            V[i] = ul.mean(0); A[i] = (lk * ul).sum(0) / np.maximum(ul.sum(0), 1)
            l_ = np.where(ul, lum[W][N], np.nan)
            z = lum[W][N]; ridge = z - 0.5 * (np.roll(z, 4, 1) + np.roll(z, -4, 1)); K[i] = np.clip((ridge * ul).sum(0) / np.maximum(ul.sum(0), 1), -0.03, 0.1)
            ZZ = np.where(ul, ridge, 0) - np.where(ul, ridge, 0).mean(0); fr = np.fft.rfftfreq(len(ZZ), DS); P2 = np.abs(np.fft.rfft(ZZ, axis=0)) ** 2; bd = (fr > 0.40) & (fr < 1.1)
            ALT[i] = np.sqrt(P2[bd].max(0)) / len(ZZ) * 40 if bd.any() else 0; MC[i] = (f[N] * ul[..., None]).sum(0) / np.maximum(ul.sum(0), 1)[:, None]
        A = ndi.gaussian_filter1d(A, 1.0, axis=1); ALT = ndi.gaussian_filter1d(ALT, 1.0, axis=1); K = ndi.gaussian_filter1d(K, 1.0, axis=1)
        cs = np.cumsum(np.pad((A - 0.30) * np.minimum(V * 1.5, 1) * DX, ((0, 0), (1, 0))), 1)[:, 1:]
        def box_(M, a, b): c_ = np.cumsum(np.pad(M, ((0, 0), (1, 0))), 1); i0 = np.clip(np.arange(NX) + a, 0, NX); i1 = np.clip(np.arange(NX) + b, 0, NX); return (c_[:, i1] - c_[:, i0]) / np.maximum(i1 - i0, 1)
        VA = A * V; inR = box_(VA, -8, 0) / np.maximum(box_(V, -8, 0), .15); outR = box_(VA, 1, 9) / np.maximum(box_(V, 1, 9), .15)
        inL = box_(VA, 1, 9) / np.maximum(box_(V, 1, 9), .15); outL = box_(VA, -8, 0) / np.maximum(box_(V, -8, 0), .15)
        res = []; con = []; ctr = seed if e is None else (e[0] + e[1]) / 2; feats = []
        gm = np.abs(ndi.gaussian_filter1d(MC, 1.5, axis=1, order=1)).sum(-1) / DX; red = MC[..., 1] - model[:, None, 1]
        for sd_, (stp, sgn) in enumerate(((inL - outL, -1), (inR - outR, 1))):
            Fe = np.zeros((n, NX, NF), np.float32); reach = (OFF[None] - ctr[:, None]) * sgn; Q = np.full((n, NX), -30.0)
            k0 = np.argmin(np.abs(OFF[None] - ctr[:, None]), 1); gain = (cs - cs[np.arange(n), k0][:, None]) * sgn; L_ = lim[:, sd_][:, None]; tw = (twin[:, sd_] + exp_)[:, None]; ew = (exp_ + sgn * w["w"] / 2)[:, None]
            rin, rout = (box_(red, 1, 9), box_(red, -9, -1)) if sgn < 0 else (box_(red, -8, 0), box_(red, 1, 9)); vin, vout = (box_(1 - V, 1, 9), box_(1 - V, -9, -1)) if sgn < 0 else (box_(1 - V, -8, 0), box_(1 - V, 1, 9))
            Fe[..., 0] = np.clip(stp, -.5, 1) * np.minimum(1, V * 2); Fe[..., 1] = gain; Fe[..., 2] = K * 10; Fe[..., 3] = ALT
            Fe[..., 4] = np.where(np.isfinite(L_), np.clip((OFF - L_) * sgn - 0.3, 0, 4), 0); Fe[..., 5] = np.where(np.isfinite(L_), np.exp(-np.abs(OFF - L_) / 0.5), 0); Fe[..., 6] = np.minimum(gm, 1.5)
            Fe[..., 7] = -np.log1p(((OFF - ew) / 2.0) ** 2); Fe[..., 8] = np.where(np.isfinite(tw), np.clip((OFF - tw) * sgn - 0.5, 0, 4), 0); Fe[..., 9] = np.clip(rout - rin, -0.2, 0.2) * 10; Fe[..., 10] = vout - vin
            st0 = np.clip(stp, 0, 1); Fe[..., 11] = Fe[..., 2] * st0; Fe[..., 12] = Fe[..., 3] * st0; Fe[..., 13] = box_(A, -24, -4) if sgn < 0 else box_(A, 5, 25); Fe[..., 14] = box_(1 - A, 2, 14) if sgn < 0 else box_(1 - A, -13, -1)
            m = (reach >= 1.4) & (reach <= 10.5); Q[m] = (Fe @ WT)[m]; feats.append((Fe, m))
            path = chain(Q, LAM, 30); res.append(OFF[path]); con.append((stp[np.arange(n), path], K[np.arange(n), path], Q, path))
        if rnd:      # third look: the road keeps its width, so a sure edge helps the unsure one opposite
            pm = [marginal(c[2], LAM, 30) for c in con]; ps = [np.array([q[i][np.abs(OFF - r_[i]) <= 0.51].sum() for i in range(n)]) for q, r_ in zip(pm, res)]; both = (ps[0] > .7) & (ps[1] > .7)
            if both.sum() >= 5:
                W0 = float(np.median((res[1] - res[0])[both])); new = []
                for sd_, sgn in ((0, -1), (1, 1)):
                    Q = con[sd_][2] - np.where(ps[1 - sd_] > .7, 1.0, 0.0)[:, None] * 0.8 * np.log1p((((OFF[None] - res[1 - sd_][:, None]) * sgn - W0) / 0.7) ** 2)
                    path = chain(Q, LAM, 30); new.append((OFF[path], (con[sd_][0], con[sd_][1], Q, path)))
                res = [v[0] for v in new]; stps = [((inL - outL), (inR - outR))[k_][np.arange(n), v[1][3]] for k_, v in enumerate(new)]; con = [(stps[k_], K[np.arange(n), v[1][3]], v[1][2], v[1][3], marginal(v[1][2], LAM, 30)) for k_, v in enumerate(new)]
            else: con = [(*c[:4], q) for c, q in zip(con, pm)]
        e = res
    if dbg: return st, feats, V
    # confidence
    out = []; ntiles = tiles_near(ls)
    near = [JT[j] for j in JTREE.query(ls.buffer(14))]; ends = (Point(w["pts"][0]), Point(w["pts"][-1]))
    wn = set(x for x in w["nodes"] if x is not None)
    for i in range(n):
        k = si[i]; P_ = Point(p[k]); junc = any(P_.distance(q) < rad for nd, q, rad, cnt in near if nd in wn)
        rec = {"s": round(float(st[i]), 1), "x": round(float(p[k, 0]), 1), "y": round(float(p[k, 1]), 1), "nx": round(float(nrm[k, 0]), 3), "ny": round(float(nrm[k, 1]), 3), "l": round(float(e[0][i]), 2), "r": round(float(e[1][i]), 2),
               "lim": [None if np.isnan(v) else round(float(v), 2) for v in lim[i]], "junction": junc, "twin": bool(np.isfinite(twin[i]).any()), "cov": bool(cov[max(0, k - 8):k + 8].all()), "surf": [round(float(v), 3) for v in model[i]]}
        for sd_, nm in enumerate("lr"):
            stp, kb, Q, path, pm = con[sd_]; j = path[i]; lo, hi = max(0, j - 6), min(NX, j + 7); vis = float(V[i, lo:hi].mean())
            far = np.abs(np.arange(NX) - j) > 10; mar = float(Q[i, j] - Q[i][far].max())
            w_ = path[max(0, i - 2):i + 3]; rough = float(np.abs(OFF[w_] - OFF[j]).mean())
            out_v = V[i, (j + 1):(j + 13)] if nm == "r" else V[i, max(0, j - 12):j]
            rec["p" + nm] = round(float(pm[i][np.abs(OFF - OFF[j]) <= 0.51].sum()), 3)
            rec["q" + nm] = [round(float(stp[i]), 2), round(float(kb[i]), 3), round(vis, 2), round(mar, 2), round(rough, 2), round(float(out_v.mean()) if len(out_v) else 0, 2)]
        out.append(rec)
    # parked cars just outside the edge of the driving surface: a strip that is full of light/dark changes, up to the parcel line
    for i, rec in enumerate(out):
        N = slice(max(0, si[i] - int(10 / DS)), si[i] + int(10 / DS)); rec["bay"] = []; z = lum[N]; u = use[N]; far_ = np.abs(z - model[i, 0]) > 0.17
        chroma = np.abs(rgb[N].max(-1) - rgb[N].min(-1)); busy = ((far_ & ((z > 0.62) | (z < 0.30)) & u).sum(0) / np.maximum(u.sum(0), 1)) * (u.mean(0) > 0.4)
        busy = ndi.gaussian_filter1d(busy, 2); bright = ((z > 0.62) & (chroma < 0.12) & u).sum(0) / np.maximum(u.sum(0), 1)
        for sd_, sgn in ((0, -1), (1, 1)):
            j = int(np.argmin(np.abs(OFF - e[sd_][i]))); d_ = 0.0; miss = 0; m_ = []
            for q_ in range(1, int(6 / DX)):
                jj = j + sgn * q_
                if not 0 <= jj < NX or (np.isfinite(lim[i, sd_]) and (OFF[jj] - lim[i, sd_]) * sgn > 0.2): break
                if busy[jj] > 0.22: d_ = q_ * DX; m_.append(busy[jj]); miss = 0
                else:
                    miss += 1
                    if miss * DX > 0.6: break
            a, b2 = sorted((j, j + sgn * int(max(d_, 1) / DX))); hb = float(bright[max(a, 0):b2].mean())
            rec["bay"].append([round(d_, 2), round(float(np.mean(m_)), 2), round(hb, 2)] if d_ >= 1.4 and hb > 0.07 else None)
    # paved share between the edge and the parcel line, per side (sidewalk)
    for i, rec in enumerate(out):
        N = slice(max(0, si[i] - int(4 / DS)), si[i] + int(4 / DS)); rec["sw"] = []
        for sd_, sgn in ((0, -1), (1, 1)):
            L_ = lim[i, sd_]; e_ = e[sd_][i]
            if np.isnan(L_) or (L_ - e_) * sgn < 0.4: rec["sw"].append(None); continue
            a, b2 = sorted((e_ + 0.15 * sgn, L_)); x = (OFF > a) & (OFF < b2); vv = veg[N][:, x]; u = use[N][:, x]
            f1, f2 = c1[N][:, x][u], c2[N][:, x][u]; lit = lum[N][:, x][u] > 0.24; sf = vv.mean()
            earth = ((f2 > 0.42) & lit).sum() / max(lit.sum(), 1)
            rec["sw"].append([round(float(abs(L_ - e_)), 2), round(float(sf), 2), round(float(earth), 2)])
    return {k: w[k] for k in ("id", "part", "kind", "w", "name", "oneway", "parking", "sidewalk_w")} | {"len": round(ls.length, 1), "tiles": ntiles, "st": out}

G = game(); W = ways(G); PRIV = street_space(); TREE = STRtree(PRIV)
_n = {}
for w in W:
    for q, p in zip(w["nodes"], w["pts"]):
        if q is not None: _n.setdefault(q, []).append((w["id"], w["kind"], p, w["w"], q in (w["nodes"][0], w["nodes"][-1])))
JT = []
for q, v in _n.items():
    if len(v) >= 3 or (len(v) == 2 and not (v[0][4] and v[1][4])): JT.append((q, Point(v[0][2]), 6.0 if sum(z[1] != "service" for z in v) < 2 or sorted(z[1] for z in v)[-1] == "service" else 10.0, len(v)))
JTREE = STRtree([j[1] for j in JT])

WS = W; WL = [LineString(w["pts"]) for w in W]; WTREE = STRtree(WL)

if __name__ == "__main__":
    F_ = D + "/raw/road_fit.json"; args = [a for a in sys.argv[1:] if a != "--all"]; old = {}
    if os.path.exists(F_) and "--all" not in sys.argv: old = {(r["id"], r["part"]): r for r in json.load(open(F_))}
    sel = [w for w in W if (not args or w["id"] in args)]
    if not args: sel = [w for w in sel if (tn := tiles_near(LineString(w["pts"]))) and ((w["id"], w["part"]) not in old or old[(w["id"], w["part"])]["tiles"] != tn)]      # only roads that gained tiles
    with Pool(2) as pool:
        for r in pool.imap_unordered(run_way, sel, chunksize=4):
            if r: old[(r["id"], r["part"])] = r
    res = sorted(old.values(), key=lambda r: (r["id"], r["part"])); json.dump(res, open(F_, "w"))
    print(len(W), "ways,", len(sel), "measured now,", len(res), "with imagery,", sum(len(r["st"]) for r in res), "stations")
