// Matriz del visor 3D por tamaño de pantalla: cada modelo en Maqueta, Plano y Medir (y las dos
// plantas de Maquilishuat), con capturas y comprobaciones de diseño:
//   · el plano no tiene etiquetas encimadas;
//   · en vertical la maqueta ocupa ≥ 55 % del alto (caja proyectada de lo visible);
//   · los controles del visor no se solapan entre sí.
// Además arma una hoja de contactos por modo (todas las medidas lado a lado).
//
// Uso: node scripts/qa/viewer-matrix.mjs [url-base] [carpeta]
//   SIZES="393x852x3,1440x900x1"   (por defecto: teléfonos, tabletas, escritorio y horizontales)
//   LANGS="es,en"   MODELS="olivo,ceiba,maquilishuat"   MODES="3d,plan,measure"
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const [base = 'http://localhost:3000', out = 'qa-viewer'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });

const DEFAULT_SIZES = [
  '360x780x3', '375x667x2', '393x852x3', '412x915x2.625', '430x932x3', // teléfonos (SE, 15, Pixel 7, Pro Max)
  '600x960x2', '700x900x2', '768x1024x2', '820x1180x2', // plegables y tabletas en vertical
  '1024x768x2', '1280x800x1', '1440x900x1', '1728x1117x2', '1920x1080x1', // tableta horizontal y escritorio
  '667x375x2', '852x393x3', '915x412x2.625', // teléfonos en horizontal
];
const SIZES = (process.env.SIZES?.split(',') ?? DEFAULT_SIZES).map((s) => {
  const [w, h, dpr] = s.split('x').map(Number);
  return { w, h, dpr: dpr || 1, tag: `${w}x${h}` };
});
const LANGS = (process.env.LANGS ?? 'es').split(',');
const MODELS = (process.env.MODELS ?? 'olivo,ceiba,maquilishuat').split(',');
const MODES = (process.env.MODES ?? '3d,plan,measure').split(',');

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});

const results = [];
let fails = 0;
const check = (tag, ok, msg, detail = '') => {
  if (!ok) fails++;
  results.push(`${ok ? 'PASS' : 'FAIL'}  [${tag}] ${msg}${detail ? ` — ${detail}` : ''}`);
};
const warn = (tag, msg, detail = '') => results.push(`WARN  [${tag}] ${msg}${detail ? ` — ${detail}` : ''}`);
const shots = {}; // modo → [{ size, file }]

// En la página: caja proyectada de la maqueta visible (alto y ancho en fracción de pantalla).
function measureModel() {
  const s = window.__scene;
  const c = window.__controls;
  if (!s?.space || !c) return null;
  const cam = c.camera;
  const V = cam.position.constructor;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  const visible = (o) => {
    for (let p = o; p; p = p.parent) if (!p.visible) return false;
    return o.layers.mask & 1;
  };
  s.space.updateWorldMatrix(true, true);
  s.space.traverse((o) => {
    if (!o.isMesh || !visible(o) || !o.geometry) return;
    // Vértices reales (muestreados): la caja de cada malla girada exageraría lo que se ve.
    const pos = o.geometry.attributes.position;
    if (!pos) return;
    const step = Math.max(1, Math.floor(pos.count / 1500));
    const v = new V();
    for (let i = 0; i < pos.count; i += step) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).project(cam);
      if (v.z > 1) continue;
      x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
    }
  });
  const clamp = (v) => Math.max(-1, Math.min(1, v));
  return { h: (clamp(y1) - clamp(y0)) / 2, w: (clamp(x1) - clamp(x0)) / 2, cut: x0 < -1.02 || x1 > 1.02 || y0 < -1.02 || y1 > 1.02 };
}

// En la página: etiquetas del plano visibles que se encimen (y fuera de pantalla).
function planLabels() {
  const els = [...document.querySelectorAll('.room-plan-label, .dim-label, .level-label')].filter((e) => {
    if (e.closest('.landing')) return false;
    const st = getComputedStyle(e);
    if (st.visibility === 'hidden' || st.display === 'none' || +st.opacity < 0.2) return false;
    for (let p = e; p; p = p.parentElement) if (getComputedStyle(p).display === 'none') return false;
    return true;
  });
  const rs = els.map((e) => ({ r: e.getBoundingClientRect(), n: (e.textContent || '').slice(0, 18) }));
  const hits = [];
  for (let i = 0; i < rs.length; i++)
    for (let j = i + 1; j < rs.length; j++) {
      const a = rs[i].r, b = rs[j].r;
      const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (ox > 2 && oy > 2) hits.push(`${rs[i].n}×${rs[j].n}`);
    }
  return { n: rs.length, hits };
}

// En la página: controles del visor que se solapen.
function controls() {
  const sel = { panel: '.space-panel', tour: '.room-tour', floor: '.floor-nav', top: '.topbar__brand' };
  const r = {};
  for (const [k, s] of Object.entries(sel)) {
    const el = document.querySelector(s);
    if (el) { const b = el.getBoundingClientRect(); if (b.width && b.height) r[k] = b; }
  }
  const pairs = [['panel', 'tour'], ['panel', 'floor'], ['tour', 'floor'], ['floor', 'top'], ['tour', 'top']];
  return pairs.filter(([a, b]) => r[a] && r[b] && r[a].left < r[b].right - 1 && r[b].left < r[a].right - 1 && r[a].top < r[b].bottom - 1 && r[b].top < r[a].bottom - 1).map((p) => p.join('×'));
}

