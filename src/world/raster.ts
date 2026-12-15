// Plain-JS rasteriser for per-tile masks at 1 m (fast in a worker, no canvas antialiasing to blur class ids).
// Row j covers y0 + j .. y0 + j + 1 (south first), column i covers x0 + i.
import type { XY } from './types.ts';

export class Raster {
  readonly data: Uint8Array;
  readonly x0: number; readonly y0: number; readonly size: number;
  constructor(x0: number, y0: number, size = 256) { this.x0 = x0; this.y0 = y0; this.size = size; this.data = new Uint8Array(size * size); }

  /** Even-odd scanline fill of rings (outline plus holes) with value v. */
  fill(rings: XY[][], v: number) {
    const S = this.size, { x0, y0 } = this;
    let minY = Infinity, maxY = -Infinity;
    for (const r of rings) for (const p of r) { minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); }
    const j0 = Math.max(0, Math.floor(minY - y0)), j1 = Math.min(S - 1, Math.ceil(maxY - y0));
    const xs: number[] = [];
    for (let j = j0; j <= j1; j++) {
      const y = y0 + j + 0.5; xs.length = 0;
      for (const r of rings) for (let i = 0, k = r.length - 1; i < r.length; k = i++) {
        const a = r[k], b = r[i];
        if ((a[1] > y) !== (b[1] > y)) xs.push(a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
      }
      xs.sort((p, q) => p - q);
      for (let m = 0; m + 1 < xs.length; m += 2) {
        const i0 = Math.max(0, Math.ceil(xs[m] - x0 - 0.5)), i1 = Math.min(S - 1, Math.floor(xs[m + 1] - x0 - 0.5));
        for (let i = i0; i <= i1; i++) this.data[j * S + i] = v;
      }
    }
  }

  /** Thick polyline (half width hw) set to v. */
  stroke(pts: XY[], hw: number, v: number) {
    const S = this.size, { x0, y0 } = this;
    for (let n = 0; n < pts.length - 1; n++) {
      const a = pts[n], b = pts[n + 1], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1;
      const i0 = Math.max(0, Math.floor(Math.min(a[0], b[0]) - hw - x0)), i1 = Math.min(S - 1, Math.ceil(Math.max(a[0], b[0]) + hw - x0));
      const j0 = Math.max(0, Math.floor(Math.min(a[1], b[1]) - hw - y0)), j1 = Math.min(S - 1, Math.ceil(Math.max(a[1], b[1]) + hw - y0));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const px = x0 + i + 0.5, py = y0 + j + 0.5, u = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / l2));
        const ex = px - a[0] - u * dx, ey = py - a[1] - u * dy;
        if (ex * ex + ey * ey <= hw * hw) this.data[j * S + i] = v;
      }
    }
  }
}
