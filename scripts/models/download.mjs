// Descarga los modelos GLB desde la Download API de Sketchfab y escribe sus
// créditos (autor + licencia) en assets/models/manifest.json.
//
// Uso:
//   pnpm models:download                 todos
//   pnpm models:download --only tower    solo uno (repetible)
//   pnpm models:download --force         vuelve a descargar aunque exista
//
// El token se lee de SKETCHFAB_TOKEN en .env (node --env-file=.env).

import { createWriteStream } from 'node:fs';
import { mkdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { MODELS } from './config.mjs';

const API = 'https://api.sketchfab.com/v3';
const RAW_DIR = path.resolve('assets/models/raw');
const MANIFEST = path.resolve('assets/models/manifest.json');

const token = process.env.SKETCHFAB_TOKEN;
if (!token) {
  console.error('Falta SKETCHFAB_TOKEN. Copia .env.example como .env y agrega tu token de Sketchfab.');
  process.exit(1);
}

const args = process.argv.slice(2);
const force = args.includes('--force');
const only = args.flatMap((arg, i) => (arg === '--only' ? [args[i + 1]] : []));
const selected = MODELS.filter((m) => only.length === 0 || only.includes(m.slug));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchRetry(url, init = {}) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, init);
    if ((res.status !== 429 && res.status < 500) || attempt === 6) return res;
    const wait = Number(res.headers.get('retry-after')) * 1000 || 1500 * 2 ** attempt;
    console.warn(`  HTTP ${res.status}, reintento en ${Math.round(wait / 1000)} s`);
    await sleep(wait);
  }
}

async function json(url, auth = false) {
  const res = await fetchRetry(url, auth ? { headers: { Authorization: `Token ${token}` } } : {});
  if (res.status === 401 || res.status === 403) throw new Error(`Sketchfab rechazó el token (HTTP ${res.status}).`);
  if (!res.ok) throw new Error(`HTTP ${res.status} en ${new URL(url).pathname}`);
  return res.json();
}

async function download(url, dest, expected) {
  const tmp = `${dest}.part`;
  const res = await fetchRetry(url);
  if (!res.ok || !res.body) throw new Error(`HTTP ${res.status} al descargar`);
  try {
    await pipeline(Readable.fromWeb(res.body), createWriteStream(tmp));
    const { size } = await stat(tmp);
    if (expected && size !== expected) throw new Error(`Descarga incompleta: ${size}/${expected} bytes`);
    await rename(tmp, dest);
    return size;
  } catch (error) {
    await unlink(tmp).catch(() => {});
    throw error;
  }
}

const exists = (p) => stat(p).then((s) => s.size, () => null);
const mb = (b) => `${(b / 1024 / 1024).toFixed(1)} MB`;

await mkdir(RAW_DIR, { recursive: true });
const manifest = JSON.parse(await readFile(MANIFEST, 'utf8').catch(() => '{"models":{}}'));
let failures = 0;

for (const model of selected) {
  console.log(`\n${model.slug} — ${model.role}`);
  try {
    const info = await json(`${API}/models/${model.uid}`);
    if (!info.isDownloadable) throw new Error('El autor no permite descargarlo.');
    const dest = path.join(RAW_DIR, `${model.slug}.glb`);
    let bytes = await exists(dest);
    if (bytes && !force) {
      console.log(`  Ya existe (${mb(bytes)}).`);
    } else {
      await sleep(1500);
      const dl = await json(`${API}/models/${model.uid}/download`, true);
      if (!dl.glb?.url) throw new Error('Sin formato GLB.');
      console.log(`  Descargando GLB (${mb(dl.glb.size)})...`);
      bytes = await download(dl.glb.url, dest, dl.glb.size);
    }
    manifest.models[model.slug] = {
      slug: model.slug,
      role: model.role,
      title: info.name,
      url: info.viewerUrl,
      author: info.user?.displayName ?? info.user?.username,
      authorUrl: info.user?.profileUrl,
      license: { slug: info.license?.slug, name: info.license?.label, url: info.license?.url },
      faces: info.faceCount,
      rawBytes: bytes,
    };
    console.log(`  OK · ${info.license?.label} · ${info.user?.displayName}`);
  } catch (error) {
    failures++;
    console.error(`  ERROR: ${error.message}`);
  }
}

await writeFile(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
process.exit(failures ? 1 : 0);
