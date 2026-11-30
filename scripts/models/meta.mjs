// Resumen de un GLB optimizado: bounds, animaciones y nodos con malla.
import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
for (const file of process.argv.slice(2)) {
  const doc = await io.read(file); const root = doc.getRoot();
  const b = getBounds(root.getDefaultScene() ?? root.listScenes()[0]);
  const f = (a) => a.map((v) => v.toFixed(2)).join(', ');
  console.log(`\n# ${file.split('/').pop()}  min[${f(b.min)}] max[${f(b.max)}]`);
  const anims = root.listAnimations().map((a) => a.getName());
  if (anims.length) console.log('  anims:', anims.join(' | '));
  if (process.env.NODES) {
    for (const n of root.listNodes()) if (n.getMesh()) {
      const nb = getBounds(n); console.log(`  node "${n.getName()}" y[${nb.min[1].toFixed(2)}..${nb.max[1].toFixed(2)}] x[${nb.min[0].toFixed(1)}..${nb.max[0].toFixed(1)}] z[${nb.min[2].toFixed(1)}..${nb.max[2].toFixed(1)}]`);
    }
  }
}
