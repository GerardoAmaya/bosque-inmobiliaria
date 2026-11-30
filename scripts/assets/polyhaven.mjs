// Descarga recursos CC0 de Poly Haven (modelos glTF, texturas PBR y cielos HDRI).
// Uso: node scripts/assets/polyhaven.mjs
// Modelos  → assets/polyhaven/models/<id>/ (glTF + includes) para optimizar luego a GLB.
// Texturas → public/textures/<id>/{diff,nor,rough}.jpg
// HDRI     → public/env/<nombre>.hdr
import { mkdir, writeFile, stat } from 'node:fs/promises';
import path from 'node:path';

const API = 'https://api.polyhaven.com';

const MODELS = ['jacaranda_tree', 'island_tree_01', 'island_tree_02', 'tree_small_02', 'shrub_01', 'shrub_02', 'shrub_04', 'potted_plant_02'];
const TEXTURES = {
  white_plaster_02: '1k',
  brown_planks_05: '1k',
  concrete_floor_02: '1k',
  large_floor_tiles_02: '1k',
  asphalt_02: '1k',
  leafy_grass: '1k',
};
const HDRIS = {
  'sky-day': ['kloofendal_48d_partly_cloudy_puresky', '2k'],
  'sky-sunset': ['belfast_sunset_puresky', '2k'],
  'sky-night': ['kloppenheim_02_puresky', '2k'],
};

const exists = (p) => stat(p).then(() => true, () => false);

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  return res.json();
}

async function download(url, dest) {
  if (await exists(dest)) return;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  await mkdir(path.dirname(dest), { recursive: true });
  await writeFile(dest, Buffer.from(await res.arrayBuffer()));
}

for (const id of MODELS) {
  const files = await fetchJson(`${API}/files/${id}`);
  const entry = files.gltf?.['1k']?.gltf;
  if (!entry) {
    console.warn('sin glTF 1k:', id);
    continue;
  }
  const dir = path.resolve('assets/polyhaven/models', id);
  await download(entry.url, path.join(dir, `${id}.gltf`));
  for (const [rel, inc] of Object.entries(entry.include ?? {})) await download(inc.url, path.join(dir, rel));
  console.log('modelo', id);
}

const MAPS = { diff: ['Diffuse', 'diff'], nor: ['nor_gl'], rough: ['Rough', 'rough'] };
for (const [id, res] of Object.entries(TEXTURES)) {
  const files = await fetchJson(`${API}/files/${id}`);
  for (const [out, keys] of Object.entries(MAPS)) {
    const key = keys.find((k) => files[k]);
    const jpg = key && (files[key][res]?.jpg ?? files[key][res]?.png);
    if (!jpg) {
      console.warn('sin mapa', out, id);
      continue;
    }
    await download(jpg.url, path.resolve('public/textures', id, `${out}.jpg`));
  }
  console.log('textura', id);
}

for (const [name, [id, res]] of Object.entries(HDRIS)) {
  const files = await fetchJson(`${API}/files/${id}`);
  const hdr = files.hdri?.[res]?.hdr;
  if (!hdr) {
    console.warn('sin HDR', id);
    continue;
  }
  await download(hdr.url, path.resolve('public/env', `${name}.hdr`));
  console.log('hdri', name, id);
}