for (const lang of LANGS) {
  for (const size of SIZES) {
    const portrait = size.h > size.w;
    const ctx = await browser.newContext({ viewport: { width: size.w, height: size.h }, deviceScaleFactor: size.dpr, hasTouch: size.w < 1024, isMobile: size.w < 1024 });
    await ctx.addInitScript(() => { try { sessionStorage.setItem('bosque-alto:intro', '1'); } catch {} });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => check(`${lang} ${size.tag}`, false, 'error de página', e.message.slice(0, 160)));
    await page.goto(`${base}/${lang}`);
    await page.waitForFunction(() => window.__exp?.getState().heroIntro === 'done', null, { timeout: 120000 });
    await page.addStyleTag({ content: 'nextjs-portal{display:none!important}' });
    const idle = () => page.waitForFunction(() => { const s = window.__exp.getState(); return s.portal.phase === 'idle' && s.cinema.phase === 'idle'; }, null, { timeout: 45000 });
    for (const model of MODELS) {
      await page.evaluate((m) => window.__exp.getState().openModel(m), model);
      await idle();
      await page.waitForFunction(() => window.__exp.getState().spaceReady, null, { timeout: 45000 });
      await page.waitForTimeout(1800);
      const levels = model === 'maquilishuat' ? ['alta', 'baja'] : [null];
      for (const lv of levels) {
        for (const mode of MODES) {
          await page.evaluate(([mode, lv]) => {
            const s = window.__exp.getState();
            if (lv) s.setLevel(lv);
            if (mode === 'plan') { s.setMeasuring(false); s.setStage('plan'); }
            else { s.setStage('space'); s.setMeasuring(mode === 'measure'); }
          }, [mode, lv]);
          await page.waitForTimeout(2600);
          const tag = `${lang} ${size.tag} ${model}${lv ? `-${lv}` : ''} ${mode}`;
          const key = `${model}${lv && mode !== 'plan' ? `-${lv}` : ''}-${mode}`;
          if (mode === 'plan' && lv === 'baja') continue; // el plano es el mismo en ambas plantas
          const file = path.join(out, `${lang}-${size.tag}-${key}.png`);
          await page.screenshot({ path: file });
          (shots[`${lang}-${key}`] ??= []).push({ size: size.tag, file });
          const m = await page.evaluate(measureModel);
          const clash = await page.evaluate(controls);
          check(tag, clash.length === 0, 'controles sin solaparse', clash.join(', '));
          if (m) {
            check(tag, !m.cut, 'la maqueta entra completa en pantalla', JSON.stringify(m));
            // La maqueta llena el hueco libre (entre encabezado, controles y panel) en su lado más
            // justo; y en vertical, ≥ 55 % del alto si su forma lo permite (una casa ancha en un
            // teléfono angosto queda limitada por el ancho: se informa).
            const ins = await page.evaluate(() => window.__exp.getState().viewInsets);
            let fill = 0;
            if (ins) {
              const freeW = (size.w - ins.l - ins.r) / size.w;
              const freeH = (size.h - ins.t - ins.b) / size.h;
              fill = Math.max(m.w / freeW, m.h / freeH);
              const need = mode === 'plan' ? 0.7 : 0.85; // (el plano deja aire para las cotas)
              check(tag, fill >= need, `la maqueta llena el hueco libre (≥ ${need * 100} % en su lado más justo)`, `${Math.round(fill * 100)}% · alto ${Math.round(m.h * 100)}% · ancho ${Math.round(m.w * 100)}% · hueco ${Math.round(freeW * 100)}×${Math.round(freeH * 100)}%`);
            }
            if (portrait && mode !== 'plan') {
              const widthBound = m.w >= 0.88;
              const msg = 'en vertical la maqueta ocupa ≥ 55 % del alto (o todo el ancho)';
              const detail = `${Math.round(m.h * 100)}% alto, ${Math.round(m.w * 100)}% ancho${widthBound && m.h < 0.55 ? ' — limitada por el ancho' : ''}`;
              // Si ya llena el hueco libre, lo que falta es alto de pantalla (teléfonos bajos): aviso.
              if (m.h >= 0.55 || widthBound) check(tag, true, msg, detail);
              else if (fill >= 0.85) warn(tag, msg, `${detail} — llena el hueco libre (${Math.round(fill * 100)}%); la pantalla es baja`);
              else check(tag, false, msg, detail);
            }
          }
          if (mode === 'plan') {
            const l = await page.evaluate(planLabels);
            check(tag, l.hits.length === 0, 'plano: etiquetas sin encimarse', `${l.n} visibles ${l.hits.slice(0, 4).join(', ')}`);
          }
        }
      }
      await page.evaluate(() => { const s = window.__exp.getState(); s.setMeasuring(false); s.setStage('space'); s.goShowroom(); });
      await idle();
      await page.waitForTimeout(500);
    }
    await ctx.close();
  }
}
await browser.close();

// Hojas de contactos: una por modo y modelo, todas las medidas (escaladas a 360 px de alto).
for (const [key, list] of Object.entries(shots)) {
  const args = [];
  for (const s of list) args.push('(', s.file, '-resize', 'x360', '-gravity', 'south', '-background', '#0e1a14', '-splice', '0x22', '-fill', 'white', '-pointsize', '16', '-annotate', '+0+2', s.size, ')');
  try {
    execFileSync('magick', [...args, '-background', '#0e1a14', '-splice', '8x0', '+append', path.join(out, `sheet-${key}.png`)]);
  } catch (e) {
    console.log('hoja de contactos', key, e.message.slice(0, 80));
  }
}

console.log(results.join('\n'));
console.log(`\n${results.length - fails} PASS, ${fails} FAIL. Capturas y hojas: ${out}`);
process.exit(fails ? 1 : 0);
