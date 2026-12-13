// Rapier world. Static colliders exist only for the tiles right around the player.
import RAPIER from '@dimforge/rapier3d-compat';
import type { TileMesh } from './world/types.ts';

export type Physics = Awaited<ReturnType<typeof createPhysics>>;

export async function createPhysics() {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  return {
    RAPIER, world,
    /** One fixed trimesh per tile: terrain grid plus every building triangle. */
    addTile(m: TileMesh) {
      const g = m.ground.pos, b = m.buildings.pos;
      const verts = new Float32Array(g.length + b.length);
      verts.set(g); verts.set(b, g.length);
      const idx = new Uint32Array(m.ground.index.length + b.length / 3);
      idx.set(m.ground.index);
      for (let i = 0, base = g.length / 3; i < b.length / 3; i++) idx[m.ground.index.length + i] = base + i;
      return world.createCollider(RAPIER.ColliderDesc.trimesh(verts, idx));
    },
    remove(c: RAPIER.Collider) { world.removeCollider(c, false); },
  };
}
