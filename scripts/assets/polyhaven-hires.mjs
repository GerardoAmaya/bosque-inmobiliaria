// Recursos en alta resolución solo para el render offline (Blender). No van a public/.
import { mkdir, writeFile, stat } from 'node:fs/promises';
import path from 'node:path';
const API = 'https://api.polyhaven.com';
const OUT = path.resolve('assets/polyhaven/hires');
const exists = (p) => stat(p).then(() => true, () => false);
const json = async (u) => (await fetch(u)).json();
async function dl(url, dest) {
  if (await exists(dest)) return;
  await mkdir(path.dirname(dest), { recursive: true });
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  await writeFile(dest, Buffer.from(await r.arrayBuffer()));
}
const HDRIS = ['kloofendal_48d_partly_cloudy_puresky', 'belfast_sunset_puresky', 'kloppenheim_02_puresky'];
for (const id of HDRIS) {
  const f = await json(`${API}/files/${id}`);
  await dl(f.hdri['4k'].hdr.url, path.join(OUT, 'hdri', `${id}_4k.hdr`));
  console.log('hdri', id);
}
const TEX = ['white_plaster_02', 'brown_planks_05', 'concrete_floor_02', 'large_floor_tiles_02', 'asphalt_02', 'leafy_grass'];
const MAPS = { diff: ['Diffuse', 'diff'], nor: ['nor_gl'], rough: ['Rough', 'rough'] };
for (const id of TEX) {
  const f = await json(`${API}/files/${id}`);
  for (const [o, keys] of Object.entries(MAPS)) {
    const k = keys.find((x) => f[x]);
    const jpg = k && f[k]['2k']?.jpg;
    if (jpg) await dl(jpg.url, path.join(OUT, 'textures', id, `${o}.jpg`));
  }
  console.log('tex', id);
}
for (const id of ['grass_medium_01', 'grass_bermuda_01']) {
  const f = await json(`${API}/files/${id}`);
  const e = f.gltf['1k'].gltf;
  const dir = path.join(OUT, 'models', id);
  await dl(e.url, path.join(dir, `${id}.gltf`));
  for (const [rel, inc] of Object.entries(e.include ?? {})) await dl(inc.url, path.join(dir, rel));
  console.log('model', id);
}
