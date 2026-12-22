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
    /** The tile's terrain grid. Everything on it comes in small cells (addTris) as the player gets near. */
    addTile(m: TileMesh) { return world.createCollider(RAPIER.ColliderDesc.trimesh(m.ground.pos, m.ground.index)); },
    /** Static triangles: a range of an index into `pos` (building massing, sidewalks and kerbs, garden walls). */
    addTris(pos: Float32Array, index: Uint32Array, start: number, count: number) {
      const p = new Float32Array(count * 3), idx = new Uint32Array(count);
      for (let i = 0; i < count; i++) { const v = index[start + i] * 3; p[i * 3] = pos[v]; p[i * 3 + 1] = pos[v + 1]; p[i * 3 + 2] = pos[v + 2]; idx[i] = i; }
      return world.createCollider(RAPIER.ColliderDesc.trimesh(p, idx));
    },
    remove(c: Collider) { world.removeCollider(c, false); },
  };
}
