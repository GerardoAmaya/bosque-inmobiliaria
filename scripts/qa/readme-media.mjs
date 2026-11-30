// Genera las imágenes y GIFs del README en docs/media/ a partir del sitio corriendo.
//   pnpm build && pnpm start -p 3200   (producción: transiciones a velocidad real)
//   node scripts/qa/readme-media.mjs [http://localhost:3200]
// Requiere Google Chrome y ffmpeg.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';

const BASE = (process.argv[2] ?? 'http://localhost:3200').replace(/\/$/, '');
const OUT = path.resolve('docs/media');
const TMP = mkdtempSync(path.join(tmpdir(), 'readme-media-'));
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--autoplay-policy=no-user-gesture-required', '--ignore-gpu-blocklist', '--hide-scrollbars'],
});

const DESKTOP = { width: 1440, height: 900 };
const ffmpeg = (...args) => execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...args]);

/** Graba una escena; `mark()` devuelve el segundo actual del video para recortar después. */
async function record(name, viewport, fn) {
  const dir = path.join(TMP, name);
  const ctx = await browser.newContext({ viewport, recordVideo: { dir, size: viewport } });
  const page = await ctx.newPage();
  const t0 = Date.now();
  const mark = () => (Date.now() - t0) / 1000;
  const cut = await fn(page, mark);
  await ctx.close();
  const video = path.join(dir, readdirSync(dir).find((f) => f.endsWith('.webm')));
  return { video, ...cut };
}

/** Video → WebP animado (mucho más liviano y nítido que un GIF; GitHub lo muestra igual). */
function anim(video, from, seconds, out, width = 960, fps = 15) {
  const frames = mkdtempSync(path.join(TMP, 'frames-'));
  ffmpeg('-ss', String(from), '-t', String(seconds), '-i', video, '-vf', `fps=${fps},scale=${width}:-1:flags=lanczos`, path.join(frames, 'f%04d.png'));
  const files = readdirSync(frames).filter((f) => f.endsWith('.png')).sort().map((f) => path.join(frames, f));
  execFileSync('img2webp', ['-loop', '0', '-lossy', '-q', '72', '-m', '6', '-d', String(Math.round(1000 / fps)), ...files, '-o', path.join(OUT, out)]);
  console.log('✓', out);
}

const ready = (page) => page.waitForSelector('.street-spot[data-placed]', { timeout: 60000 });
const spot = (page, name) => page.locator('.street-spot', { hasText: name }).first();

// 1. Portada: intro aérea → calle en movimiento con los puntos de cada casa.
{
  const r = await record('hero', DESKTOP, async (page, mark) => {
    await page.goto(`${BASE}/es`);
    const from = mark();
    await page.waitForTimeout(7500);
    return { from, to: mark() };
  });
  anim(r.video, r.from + 0.3, Math.min(7, r.to - r.from), 'hero.webp');
}

// 2. Entrar a una casa: vuelo, techo que se levanta, maqueta 3D. 3. Cambio de piso.
{
  const r = await record('house', DESKTOP, async (page, mark) => {
    await page.goto(`${BASE}/es`);
    await ready(page);
    await page.waitForTimeout(6000); // maquetas ya preparadas
    await spot(page, 'Maquilishuat').hover({ force: true });
    await page.waitForTimeout(800);
    const enter = mark();
    await spot(page, 'Maquilishuat').click({ force: true });
    await page.waitForTimeout(4200);
    const floors = mark();
    await page.keyboard.press('PageDown');
    await page.waitForTimeout(1600);
    await page.keyboard.press('PageUp');
    await page.waitForTimeout(1600);
    const end = mark();
    await page.locator('.view-seg').getByRole('radio', { name: 'Plano', exact: true }).click();
    await page.waitForTimeout(1800);
    await page.screenshot({ path: path.join(OUT, 'plan.png') });
    console.log('✓ plan.png');
    await page.locator('.view-seg').getByRole('radio', { name: 'Maqueta', exact: true }).click();
    await page.waitForTimeout(1200);
    for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Espacio siguiente' }).click();
    await page.waitForTimeout(1600);
    await page.screenshot({ path: path.join(OUT, 'room-tour.png') });
    console.log('✓ room-tour.png');
    return { enter, floors, end };
  });
  anim(r.video, r.enter - 0.2, r.floors - r.enter + 0.2, 'enter-house.webp');
  anim(r.video, r.floors, r.end - r.floors, 'floors.webp');
}

// 4. Landing en 3D: maqueta que gira y cambio de modelo; plano del residencial con las 48 casas.
{
  const r = await record('landing', DESKTOP, async (page, mark) => {
    await page.goto(`${BASE}/es`);
    await ready(page);
    await page.waitForTimeout(2500);
    await page.evaluate(() => document.getElementById('modelos')?.scrollIntoView());
    await page.waitForTimeout(2500);
    const models = mark();
    await page.waitForTimeout(1500);
    await page.getByRole('tab', { name: /Maquilishuat/ }).click();
    await page.waitForTimeout(3000);
    const modelsEnd = mark();
    await page.evaluate(() => document.getElementById('disponibilidad')?.scrollIntoView());
    await page.waitForTimeout(800);
    const plan = mark();
    for (let i = 0; i < 15; i++) {
      await page.mouse.wheel(0, 70);
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(800);
    return { models, modelsEnd, plan, planEnd: mark() };
  });
  anim(r.video, r.models, r.modelsEnd - r.models, 'landing-models.webp');
  anim(r.video, r.plan, r.planEnd - r.plan, 'site-plan.webp');
}

// 5. Celular: portada, maqueta y modelos, lado a lado.
{
  const phone = { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
  const shots = [];
  for (const [i, step] of [
    async (page) => page.waitForTimeout(6500),
    async (page) => {
      await page.waitForTimeout(6000);
      await spot(page, 'Ceiba').tap({ force: true });
      await page.waitForTimeout(800);
      if (await page.locator('.space-panel').count() === 0) await spot(page, 'Ceiba').tap({ force: true });
      await page.waitForSelector('.space-panel', { timeout: 20000 });
      await page.waitForTimeout(4000);
    },
    async (page) => {
      await page.waitForTimeout(3000);
      await page.evaluate(() => document.getElementById('modelos')?.scrollIntoView());
      await page.waitForTimeout(3500);
    },
  ].entries()) {
    const ctx = await browser.newContext(phone);
    const page = await ctx.newPage();
    await page.goto(`${BASE}/es`);
    await ready(page);
    await step(page);
    const file = path.join(TMP, `phone-${i}.png`);
    await page.screenshot({ path: file });
    shots.push(file);
    await ctx.close();
  }
  // Tres pantallas con marco redondeado sobre el fondo de la marca.
  const inputs = shots.flatMap((f) => ['-i', f]);
  const pads = shots.map((_, i) => `[${i}]scale=393:-1,pad=iw+40:ih+40:20:20:color=0x0e1a14[p${i}]`).join(';');
  ffmpeg(...inputs, '-filter_complex', `${pads};${shots.map((_, i) => `[p${i}]`).join('')}hstack=${shots.length}`, path.join(OUT, 'mobile.png'));
  console.log('✓ mobile.png');
}

await browser.close();
rmSync(TMP, { recursive: true, force: true });
console.log(`Listo: ${OUT}`);
