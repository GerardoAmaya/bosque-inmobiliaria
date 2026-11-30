// Bounds en X/Z de los vértices de un GLB dentro de una franja de altura.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const [file, ...bands] = process.argv.slice(2);
const doc = await io.read(file);
const pts = [];
for (const node of doc.getRoot().listNodes()) {
  const mesh = node.getMesh(); if (!mesh) continue;
  const m = node.getWorldMatrix();
  for (const prim of mesh.listPrimitives()) {
    const pos = prim.getAttribute('POSITION'); const v = [];
    for (let i = 0; i < pos.getCount(); i++) {
      pos.getElement(i, v);
      pts.push([m[0]*v[0]+m[4]*v[1]+m[8]*v[2]+m[12], m[1]*v[0]+m[5]*v[1]+m[9]*v[2]+m[13], m[2]*v[0]+m[6]*v[1]+m[10]*v[2]+m[14]]);
    }
  }
}
for (const band of bands) {
  const [lo, hi] = band.split(':').map(Number);
  const sel = pts.filter((p) => p[1] >= lo && p[1] <= hi);
  const r = (i, f) => f(...sel.map((p) => p[i])).toFixed(1);
  console.log(`${band}: n=${sel.length} x[${r(0, Math.min)}, ${r(0, Math.max)}] z[${r(2, Math.min)}, ${r(2, Math.max)}]`);
}
