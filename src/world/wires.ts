// Overhead cables between electricity poles (tile field poles[], attachment points from the manifest's `wires`).
// Pure: used by propsys.ts on the main thread, because a line can run on into the next tile.

/** Tile field poles[]; yaw: degrees counter-clockwise from east that the model's front (+Z, the lamp side) faces. */
export interface PoleData { id: string; x: number; y: number; yaw: number; kind: 'plain' | 'mv'; line: string | number; seq: number }
/** A pole in the Three.js frame: foot position and rotation.y. */
export interface Pole { x: number; y: number; z: number; rot: number; kind: 'plain' | 'mv'; line: string | number; seq: number }
export interface WirePoint { p: number[]; kind: string }

/** Longer spans are taken as a gap in the data, not a cable. */
const MAX_SPAN = 120;

/** Neighbouring poles: consecutive seq on the same line. */
export function spans(poles: Iterable<Pole>): [Pole, Pole][] {
  const at = new Map<string, Pole>(), out: [Pole, Pole][] = [];
  for (const p of poles) at.set(`${p.line}/${p.seq}`, p);
  for (const p of at.values()) {
    const q = at.get(`${p.line}/${p.seq + 1}`);
    if (q && Math.hypot(q.x - p.x, q.z - p.z) <= MAX_SPAN) out.push([p, q]);
  }
  return out;
}

/** Which attachment points join: same index to same index; between the two pole types the bundle cable meets the
 * first low-voltage wire (never the high crossarm). */
function pairs(a: WirePoint[], b: WirePoint[], same: boolean): [WirePoint, WirePoint][] {
  if (same) return a.map((w, i) => [w, b[i]]);
  const low = (l: WirePoint[]) => l.find((w) => w.kind !== 'mv');
  const p = low(a), q = low(b);
  return p && q ? [[p, q]] : [];
}

/** Line-segment vertices (x, y, z pairs) of all cables of the spans, hanging in a shallow parabola (2% of the span). */
export function wireLines(list: [Pole, Pole][], points: Record<Pole['kind'], WirePoint[]>, steps = 8): Float32Array {
  const out: number[] = [];
  const world = (o: Pole, [x, y, z]: number[]) => { const c = Math.cos(o.rot), s = Math.sin(o.rot); return [o.x + x * c + z * s, o.y + y, o.z - x * s + z * c]; };
  for (const [a, b] of list) for (const [wa, wb] of pairs(points[a.kind], points[b.kind], a.kind === b.kind)) {
    const p = world(a, wa.p), q = world(b, wb.p), sag = 0.02 * Math.hypot(q[0] - p[0], q[2] - p[2]);
    const at = (t: number) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t - 4 * sag * t * (1 - t), p[2] + (q[2] - p[2]) * t];
    for (let i = 0; i < steps; i++) out.push(...at(i / steps), ...at((i + 1) / steps));
  }
  return new Float32Array(out);
}
