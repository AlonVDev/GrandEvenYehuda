// Small mesh builder for scripted models: positions, normals, uvs, indices; tubes, lathes, boxes, cards.
// Frame: glTF / three.js, metres, Y up, model base at the origin.
export function rng(seed) {
  let a = seed >>> 0;
  const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.range = (lo, hi) => lo + (hi - lo) * r();
  r.gauss = () => { let s = 0; for (let i = 0; i < 4; i++) s += r(); return (s - 2) / 0.577; };
  return r;
}

export const v3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
};

/** Any vector perpendicular to d. */
function perp(d) { const a = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]; return v3.norm(v3.cross(d, a)); }

export class Mesh {
  constructor() { this.pos = []; this.nrm = []; this.uv = []; this.idx = []; }
  get vcount() { return this.pos.length / 3; }
  get tris() { return this.idx.length / 3; }
  vert(p, n, uv) { this.pos.push(p[0], p[1], p[2]); this.nrm.push(n[0], n[1], n[2]); this.uv.push(uv[0], uv[1]); return this.vcount - 1; }
  tri(a, b, c) { this.idx.push(a, b, c); }
  quad(a, b, c, d) { this.idx.push(a, b, c, a, c, d); }
  /** Two-sided thin sheet: a copy of the triangles from `from` on, reversed and pushed back 3 cm, same normals.
   *  Whichever side is seen is a front face, so three.js never flips the normal to the dark side. */
  backSide(from) {
    const map = new Map(), n0 = this.idx.length;
    for (let i = from; i < n0; i += 3) {
      const t = this.idx.slice(i, i + 3), P = (k) => this.pos.slice(k * 3, k * 3 + 3);
      const n = v3.norm(v3.cross(v3.sub(P(t[1]), P(t[0])), v3.sub(P(t[2]), P(t[0]))));
      for (const k of t) if (!map.has(k)) map.set(k, this.vert(v3.add(P(k), v3.mul(n, -0.03)), this.nrm.slice(k * 3, k * 3 + 3), this.uv.slice(k * 2, k * 2 + 2)));
      this.tri(map.get(t[0]), map.get(t[2]), map.get(t[1]));
    }
  }
  /** Quad whose front face looks toward F (double-sided cards: the front gets the lit normal). */
  quadFacing(a, b, c, d, F) {
    const P = (i) => [this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]];
    const n = v3.cross(v3.sub(P(b), P(a)), v3.sub(P(c), P(a)));
    if (v3.dot(n, F) >= 0) this.quad(a, b, c, d); else this.quad(a, d, c, b);
  }

  /** Tube along points pts[i] with radii rad[i], `sides` around. UV: u around (0..1) mapped into cell, v by length/period.
   *  Frames are parallel-transported so the tube does not twist. cap: close the end with a cone tip. */
  tube(pts, rad, sides, cell, { period = 2, cap = false, startCap = false, v0 = 0 } = {}) {
    const n = pts.length; if (n < 2) return;
    let t = v3.norm(v3.sub(pts[1], pts[0])), nrm = perp(t), dist = v0;
    const R = [];
    for (let i = 0; i < n; i++) {
      const tn = i < n - 1 ? v3.norm(v3.sub(pts[i + 1], pts[i])) : t;
      const ti = i === 0 ? tn : v3.norm(v3.add(t, tn));
      nrm = v3.norm(v3.sub(nrm, v3.mul(ti, v3.dot(nrm, ti))));   // parallel transport
      const bin = v3.cross(ti, nrm);
      if (i > 0) dist += v3.len(v3.sub(pts[i], pts[i - 1]));
      R.push({ p: pts[i], nrm, bin, r: rad[i], v: dist / period }); t = tn;
    }
    const mk = (q, v) => { const ring = []; for (let s = 0; s <= sides; s++) { const a = (s / sides) * Math.PI * 2; const dir = v3.add(v3.mul(q.nrm, Math.cos(a)), v3.mul(q.bin, Math.sin(a))); ring.push(this.vert(v3.add(q.p, v3.mul(dir, q.r)), dir, [cell ? cell.u0 + (cell.u1 - cell.u0) * s / sides : s / sides, cell ? cell.v0 + (cell.v1 - cell.v0) * Math.min(1, v) : v])); } return ring; };
    let base = Math.floor(R[0].v), prevRing = mk(R[0], R[0].v - base); const rings = [prevRing];
    for (let i = 1; i < n; i++) {
      const ring = mk(R[i], R[i].v - base);
      for (let s = 0; s < sides; s++) this.quad(prevRing[s], prevRing[s + 1], ring[s + 1], ring[s]);
      if (R[i].v - base >= 1 && i < n - 1) { base = Math.floor(R[i].v); prevRing = mk(R[i], R[i].v - base); } else prevRing = ring;
      rings.push(prevRing);
    }
    if (cap) { const tip = this.vert(v3.add(pts[n - 1], v3.mul(t, rad[n - 1] * 0.8)), t, cellUV(cell, 0.5, dist / period)); for (let s = 0; s < sides; s++) this.tri(prevRing[s], prevRing[s + 1], tip); }
    if (startCap) { const t0 = v3.norm(v3.sub(pts[0], pts[1])); const c = this.vert(pts[0], t0, cellUV(cell, 0.5, 0)); const r0 = rings[0]; for (let s = 0; s < sides; s++) this.tri(r0[s + 1], r0[s], c); }
    return dist;
  }

  /** Surface of revolution around Y: profile [[r, y], ...] bottom to top, placed at `at`. */
  lathe(profile, sides, cell, at = [0, 0, 0], { flip = false } = {}) {
    const rings = [];
    for (let i = 0; i < profile.length; i++) {
      const [r, y] = profile[i];
      const prev = profile[Math.max(0, i - 1)], next = profile[Math.min(profile.length - 1, i + 1)];
      const dr = next[0] - prev[0], dy = next[1] - prev[1];
      let nr = dy, ny = -dr; const l = Math.hypot(nr, ny) || 1; nr /= l; ny /= l; if (flip) { nr = -nr; ny = -ny; }
      const ring = [];
      for (let s = 0; s <= sides; s++) {
        const a = (s / sides) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
        ring.push(this.vert([at[0] + r * c, at[1] + y, at[2] + r * sn], [nr * c, ny, nr * sn], cellUV(cell, s / sides, i / (profile.length - 1))));
      }
      if (i > 0) { const p = rings[i - 1]; for (let s = 0; s < sides; s++) flip ? this.quad(p[s], p[s + 1], ring[s + 1], ring[s]) : this.quad(p[s], ring[s], ring[s + 1], p[s + 1]); }
      rings.push(ring);
    }
  }

  /** Axis-aligned box (min, max) with flat normals. */
  box(mn, mx, cell) {
    const F = [
      [[1, 0, 0], [[mx[0], mn[1], mx[2]], [mx[0], mn[1], mn[2]], [mx[0], mx[1], mn[2]], [mx[0], mx[1], mx[2]]]],
      [[-1, 0, 0], [[mn[0], mn[1], mn[2]], [mn[0], mn[1], mx[2]], [mn[0], mx[1], mx[2]], [mn[0], mx[1], mn[2]]]],
      [[0, 1, 0], [[mn[0], mx[1], mx[2]], [mx[0], mx[1], mx[2]], [mx[0], mx[1], mn[2]], [mn[0], mx[1], mn[2]]]],
      [[0, -1, 0], [[mn[0], mn[1], mn[2]], [mx[0], mn[1], mn[2]], [mx[0], mn[1], mx[2]], [mn[0], mn[1], mx[2]]]],
      [[0, 0, 1], [[mn[0], mn[1], mx[2]], [mx[0], mn[1], mx[2]], [mx[0], mx[1], mx[2]], [mn[0], mx[1], mx[2]]]],
      [[0, 0, -1], [[mx[0], mn[1], mn[2]], [mn[0], mn[1], mn[2]], [mn[0], mx[1], mn[2]], [mx[0], mx[1], mn[2]]]],
    ];
    for (const [n, q] of F) { const i = q.map((p, k) => this.vert(p, n, cellUV(cell, k === 1 || k === 2 ? 1 : 0, k >= 2 ? 1 : 0))); this.quad(i[0], i[1], i[2], i[3]); }
  }

  /** One quad card centred at c, spanned by unit vectors ax, ay with half sizes, normals given per card (or face normal). */
  card(c, ax, ay, hw, hh, cell, normal, facing) {
    const n = normal ?? v3.norm(v3.cross(ax, ay));
    const p = (sx, sy) => v3.add(c, v3.add(v3.mul(ax, sx * hw), v3.mul(ay, sy * hh)));
    const a = this.vert(p(-1, -1), n, cellUV(cell, 0, 0)), b = this.vert(p(1, -1), n, cellUV(cell, 1, 0));
    const d = this.vert(p(1, 1), n, cellUV(cell, 1, 1)), e = this.vert(p(-1, 1), n, cellUV(cell, 0, 1));
    if (facing) this.quadFacing(a, b, d, e, facing); else this.quad(a, b, d, e);
  }

  append(m) { const o = this.vcount; this.pos.push(...m.pos); this.nrm.push(...m.nrm); this.uv.push(...m.uv); for (const i of m.idx) this.idx.push(i + o); }

  bbox() { const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (let i = 0; i < this.pos.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], this.pos[i + k]); mx[k] = Math.max(mx[k], this.pos[i + k]); } return { mn, mx }; }
}

/** Atlas cell {u0, v0, u1, v1} (glTF UV: v down from the top of the image). The tube v wraps with fract (clamped, so
 *  long tubes repeat their cell by restarting; callers split tubes at the period). */
export function cellUV(cell, u, v) {
  if (!cell) return [u, v];
  const f = v - Math.floor(v); const vv = v > 0 && f === 0 ? 1 : f;
  return [cell.u0 + (cell.u1 - cell.u0) * Math.min(1, Math.max(0, u)), cell.v0 + (cell.v1 - cell.v0) * vv];
}
