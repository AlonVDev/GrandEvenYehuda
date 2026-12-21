// Write a Mesh (lib/mesh.mjs) as a single-primitive GLB with one material and an embedded WebP atlas.
// Plain float attributes (the game clones and transforms geometry, so no quantization), uint16/32 indices.
import { Document, NodeIO } from '@gltf-transform/core';
import { EXTTextureWebP, KHRMaterialsSpecular } from '@gltf-transform/extensions';
import { writeFileSync } from 'node:fs';

/** opts: { name, texture: Buffer (webp), alpha: 'OPAQUE'|'MASK', cutoff, doubleSided, roughness, metalness, extras } */
export async function writeGLB(file, mesh, opts) {
  const doc = new Document();
  doc.createExtension(EXTTextureWebP).setRequired(true);
  const buf = doc.createBuffer();
  const acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buf);
  const big = mesh.vcount > 65535;
  const prim = doc.createPrimitive()
    .setAttribute('POSITION', acc('VEC3', new Float32Array(mesh.pos)))
    .setAttribute('NORMAL', acc('VEC3', new Float32Array(mesh.nrm.map((x) => x))))
    .setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(mesh.uv)))
    .setIndices(acc('SCALAR', big ? new Uint32Array(mesh.idx) : new Uint16Array(mesh.idx)));
  const tex = doc.createTexture(opts.name + '_atlas').setImage(opts.texture).setMimeType('image/webp');
  const mat = doc.createMaterial(opts.name)
    .setBaseColorTexture(tex)
    .setRoughnessFactor(opts.roughness ?? 0.8).setMetallicFactor(opts.metalness ?? 0)
    .setDoubleSided(!!opts.doubleSided)
    .setAlphaMode(opts.alpha ?? 'OPAQUE');
  if (opts.alpha === 'MASK') mat.setAlphaCutoff(opts.cutoff ?? 0.4);
  // foliage: no specular, else leaf cards seen at a grazing angle against the sun turn pale
  if (opts.matte) mat.setExtension('KHR_materials_specular', doc.createExtension(KHRMaterialsSpecular).createSpecular().setSpecularFactor(0));
  prim.setMaterial(mat);
  const m = doc.createMesh(opts.name).addPrimitive(prim);
  const node = doc.createNode(opts.name).setMesh(m);
  if (opts.extras) node.setExtras(opts.extras);
  doc.createScene().addChild(node);
  doc.getRoot().getAsset().generator = 'Grand Even Yehuda tools/modeler';
  const io = new NodeIO().registerExtensions([EXTTextureWebP, KHRMaterialsSpecular]);
  const glb = await io.writeBinary(doc);
  writeFileSync(file, glb);
  return { file, tris: mesh.tris, verts: mesh.vcount, kb: Math.round(glb.byteLength / 102.4) / 10 };
}
