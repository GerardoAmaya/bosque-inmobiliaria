// QA visual de la landing 3D: capturas por sección (incluye estados a mitad de animación),
// interacción con la mesa giratoria y el plano 3D, y tiempos de cuadro al pasar por las escenas.
// Uso: node scripts/qa/landing3d.mjs <carpeta> [url]
//   VIEWPORTS="1440x900,390x844"  ONLY="hero,models,plan,…"  GPU=1 (intenta usar la GPU real)
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const [out = 'landing3d-shots', url = 'http://localhost:3000'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const viewports = (process.env.VIEWPORTS ?? '1440x900,390x844').split(',');
const only = process.env.ONLY?.split(',');
const want = (n) => !only || only.includes(n);
const gpu = process.env.GPU === '1';
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
  args: gpu ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu'] : ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const results = [];
const check = (name, ok, detail = '') => results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);

for (const vp of viewports) {
  const [vw, vh] = vp.split('x').map(Number);
  const mobile = vw < 700;
  const tag = mobile ? 'm' : 'd';
  const p = await browser.newPage({ viewport: { width: vw, height: vh }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1 });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && !/404|Failed to load resource|favicon/.test(m.text()) && errors.push(m.text()));
  const shot = async (n, wait = 900) => {
    await p.waitForTimeout(wait);
    await p.screenshot({ path: path.join(out, `${tag}-${n}.png`) });
    console.log('shot', `${tag}-${n}`);
  };
  const jump = (y) => p.evaluate((yy) => window.scrollTo(0, yy), y);
  const topOf = (sel) => p.evaluate((s) => document.querySelector(s).getBoundingClientRect().top + window.scrollY, sel);
  const heightOf = (sel) => p.evaluate((s) => document.querySelector(s).getBoundingClientRect().height, sel);

  await p.goto(url);
  await p.waitForFunction(() => !!window.__exp, null, { timeout: 120000 });
  if (want('hero')) {
    await shot('00-hero-a', 250);
    await shot('00-hero-b', 650);
    await shot('00-hero-c', 2600);
  } else await p.waitForTimeout(2500);
  const renderer = await p.evaluate(() => {
    const c = document.createElement('canvas').getContext('webgl2');
    const ext = c?.getExtension('WEBGL_debug_renderer_info');
    return ext ? c.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown';
  });
  console.log('renderer', renderer);

  // Bajada paso a paso: dispara los "once" en orden.
  const total = await p.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < total; y += vh * 0.5) {
    await jump(y);
    await p.waitForTimeout(90);
  }
  await jump(0);
  await p.waitForTimeout(500);

  if (want('residencial')) {
    await jump(vh * 0.5);
    await shot('01-curtain');
    const t = await topOf('#residencial');
    await jump(t);
    await shot('01-residencial-a');
    await jump(t + vh * 0.5);
    await shot('01-residencial-b');
  }

  if (want('models')) {
    const t = await topOf('#modelos');
    await jump(t - (mobile ? 40 : 0));
    await p.waitForFunction(() => document.querySelector('.models__view canvas, .models__view') !== null);
    await shot('02-models-ceiba', 3500);
    // Cambio de modelo: a mitad de la transición y al terminar.
    for (const name of ['Maquilishuat', 'Olivo']) {
      await p.getByRole('tab', { name: new RegExp(name) }).click();
      await shot(`02-models-${name.toLowerCase()}-mid`, 420);
      await shot(`02-models-${name.toLowerCase()}`, 2200);
      if (name === 'Maquilishuat') {
        if (!mobile) {
          const box = await p.locator('.models__view').boundingBox();
          await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        } else await p.getByRole('button', { name: /planta baja/ }).click();
        await shot('02-models-maquilishuat-lift', 1600);
        if (!mobile) await p.mouse.move(5, 5);
        else await p.getByRole('button', { name: /planta alta/ }).click();
        await p.waitForTimeout(600);
      }
    }
    // Arrastre
    const box = await p.locator('.models__view').boundingBox();
    const a0 = await p.evaluate(() => document.querySelector('.models__hud-angle')?.textContent);
    await p.mouse.move(box.x + box.width * 0.3, box.y + box.height / 2);
    await p.mouse.down();
    await p.mouse.move(box.x + box.width * 0.7, box.y + box.height / 2, { steps: 12 });
    await p.mouse.up();
    await p.waitForTimeout(400);
    const a1 = await p.evaluate(() => document.querySelector('.models__hud-angle')?.textContent);
    check(`${tag}: arrastrar gira la maqueta`, a0 !== a1, `${a0} → ${a1}`);
    await p.getByRole('tab', { name: /Ceiba/ }).click();
    await p.waitForTimeout(1500);
  }

  if (want('marquee')) {
    const t = await topOf('.marquee');
    await jump(t - vh * 0.4);
    await shot('02b-marquee');
  }

  if (want('plan')) {
    const t = await topOf('#disponibilidad');
    const h = await heightOf('#disponibilidad');
    const span = h - vh;
    for (const [i, f] of [0, 0.25, 0.5, 1].entries()) {
      await jump(t + span * f);
      await shot(`03-plan-${i}-${Math.round(f * 100)}`, f === 0 ? 2500 : 1600);
    }
    // Hover sobre una casa (escritorio) o toque (móvil).
    const box = await p.locator('.plan__view').boundingBox();
    const pick = await p.evaluate(() => {
      const el = document.querySelector('.plan__view');
      const r = el.getBoundingClientRect();
      for (let y = 0.25; y < 0.9; y += 0.03)
        for (let x = 0.3; x < 0.95; x += 0.03) {
          const id = window.__pick?.(x * 2 - 1, -(y * 2 - 1));
          if (id) return { x: r.left + x * r.width, y: r.top + y * r.height, id };
        }
      return null;
    });
    if (pick) {
      if (mobile) await p.touchscreen.tap(pick.x, pick.y);
      else await p.mouse.move(pick.x, pick.y);
      await shot('03-plan-hover', 900);
      const card = await p.locator('.plan-card__id').first().textContent();
      check(`${tag}: el plano muestra la ficha del lote`, card?.includes('Casa C-'), card ?? '');
    } else check(`${tag}: se encontró una casa en el plano`, false, JSON.stringify(box));
  }

  if (want('loc')) {
    const t = await topOf('#ubicacion');
    await jump(t);
    await shot('04-ubicacion-a', 1600);
    await jump(t + vh * 0.7);
    await shot('04-ubicacion-b', 1200);
  }

  if (want('fin')) {
    const t = await topOf('#financiamiento');
    await jump(t);
    await shot('05-fin-a', 1400);
    await jump(t + vh * 0.6);
    await shot('05-fin-b', 900);
    await p.locator('#financiamiento').getByRole('button', { name: 'Maquilishuat', exact: true }).click();
    await shot('05-fin-roll-mid', 250);
    await shot('05-fin-roll', 1200);
  }

  if (want('proc')) {
    const t = await topOf('#proceso');
    const h = await heightOf('#proceso');
    for (const [i, f] of [0, 0.5, 1].entries()) {
      await jump(t + Math.max(0, h - vh) * f);
      await shot(`06-proceso-${i}`, 1100);
    }
  }

  if (want('contact')) {
    const t = await topOf('#contacto');
    await jump(t);
    await shot('07-contacto', 1600);
    await jump(await p.evaluate(() => document.documentElement.scrollHeight));
    await shot('08-footer', 1800);
  }

  // Tiempos de cuadro: recorrido continuo por Modelos y el plano (scroll programático por cuadro).
  if (want('fps')) {
    const from = (await topOf('#modelos')) - vh;
    const to = (await topOf('#disponibilidad')) + (await heightOf('#disponibilidad'));
    await jump(from);
    await p.waitForTimeout(1500);
    const stats = await p.evaluate(
      ({ from, to }) =>
        new Promise((resolve) => {
          const times = [];
          let last = performance.now();
          const steps = 360;
          let i = 0;
          const tick = (now) => {
            times.push(now - last);
            last = now;
            window.scrollTo(0, from + ((to - from) * i) / steps);
            i++;
            if (i <= steps) requestAnimationFrame(tick);
            else {
              const s = times.slice(5).sort((a, b) => a - b);
              const avg = s.reduce((a, b) => a + b, 0) / s.length;
              resolve({ avg: +avg.toFixed(2), p50: +s[Math.floor(s.length * 0.5)].toFixed(2), p95: +s[Math.floor(s.length * 0.95)].toFixed(2), max: +s[s.length - 1].toFixed(2), fps: +(1000 / avg).toFixed(1) });
            }
          };
          requestAnimationFrame(tick);
        }),
      { from, to },
    );
    console.log(`${tag} frame times (ms) while scrolling through 3D sections:`, JSON.stringify(stats), 'renderer:', renderer);
    results.push(`INFO  ${tag}: frames ${JSON.stringify(stats)} (${renderer})`);
  }

  const hOverflow = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  check(`${tag}: sin scroll horizontal`, !hOverflow);
  check(`${tag}: sin errores de página`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await p.close();
}

await browser.close();
console.log(results.join('\n'));
