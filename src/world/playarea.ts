// Play area (owner's drawing, data/chunks/index.json `playarea`): inside tests, the soft edge on foot and the
// distance field behind the edge fog. Pure math, no colliders. Data frame: x east, y north, meters.
import { closestOnSegment, pointInRing } from './geom.ts';
import type { XY } from './types.ts';

/** How far past the edge the player can push before a firm stop (owner decision B, 2026-12-14). */
export const GIVE = 15;

export class PlayArea {
  readonly poly: XY[];
  constructor(poly: XY[]) { this.poly = poly; }

  contains(x: number, y: number) { return pointInRing(x, y, this.poly); }

  /** Nearest point on the outline. 54 segments: well under a microsecond. */
  nearest(x: number, y: number) {
    let best = { d2: Infinity, x, y };
    for (let i = 0, j = this.poly.length - 1; i < this.poly.length; j = i++) {
      const c = closestOnSegment(x, y, this.poly[j], this.poly[i]);
      if (c.d2 < best.d2) best = c;
    }
    return best;
  }

  /** Distance to the outline, negative inside; plus the unit normal pointing out of the play area. */
  signed(x: number, y: number) {
    const n = this.nearest(x, y), d = Math.sqrt(n.d2), inside = this.contains(x, y);
    let nx = (x - n.x) / (d || 1), ny = (y - n.y) / (d || 1);
    if (inside) { nx = -nx; ny = -ny; }
    if (!d) { // exactly on the outline: use the segment's outward normal
      const p = this.nearestSegment(x, y), s = this.clockwise ? -1 : 1;
      nx = s * p[1]; ny = -s * p[0];
    }
    return { d: inside ? -d : d, nx, ny, x: n.x, y: n.y };
  }

  /** A point inside the play area, at least `margin` meters from the edge when it had to move. */
  snapInside(x: number, y: number, margin = 6): XY {
    if (this.contains(x, y)) return [x, y];
    for (let m = margin; m < 200; m += 4) {
      const s = this.signed(x, y), px = s.x - s.nx * m, py = s.y - s.ny * m;
      if (this.contains(px, py)) return [px, py];
    }
    return this.centroidInside();
  }

  /** Adjust one frame of ground movement (dx, dy in meters) for the soft edge: past the edge, the outward part
   * slows to zero at GIVE, letting go eases back in, and the firm stop at GIVE slides along the outline. */
  soft(x: number, y: number, dx: number, dy: number, dt: number): [number, number] {
    const s = this.signed(x, y);
    if (s.d > 0) {
      const out = dx * s.nx + dy * s.ny;
      if (out > 0) { const cut = out * Math.min(1, s.d / GIVE); dx -= cut * s.nx; dy -= cut * s.ny; }
      else { const back = (1.5 + s.d * 0.25) * dt; dx -= s.nx * back; dy -= s.ny * back; }
    }
    const q = this.signed(x + dx, y + dy);
    if (q.d > GIVE) return [q.x + q.nx * GIVE - x, q.y + q.ny * GIVE - y];
    return [dx, dy];
  }

  /** Signed-distance grid (meters outside the edge, 0 inside, capped at 255) for the edge fog. */
  distanceField(mpp: number, margin: number) {
    const xs = this.poly.map((p) => p[0]), ys = this.poly.map((p) => p[1]);
    const x0 = Math.min(...xs) - margin, y0 = Math.min(...ys) - margin;
    const w = Math.ceil((Math.max(...xs) + margin - x0) / mpp), h = Math.ceil((Math.max(...ys) + margin - y0) / mpp);
    const data = new Uint8Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const x = x0 + (i + 0.5) * mpp, y = y0 + (j + 0.5) * mpp;
      if (!this.contains(x, y)) data[j * w + i] = Math.min(255, Math.round(Math.sqrt(this.nearest(x, y).d2)));
    }
    return { data, w, h, x0, y0, mpp };
  }

  private get clockwise() {
    let a = 0;
    for (let i = 0, j = this.poly.length - 1; i < this.poly.length; j = i++) a += this.poly[j][0] * this.poly[i][1] - this.poly[i][0] * this.poly[j][1];
    return a < 0;
  }

  private nearestSegment(x: number, y: number): XY {
    let best = Infinity, dir: XY = [1, 0];
    for (let i = 0, j = this.poly.length - 1; i < this.poly.length; j = i++) {
      const a = this.poly[j], b = this.poly[i], c = closestOnSegment(x, y, a, b);
      if (c.d2 < best) { best = c.d2; const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; dir = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; }
    }
    return dir;
  }

  private centroidInside(): XY {
    const n = this.poly.length, cx = this.poly.reduce((s, p) => s + p[0], 0) / n, cy = this.poly.reduce((s, p) => s + p[1], 0) / n;
    return this.contains(cx, cy) ? [cx, cy] : this.poly[0];
  }
}
