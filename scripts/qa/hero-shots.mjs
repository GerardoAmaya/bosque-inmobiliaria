// Capturas de la portada y del menú en móvil (y la portada de escritorio, para comparar):
// intro en curso, portada en reposo, primer toque en una casa (tarjeta) y segundo toque (entrada
// a la casa: velo con el vuelo y luego la maqueta), y la hoja del menú.
// Uso: node scripts/qa/hero-shots.mjs <carpeta> [url-base]   (VIEWPORTS="360x780@3,393x852@3,1440x900@1"  LANGS="es,en")
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const [out = 'hero-shots', base = 'http://localhost:3000'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const viewports = (process.env.VIEWPORTS ?? '360x780@3,393x852@3,1440x900@1').split(',').map((s) => {
  const [wh, dpr = '1'] = s.split('@');
  const [w, h] = wh.split('x').map(Number);
  return { w, h, dpr: Number(dpr) };
});
const langs = (process.env.LANGS ?? 'es,en').split(',');
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});
const notes = [];
for (const lang of langs) {
  for (const vp of viewports) {
    const mobile = vp.w < 900;
    const tag = `${lang}-${vp.w}x${vp.h}`;
    const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: vp.dpr, isMobile: mobile, hasTouch: mobile });
    const p = await ctx.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    const shot = (n) => p.screenshot({ path: path.join(out, `${tag}-${n}.png`) });
    await p.goto(`${base}/${lang}`);
    await p.waitForFunction(() => !!window.__exp, null, { timeout: 120000 });
    await p.addStyleTag({ content: 'nextjs-portal { display: none !important; }' });
    // Intro en curso (si arrancó) y portada en reposo.
    await p.waitForFunction(() => document.querySelector('.street-hero__intro.is-on'), null, { timeout: 6000 }).catch(() => {});
    await p.waitForTimeout(700);
    await shot('1-intro');
    await p.waitForFunction(() => window.__exp.getState().heroIntro === 'done', null, { timeout: 25000 }).catch(() => {});
    await p.waitForTimeout(2200);
    await shot('2-hero');
    const info = await p.evaluate(() => {
      const vids = [...document.querySelectorAll('.street-hero video')].map((v) => `${(v.currentSrc || v.src).split('/').pop()} ${v.videoWidth}w`);
      const spots = [...document.querySelectorAll('.street-spot__dot')].map((d) => {
        const r = d.getBoundingClientRect();
        return [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)];
      });
      const band = document.querySelector('.hero__media').getBoundingClientRect();
      const title = document.querySelector('.hero-panel__title')?.getBoundingClientRect();
      return { vids, spots, band: [Math.round(band.top), Math.round(band.bottom), Math.round(band.width)], titleTop: title && Math.round(title.top), overflow: document.scrollingElement.scrollWidth > innerWidth };
    });
    notes.push(`${tag}: ${JSON.stringify(info)}`);
    if (mobile) {
      // Menú
      await p.locator('.lnav__burger').tap();
      await p.waitForTimeout(900);
      await shot('3-menu');
      const sheet = await p.evaluate(() => {
        const s = document.querySelector('.lnav-sheet');
        const items = [...(s?.querySelectorAll('a, button') ?? [])].map((a) => a.getBoundingClientRect());
        const launcher = document.querySelector('[aria-haspopup="dialog"]');
        return { fits: items.every((r) => r.top >= 0 && r.bottom <= innerHeight), launcherVisible: !!launcher && getComputedStyle(launcher).display !== 'none', scroll: s ? s.scrollHeight > s.clientHeight + 1 : null };
      });
      notes.push(`${tag} menú: ${JSON.stringify(sheet)}`);
      await p.locator('.lnav__burger').tap();
      await p.waitForTimeout(600);
      // Tarjeta de la Maquilishuat (la del borde derecho): entera dentro de la pantalla.
      const maq = await p.evaluate(() => {
        const ds = [...document.querySelectorAll('.street-spot__dot')].map((d) => d.getBoundingClientRect());
        const r = ds[2];
        return r ? [r.left + r.width / 2, r.top + r.height / 2] : null;
      });
      if (maq) {
        await p.touchscreen.tap(maq[0], maq[1]);
        await p.waitForTimeout(700);
        await shot('3b-card-maquilishuat');
        const card = await p.evaluate(() => {
          const c = document.querySelector('.street-spot.is-active .street-spot__card')?.getBoundingClientRect();
          return c ? { left: Math.round(c.left), right: Math.round(c.right), vw: innerWidth, inside: c.left >= 11 && c.right <= innerWidth - 11 } : null;
        });
        notes.push(`${tag} tarjeta Maquilishuat: ${JSON.stringify(card)} entró=${await p.evaluate(() => window.__exp.getState().cinema.phase !== 'idle')}`);
        // Toque lejos (en el título): se cierra.
        const away = await p.evaluate(() => { const r = document.querySelector('.hero-panel__title').getBoundingClientRect(); return [r.left + 10, r.top + 10]; });
        await p.touchscreen.tap(away[0], away[1]);
        await p.waitForTimeout(500);
      }
      // Asesor desde el encabezado.
      const head = p.locator('.topbar-advisor');
      const headVisible = await head.isVisible();
      const floating = await p.evaluate(() => [...document.querySelectorAll('button[aria-haspopup="dialog"]')].filter((b) => !b.classList.contains('topbar-advisor') && getComputedStyle(b).display !== 'none').length);
      notes.push(`${tag} asesor: encabezado=${headVisible} lanzador flotante visible=${floating > 0}`);
      if (headVisible) {
        await shot('3c-header');
        await head.tap();
        await p.waitForTimeout(900);
        await shot('3d-advisor-open');
        notes.push(`${tag} asesor abierto=${await p.evaluate(() => window.__exp.getState().advisorOpen)}`);
        await p.evaluate(() => window.__exp.getState().setAdvisorOpen(false));
        await p.waitForTimeout(500);
      }
      // Primer toque: tarjeta. Segundo: entrada a la casa.
      const spot = await p.evaluate(() => {
        const ds = [...document.querySelectorAll('.street-spot__dot')].map((d) => d.getBoundingClientRect());
        const r = ds[1] ?? ds[0];
        return r ? [r.left + r.width / 2, r.top + r.height / 2] : null;
      });
      if (spot) {
        await p.touchscreen.tap(spot[0], spot[1]);
        await p.waitForTimeout(600);
        await shot('4-tap1-card');
        const st1 = await p.evaluate(() => window.__exp.getState().cinema.phase);
        await p.touchscreen.tap(spot[0], spot[1]);
        await p.waitForTimeout(1300);
        await shot('5-tap2-veil');
        await p.waitForFunction(() => window.__exp.getState().stage === 'space' && window.__exp.getState().cinema.phase === 'idle', null, { timeout: 40000 }).catch(() => {});
        await p.waitForTimeout(2500);
        await shot('6-house');
        const vh = await p.evaluate(() => {
          const r = (q) => { const e = document.querySelector(q); if (!e || getComputedStyle(e).display === 'none') return null; const b = e.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)]; };
          return { brand: r('.topbar__brand'), lang: r('.topbar .lswitch'), advisor: r('.topbar-advisor'), vw: innerWidth };
        });
        notes.push(`${tag} encabezado del visor: ${JSON.stringify(vh)}`);
        if (vh.advisor) {
          await p.locator('.topbar-advisor').tap();
          await p.waitForTimeout(900);
          await shot('7-viewer-advisor');
          notes.push(`${tag} asesor desde el visor=${await p.evaluate(() => window.__exp.getState().advisorOpen)}`);
        }
        notes.push(`${tag} toque: primero=${st1} final=${await p.evaluate(() => `${window.__exp.getState().stage}/${window.__exp.getState().space}`)}`);
      }
    }
    if (errors.length) notes.push(`${tag} errores: ${errors.join(' | ')}`);
    await ctx.close();
  }
}
await browser.close();
console.log(notes.join('\n'));
