// Detecta los niveles (losas) de un GLB agrupando las alturas de sus vértices.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(process.argv[2]);
const ys = new Map();
for (const node of doc.getRoot().listNodes()) {
  const mesh = node.getMesh(); if (!mesh) continue;
  const m = node.getWorldMatrix();
  for (const prim of mesh.listPrimitives()) {
    const pos = prim.getAttribute('POSITION'); const v = [];
    for (let i = 0; i < pos.getCount(); i++) {
      pos.getElement(i, v);
      const y = m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13];
      const k = Math.round(y * 10) / 10; ys.set(k, (ys.get(k) ?? 0) + 1);
    }
  }
}
const sorted = [...ys.entries()].sort((a, b) => a[0] - b[0]);
console.log('distinct', sorted.length, 'range', sorted[0][0], sorted.at(-1)[0]);
const lo = Number(process.argv[3] ?? 0), hi = Number(process.argv[4] ?? 1e9);
console.log(sorted.filter((e) => e[0] >= lo && e[0] <= hi && e[1] >= 8).map((e) => `${e[0]}:${e[1]}`).join("  "));
