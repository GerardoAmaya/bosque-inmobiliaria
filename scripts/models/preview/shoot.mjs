// Captura vistas previas de los GLB crudos con el Chromium de Playwright.
// Uso: node scripts/models/preview/shoot.mjs <carpeta-salida> archivo.glb:iso archivo.glb:eye ...
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';

const root = process.cwd();
const types = { '.html': 'text/html', '.js': 'text/javascript', '.glb': 'model/gltf-binary' };
const server = createServer(async (req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  if (p === '/') p = '/scripts/models/preview/index.html';
  const file = path.join(root, path.normalize(p));
  if (!file.startsWith(root)) { res.writeHead(403); res.end(); return; }
  let body;
  try { body = await readFile(file); } catch { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': types[path.extname(p)] ?? 'application/octet-stream' });
  res.end(body);
}).listen(4789, '127.0.0.1');

const [out, ...jobs] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const page = await browser.newPage({ viewport: { width: 800, height: 560 } });
for (const job of jobs) {
  const [f, v] = job.split(':');
  await page.goto(`http://127.0.0.1:4789/?f=${encodeURIComponent(f)}&v=${v}`);
  await page.waitForFunction(() => window.done, null, { timeout: 120000 });
  await page.screenshot({ path: path.join(out, `${path.basename(f).replace(/\.(glb|gltf)$/, '')}-${v}.png`) });
  console.log('shot', f, v, await page.title());
}
await browser.close();
server.close();
