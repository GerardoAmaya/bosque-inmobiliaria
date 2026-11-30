import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { getBounds } from '@gltf-transform/core';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
for (const file of process.argv.slice(2)) {
  const doc = await io.read(file);
  const root = doc.getRoot();
  const scene = root.getDefaultScene() ?? root.listScenes()[0];
  const b = getBounds(scene);
  const size = b.max.map((v, i) => (v - b.min[i]).toFixed(2));
  const tex = root.listTextures();
  const texPx = tex.map((t) => t.getSize()?.join('x')).filter(Boolean);
  const names = root.listNodes().map((n) => n.getName()).filter(Boolean);
  console.log(`\n${file.split('/').pop()}: size ${size.join(' × ')} | meshes ${root.listMeshes().length} | mats ${root.listMaterials().length} | tex ${tex.length} [${[...new Set(texPx)].slice(0,6).join(', ')}]`);
  console.log('  min', b.min.map((v) => v.toFixed(2)).join(','), '| nodes:', names.slice(0, 25).join(', '));
}
