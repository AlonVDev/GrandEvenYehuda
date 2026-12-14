// Car graph from chunks/roads_graph.json (data/README.md, "Road graph"), for M3 traffic and M4 police.
// Only drivable edges inside the play area: `ring` edges (decor outside the edge, and the ones crossing it) are dropped.
import type { XY } from './types.ts';

export interface GraphEdge {
  id: string; a: number; b: number; len: number; kind: string; w: number; drive: boolean; pts: XY[];
  oneway?: number; name?: string; ring?: boolean; crosses_edge?: boolean;
}
export interface RoadGraph { v: number; nodes: [number, number, number, string?][]; ring_nodes: number[]; edges: GraphEdge[] }

export interface DriveGraph {
  nodes: Map<number, XY>;
  edges: GraphEdge[];
  /** Outgoing moves per node: edge index and whether it is driven b -> a. */
  out: Map<number, { edge: number; reverse: boolean }[]>;
}

export function driveGraph(g: RoadGraph): DriveGraph {
  const ringNodes = new Set(g.ring_nodes);
  const edges = g.edges.filter((e) => e.drive && !e.ring && !ringNodes.has(e.a) && !ringNodes.has(e.b));
  const all = new Map(g.nodes.map(([id, x, y]) => [id, [x, y] as XY]));
  const nodes = new Map<number, XY>(), out = new Map<number, { edge: number; reverse: boolean }[]>();
  const link = (from: number, edge: number, reverse: boolean) => {
    if (!out.has(from)) out.set(from, []);
    out.get(from)!.push({ edge, reverse });
  };
  edges.forEach((e, i) => {
    for (const n of [e.a, e.b]) if (all.has(n)) nodes.set(n, all.get(n)!);
    link(e.a, i, false);
    if (!e.oneway) link(e.b, i, true);
  });
  return { nodes, edges, out };
}
