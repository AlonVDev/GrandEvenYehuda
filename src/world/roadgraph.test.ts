import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { PlayArea } from './playarea.ts';
import { type RoadGraph, driveGraph } from './roadgraph.ts';
import type { TileIndex } from './types.ts';

const read = (f: string) => JSON.parse(readFileSync(new URL(`../../data/chunks/${f}`, import.meta.url), 'utf8'));
const index: TileIndex = read('index.json');
const graph: RoadGraph = read('roads_graph.json');
const area = new PlayArea(index.playarea.polygon);

test('drive graph: no ring edge, no ring node, nothing outside the play area', () => {
  const g = driveGraph(graph), ring = new Set(graph.ring_nodes);
  assert.ok(g.edges.length > 1000);
  for (const e of g.edges) {
    assert.ok(e.drive && !e.ring && !e.crosses_edge, e.id);
    for (const [x, y] of e.pts) assert.ok(area.signed(x, y).d < 1, `${e.id} leaves the play area at ${x},${y}`);
  }
  for (const id of g.nodes.keys()) assert.ok(!ring.has(id) && id >= 0, `ring node ${id}`);
  for (const [id, moves] of g.out) for (const m of moves) {
    const e = g.edges[m.edge];
    assert.equal(m.reverse ? e.b : e.a, id);
  }
});
