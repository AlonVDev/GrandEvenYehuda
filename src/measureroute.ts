// The fixed measuring route and the arithmetic of the result (measure.ts); pure, tested in node.

/** HaMeyasdim street from the start point westwards, about 270 m (data frame, metres). */
export const ROUTE: [number, number][] = [[850, 195], [830, 196], [806, 196], [792, 194], [780, 188], [768, 177], [722, 183], [658, 186], [645, 185], [618, 174], [597, 171], [584, 172]];

export interface FrameSample { ms: number; calls: number; tris: number }
export interface Result { fps: number; low: number; worst: number; over: number; calls: number; maxCalls: number; tris: number; maxTris: number; frames: number }

/** Average fps, the frame rate of the slowest 1% of frames, the worst frame, and how many frames took over 50 ms. */
export function summarise(f: FrameSample[]): Result {
  const n = Math.max(1, f.length), sum = (k: keyof FrameSample) => f.reduce((s, x) => s + x[k], 0), max = (k: keyof FrameSample) => f.reduce((m, x) => Math.max(m, x[k]), 0);
  const slow = f.map((x) => x.ms).sort((a, b) => b - a).slice(0, Math.max(1, Math.ceil(f.length / 100)));
  const avg = (a: number[]) => a.reduce((s, x) => s + x, 0) / Math.max(1, a.length);
  return { fps: (1000 * f.length) / Math.max(1, sum('ms')), low: 1000 / Math.max(1, avg(slow)), worst: max('ms'), over: f.filter((x) => x.ms > 50).length,
    calls: sum('calls') / n, maxCalls: max('calls'), tris: sum('tris') / n, maxTris: max('tris'), frames: f.length };
}

/** Steering along the route: which way to go (unit vector, data frame) and the next point's number. */
export function steer(x: number, y: number, next: number): { dir: [number, number]; next: number } {
  while (next < ROUTE.length - 1 && Math.hypot(ROUTE[next][0] - x, ROUTE[next][1] - y) < 3) next++;
  const dx = ROUTE[next][0] - x, dy = ROUTE[next][1] - y, l = Math.hypot(dx, dy);
  return { dir: l < 1 ? [0, 0] : [dx / l, dy / l], next };
}
