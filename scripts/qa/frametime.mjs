// Tiempos de cuadro al recorrer las escenas 3D de la landing: pasada en frío (montajes,
// compilación de shaders) y pasada en caliente (régimen estable), con los picos y dónde ocurren.
// Uso: node scripts/qa/frametime.mjs [url]   (VIEWPORT=1440x900)
import { chromium } from 'playwright-core';

const url = process.argv[2] ?? 'http://localhost:3000';
const [vw, vh] = (process.env.VIEWPORT ?? '1440x900').split('x').map(Number);
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const p = await browser.newPage({ viewport: { width: vw, height: vh }, deviceScaleFactor: Number(process.env.DPR ?? 2) });
await p.goto(url);
await p.waitForFunction(() => !!window.__exp, null, { timeout: 120000 });
await p.waitForTimeout(4000);
// HIDE_EXP=1: experimento — encoge el lienzo del visor (oculto en la landing) para medir su costo.
if (process.env.HIDE_EXP === '1') await p.evaluate(() => document.querySelectorAll('canvas').forEach((c) => !c.closest('.landing-canvas') && (c.parentElement.parentElement.style.display = 'none')));
// NO_BLUR=1: experimento — sin backdrop-filter en la página.
if (process.env.NO_BLUR === '1') await p.addStyleTag({ content: '*{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}' });
const range = await p.evaluate((mode) => {
  const top = (s) => document.querySelector(s).getBoundingClientRect().top + window.scrollY;
  const plan = document.querySelector('#disponibilidad');
  // BASELINE=1: mismo recorrido por secciones sin 3D (Ubicación → Proceso), como referencia.
  if (mode) return { from: top('#ubicacion'), to: top('#ubicacion') + (top('#disponibilidad') + plan.offsetHeight - top('#modelos') + innerHeight) };
  return { from: top('#modelos') - innerHeight, to: top('#disponibilidad') + plan.offsetHeight };
}, process.env.BASELINE === '1');
const pass = () =>
  p.evaluate(
    ({ from, to }) =>
      new Promise((resolve) => {
        const rows = [];
        let last = performance.now();
        const steps = 420;
        let i = 0;
        const tick = (now) => {
          rows.push([now - last, window.scrollY]);
          last = now;
          window.scrollTo(0, from + ((to - from) * i) / steps);
          if (++i <= steps) requestAnimationFrame(tick);
          else {
            const t = rows.slice(3).map((r) => r[0]).sort((a, b) => a - b);
            const pct = (q) => +t[Math.floor(t.length * q)].toFixed(1);
            const spikes = rows.filter((r) => r[0] > 25).map((r) => `${r[0].toFixed(0)}ms@${Math.round(r[1])}`);
            resolve({ fps: +(1000 / (t.reduce((a, b) => a + b, 0) / t.length)).toFixed(1), p50: pct(0.5), p95: pct(0.95), p99: pct(0.99), over25: spikes.length, spikes: spikes.slice(0, 12) });
          }
        };
        requestAnimationFrame(tick);
      }),
    range,
  );
await p.evaluate((y) => window.scrollTo(0, y), range.from);
await p.waitForTimeout(1500);
console.log('cold', JSON.stringify(await pass()));
await p.evaluate((y) => window.scrollTo(0, y), range.from);
await p.waitForTimeout(2000);
console.log('warm', JSON.stringify(await pass()));
console.log('range', JSON.stringify(range), 'dpr', process.env.DPR ?? 2);
await browser.close();
