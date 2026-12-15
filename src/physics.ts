// Rapier world. Static colliders exist only for the tiles right around the player.
import type { Collider } from '@dimforge/rapier3d';
import type { TileMesh } from './world/types.ts';

export type Physics = Awaited<ReturnType<typeof createPhysics>>;

export async function createPhysics() {
  // Dynamic import: the .wasm downloads and compiles in parallel with index.json (main.ts awaits both).
  const RAPIER = (await import('@dimforge/rapier3d')).default;
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  return {
    RAPIER, world,
    /** One fixed trimesh per tile: terrain grid plus every building triangle. */
    addTile(m: TileMesh) {
      // Ground grid, building massing and the raised surfaces (sidewalks, kerbs, pitches) as one trimesh.
      const g = m.ground.pos, b = m.buildings.pos, s = m.surfaces?.surf.pos ?? new Float32Array(0);
      const verts = new Float32Array(g.length + b.length + s.length);
      verts.set(g); verts.set(b, g.length); verts.set(s, g.length + b.length);
      const idx = new Uint32Array(m.ground.index.length + (b.length + s.length) / 3);
      idx.set(m.ground.index);
      for (let i = 0, base = g.length / 3; i < (b.length + s.length) / 3; i++) idx[m.ground.index.length + i] = base + i;
      return world.createCollider(RAPIER.ColliderDesc.trimesh(verts, idx));
    },
    /** Extra static triangles (near-player building details: garden walls, balconies). */
    addTris(pos: Float32Array) {
      const idx = new Uint32Array(pos.length / 3).map((_, i) => i);
      return world.createCollider(RAPIER.ColliderDesc.trimesh(pos, idx));
    },
    remove(c: Collider) { world.removeCollider(c, false); },
  };
}
