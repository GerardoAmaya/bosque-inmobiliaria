// Genera src/lib/credits.json con autor y licencia de los modelos que usa el sitio.
// CC Attribution exige dar crédito: la página /creditos los publica.
import { readdir, readFile, writeFile } from 'node:fs/promises';

const ROLE = {
  'apt-open': 'Modelo Olivo (maqueta)',
  'dollhouse-a': 'Modelo Ceiba (maqueta)',
  'dollhouse-floor': 'Modelo Maquilishuat (maqueta)',
};

const manifest = JSON.parse(await readFile('assets/models/manifest.json', 'utf8'));
const published = new Set((await readdir('public/models')).filter((f) => f.endsWith('.glb')).map((f) => f.replace(/\.glb$/, '')));
const credits = Object.values(manifest.models)
  .filter((m) => published.has(m.slug))
  .map((m) => ({ slug: m.slug, use: ROLE[m.slug] ?? m.role, title: m.title, url: m.url, author: m.author, authorUrl: m.authorUrl, license: m.license }));
await writeFile('src/lib/credits.json', `${JSON.stringify(credits, null, 2)}\n`);
console.log(`${credits.length} créditos →`, credits.map((c) => `${c.slug} (${c.author}, ${c.license.name})`).join('; '));
