// Cuadros del plano 3D del residencial (Disponibilidad) mientras entra en pantalla y las casas
// suben: para revisar parpadeos o franjas en los techos (z-fighting / acné de sombra). WebGL por
// software (SwiftShader) como aproximación de una GPU móvil de poca precisión.
// Uso: node scripts/qa/siteplan-rise.mjs <carpeta> [url]   (VIEWPORT=360x780@3)
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const [out = 'siteplan-rise', url = 'http://localhost:3000/es'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const [wh, dpr = '3'] = (process.env.VIEWPORT ?? '360x780@3').split('@');
const [w, h] = wh.split('x').map(Number);
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: Number(dpr), isMobile: w < 900, hasTouch: w < 900 });
const p = await ctx.newPage();
await p.goto(url);
await p.waitForFunction(() => !!window.__exp, null, { timeout: 120000 });
await p.addStyleTag({ content: 'nextjs-portal { display: none !important; }' });
await p.waitForFunction(() => window.__exp.getState().heroIntro === 'done', null, { timeout: 25000 }).catch(() => {});
const top = await p.evaluate(() => document.querySelector('#disponibilidad').getBoundingClientRect().top + window.scrollY);
// Del borde inferior hasta que las casas terminan de subir (la subida va de ~4 % a ~60 % del recorrido).
const steps = [-0.6, -0.3, 0, 0.1, 0.2, 0.3, 0.45, 0.6];
for (const [i, f] of steps.entries()) {
  await p.evaluate((y) => window.scrollTo(0, y), top + f * h);
  await p.waitForTimeout(i < 2 ? 900 : 450);
  await p.screenshot({ path: path.join(out, `rise-${w}x${h}-${String(i).padStart(2, '0')}.png`) });
}
// Dos cuadros seguidos con las casas planas: si difieren mucho en los techos, hay parpadeo.
await p.evaluate((y) => window.scrollTo(0, y), top);
await p.waitForTimeout(800);
await p.screenshot({ path: path.join(out, `flat-${w}x${h}-a.png`) });
await p.evaluate(() => window.scrollBy(0, 1));
await p.waitForTimeout(120);
await p.screenshot({ path: path.join(out, `flat-${w}x${h}-b.png`) });
console.log('listo:', out);
await browser.close();
