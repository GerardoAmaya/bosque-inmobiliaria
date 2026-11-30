// QA móvil de Bosque Alto: matriz de dispositivos (vertical y horizontal) con pantalla táctil,
// densidad real y zonas seguras emuladas (muesca / indicador de inicio). Recorre la landing y el
// visor 3D y comprueba: sin desborde horizontal, nada cortado en los bordes, áreas táctiles
// ≥ 44 px, texto ≥ 12 px, campos ≥ 16 px (sin zoom de iOS), elementos fijos fuera de las zonas
// seguras, video móvil, gestos (giro de la maqueta vs scroll, deslizadores) y errores de consola.
//
// Uso: node scripts/qa/mobile.mjs [url] [carpeta-capturas]
//   DEVICES="iphone-se,iphone-15"   ORIENT="portrait|landscape|both" (both por defecto)
//   FLOWS="landing,viewer,perf"     (landing,viewer por defecto; perf = tiempos de cuadro con CPU 4×)
//   BROWSER=webkit                  (humo con WebKit de Playwright: sin zonas seguras ni gestos CDP)
//   STRICT=1                        (los avisos también cuentan como fallo)
import fs from 'node:fs';
import path from 'node:path';
import { chromium, webkit } from 'playwright-core';

const [url = 'http://localhost:3000', out = 'qa-mobile'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });

const IOS_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const IPAD_UA =
  'Mozilla/5.0 (iPad; CPU OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const ANDROID_UA =
  'Mozilla/5.0 (Linux; Android 15; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';

// Zonas seguras aproximadas de Safari a pantalla completa (barra de herramientas recogida).
const DEVICES = {
  'iphone-se': { w: 375, h: 667, dpr: 2, ua: IOS_UA, insets: { p: [0, 0, 0, 0], l: [0, 0, 0, 0] } },
  'iphone-15': { w: 393, h: 852, dpr: 3, ua: IOS_UA, insets: { p: [59, 0, 34, 0], l: [0, 59, 21, 59] } },
  'iphone-15-pro-max': { w: 430, h: 932, dpr: 3, ua: IOS_UA, insets: { p: [59, 0, 34, 0], l: [0, 59, 21, 59] } },
  'pixel-7': { w: 412, h: 915, dpr: 2.625, ua: ANDROID_UA, insets: { p: [0, 0, 0, 0], l: [0, 0, 0, 0] } },
  'ipad-mini': { w: 768, h: 1024, dpr: 2, ua: IPAD_UA, insets: { p: [24, 0, 20, 0], l: [24, 0, 20, 0] } },
};

const only = process.env.DEVICES?.split(',');
const orient = process.env.ORIENT ?? 'both';
const flows = (process.env.FLOWS ?? 'landing,viewer').split(',');
const useWebkit = process.env.BROWSER === 'webkit';
const strict = process.env.STRICT === '1';

const runs = [];
for (const [name, d] of Object.entries(DEVICES)) {
  if (only && !only.includes(name)) continue;
  if (orient !== 'landscape') runs.push({ name, ...d, land: false });
  if (orient !== 'portrait') runs.push({ name, ...d, w: d.h, h: d.w, land: true });
}

const browser = useWebkit
  ? await webkit.launch()
  : await chromium.launch({
      executablePath: process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      headless: true,
      args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
    });

const results = [];
let fails = 0;
let warns = 0;
const report = (tag, level, msg, detail = '') => {
  if (level === 'FAIL') fails++;
  if (level === 'WARN') warns++;
  results.push(`${level.padEnd(4)}  [${tag}] ${msg}${detail ? ` — ${detail}` : ''}`);
};

// ─── Auditoría en página (se inyecta en cada punto del recorrido) ───────────────────────────────
function audit({ insets, scope }) {
  const [sT, sR, sB, sL] = insets;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const root = scope ? document.querySelector(scope) : document;
  const se = document.scrollingElement;
  const res = { overflow: se.scrollWidth > vw ? se.scrollWidth : 0, cut: [], small: [], tiny: [], zoom: [], safe: [] };
  if (!root) return res;
  const vis = (el) =>
    el.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) ?? getComputedStyle(el).visibility !== 'hidden';
  const hidden = (el) => !!el.closest('[inert], [aria-hidden="true"], .sr-only') || !vis(el);
  const label = (el) => {
    const cls = [...el.classList].filter((c) => !/^(text|bg|px|py|p|m|mt|mb|ml|mr|w|h|flex|grid|items|justify|gap|rounded|border|transition|hover|font|leading|tabular)-?/.test(c)).slice(0, 2).join('.');
    const txt = (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 28);
    return `${el.tagName.toLowerCase()}${cls ? `.${cls}` : ''}${txt ? ` "${txt}"` : ''}`;
  };
  const onScreen = (r) => r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw;
  // ¿Lo recorta a propósito un ancestro (cinta, contenedor con overflow)?
  const clippedBy = (el, r) => {
    for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
      const cs = getComputedStyle(a);
      if (/(hidden|clip|auto|scroll)/.test(cs.overflowX) || cs.maskImage !== 'none' || cs.webkitMaskImage !== 'none') {
        const ar = a.getBoundingClientRect();
        if (ar.left >= -1 && ar.right <= vw + 1) return true;
        if (r.right <= ar.left || r.left >= ar.right) return true;
      }
    }
    return false;
  };
  const fixedAncestor = (el) => {
    for (let a = el; a && a !== document.body; a = a.parentElement) if (getComputedStyle(a).position === 'fixed') return a;
    return null;
  };

  // Controles táctiles
  const sel = 'a[href], button, input:not([type=hidden]), select, textarea, [role=button], [role=tab], [role=radio], [tabindex="0"]';
  for (const el of root.querySelectorAll(sel)) {
    if (hidden(el)) continue;
    // Entradas ocultas que se activan con su etiqueta (radios de horario, interruptores).
    const target = el.matches('input') && getComputedStyle(el).opacity === '0' ? el.closest('label') ?? el : el;
    const r = target.getBoundingClientRect();
    if (!onScreen(r)) continue;
    // El área táctil real puede ser mayor que la caja (pseudo-elemento ::after con inset negativo).
    let w = r.width;
    let h = r.height;
    // Pseudo-elementos del control y de sus hijos directos (p. ej. el punto dentro del botón).
    for (const [host, pseudo] of [target, ...target.children].flatMap((h) => [[h, '::before'], [h, '::after']])) {
      const after = getComputedStyle(host, pseudo);
      if (host !== target) {
        const hr = host.getBoundingClientRect();
        if (after.content === 'none' || after.position !== 'absolute' || hr.width === 0) continue;
        const t = parseFloat(after.top) || 0;
        const l = parseFloat(after.left) || 0;
        h = Math.max(h, hr.height - 2 * Math.min(0, t));
        w = Math.max(w, hr.width - 2 * Math.min(0, l));
        continue;
      }
      if (after.content === 'none' || after.position !== 'absolute') continue;
      const top = parseFloat(after.top) || 0;
      const bottom = parseFloat(after.bottom) || 0;
      const left = parseFloat(after.left) || 0;
      const right = parseFloat(after.right) || 0;
      if (top < 0 || bottom < 0) h = Math.max(h, r.height - Math.min(0, top) - Math.min(0, bottom));
      if (left < 0 || right < 0) w = Math.max(w, r.width - Math.min(0, left) - Math.min(0, right));
    }
    // Enlaces dentro de un párrafo de texto: exentos (WCAG 2.5.8, "inline").
    const inline = el.tagName === 'A' && getComputedStyle(el).display === 'inline' && el.closest('p');
    if (!inline && (w < 43.5 || h < 43.5)) res.small.push(`${label(el)} ${Math.round(w)}×${Math.round(h)}`);
    if ((r.left < -1 || r.right > vw + 1) && !clippedBy(el, r)) res.cut.push(`${label(el)} x=${Math.round(r.left)}..${Math.round(r.right)}`);
    const fx = fixedAncestor(el);
    // Puntos anclados a la escena 3D (se mueven con la cámara): fuera de esta regla.
    const anchored = el.closest('.room-dot, .street-spot');
    // Recortado por un contenedor con scroll (p. ej. la lista de mensajes): no está a la vista.
    let hiddenByScroll = false;
    for (let a = el.parentElement; a && a !== fx?.parentElement; a = a.parentElement) {
      if (/(auto|scroll|hidden)/.test(getComputedStyle(a).overflowY)) {
        const ar = a.getBoundingClientRect();
        if (r.top >= ar.bottom - 1 || r.bottom <= ar.top + 1 || r.bottom > ar.bottom + 1) hiddenByScroll = true;
      }
    }
    if (fx && !anchored && !hiddenByScroll) {
      if (r.top < sT - 0.5 || r.bottom > vh - sB + 0.5 || r.left < sL - 0.5 || r.right > vw - sR + 0.5)
        res.safe.push(`${label(el)} [${Math.round(r.left)},${Math.round(r.top)} → ${Math.round(r.right)},${Math.round(r.bottom)}]`);
    }
  }

  // Campos de texto: < 16 px hace que iOS acerque la página al enfocarlos.
  for (const el of root.querySelectorAll('input:not([type=hidden]):not([type=range]):not([type=radio]):not([type=checkbox]), select, textarea')) {
    if (hidden(el)) continue;
    const fs = parseFloat(getComputedStyle(el).fontSize);
    if (fs < 16) res.zoom.push(`${label(el)} ${fs}px`);
  }

  // Texto visible: tamaño mínimo y recortes en los bordes.
  const walker = document.createTreeWalker(root === document ? document.body : root, NodeFilter.SHOW_TEXT);
  const seen = new Set();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.textContent.trim()) continue;
    const el = n.parentElement;
    if (!el || seen.has(el) || hidden(el) || el.closest('svg')) continue;
    seen.add(el);
    const range = document.createRange();
    range.selectNodeContents(n);
    const r = range.getBoundingClientRect();
    if (!onScreen(r)) continue;
    const fs = parseFloat(getComputedStyle(el).fontSize);
    if (fs < 11.5) res.tiny.push(`${label(el)} ${fs.toFixed(1)}px`);
    if ((r.left < -1 || r.right > vw + 1) && !clippedBy(el, r)) res.cut.push(`text ${label(el)} x=${Math.round(r.left)}..${Math.round(r.right)}`);
  }
  return res;
}

const merge = (acc, a) => {
  if (a.overflow) acc.overflow = Math.max(acc.overflow, a.overflow);
  for (const k of ['cut', 'small', 'tiny', 'zoom', 'safe']) for (const x of a[k]) acc[k].add(x.replace(/ \d+×\d+$/, '') + (x.match(/ \d+×\d+$/)?.[0] ?? ''));
  return acc;
};
const emptyAcc = () => ({ overflow: 0, cut: new Set(), small: new Set(), tiny: new Set(), zoom: new Set(), safe: new Set() });
const flush = (tag, where, acc) => {
  const list = (s) => [...s].slice(0, 40).join(' | ') + (s.size > 40 ? ` | …(+${s.size - 40})` : '');
  report(tag, acc.overflow ? 'FAIL' : 'PASS', `${where}: sin desborde horizontal`, acc.overflow ? `scrollWidth ${acc.overflow}` : '');
  report(tag, acc.cut.size ? 'FAIL' : 'PASS', `${where}: nada cortado en los bordes`, list(acc.cut));
  report(tag, acc.zoom.size ? 'FAIL' : 'PASS', `${where}: campos ≥ 16 px (sin zoom en iOS)`, list(acc.zoom));
  report(tag, acc.safe.size ? 'FAIL' : 'PASS', `${where}: controles fijos fuera de las zonas seguras`, list(acc.safe));
  report(tag, acc.small.size ? 'WARN' : 'PASS', `${where}: áreas táctiles ≥ 44 px`, list(acc.small));
  report(tag, acc.tiny.size ? 'WARN' : 'PASS', `${where}: texto ≥ 12 px`, list(acc.tiny));
};

// Gestos táctiles reales (CDP): deslizar con el dedo.
// Toque real sobre un control; si otro elemento lo tapa, se informa y se usa un click por DOM.
const tapOr = async (tag, loc, what) => {
  try {
    await loc.tap({ timeout: 4000 });
    return true;
  } catch (e) {
    const by = /<([a-z]+)[^>]*class="([^"]{0,40})[^>]*>.*?intercepts/.exec(e.message ?? '');
    report(tag, 'FAIL', `${what}: el control se puede tocar`, by ? `lo tapa <${by[1]} class="${by[2]}…">` : String(e.message).split('\n')[0]);
    await loc.evaluate((el) => el.click()).catch(() => {});
    return false;
  }
};
let VP = { w: 400, h: 800 };
const clampTo = (v, max) => Math.min(max - 6, Math.max(6, v));
const swipe = async (cdp, x, y, dx, dy, ms = 260) => {
  if (!cdp) return;
  x = clampTo(x, VP.w);
  y = clampTo(y, VP.h);
  dx = clampTo(x + dx, VP.w) - x;
  dy = clampTo(y + dy, VP.h) - y;
  await cdp.send('Input.synthesizeScrollGesture', {
    x: Math.round(x), y: Math.round(y), xDistance: Math.round(dx), yDistance: Math.round(dy),
    gestureSourceType: 'touch', speed: Math.round(Math.hypot(dx, dy) / (ms / 1000)), preventFling: true,
  });
};

for (const run of runs) {
  const tag = `${run.name}${run.land ? '-land' : ''} ${run.w}×${run.h}@${run.dpr}`;
  const slug = `${run.name}${run.land ? '-land' : ''}`;
  // WebKit de Playwright no emula zonas seguras (env() = 0): ahí no se comprueban.
  const insets = useWebkit ? [0, 0, 0, 0] : run.land ? run.insets.l : run.insets.p;
  VP = { w: run.w, h: run.h };
  const ctx = await browser.newContext({
    viewport: { width: run.w, height: run.h },
    deviceScaleFactor: run.dpr,
    isMobile: !useWebkit || true,
    hasTouch: true,
    userAgent: run.ua,
  });
  const p = await ctx.newPage();
  const cdp = useWebkit ? null : await ctx.newCDPSession(p);
  if (cdp) {
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: insets[0], right: insets[1], bottom: insets[2], left: insets[3] } }).catch(() => {});
  }
  const errors = [];
  p.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  p.on('console', (m) => m.type() === 'error' && !/favicon|Download the React DevTools/.test(m.text()) && errors.push(m.text().slice(0, 200)));
  const shot = (n) => p.screenshot({ path: path.join(out, `${slug}-${n}.png`) }).catch(() => {});
  const jump = (y) => p.evaluate((yy) => window.scrollTo(0, yy), y);
  const topOf = (s) => p.evaluate((q) => document.querySelector(q).getBoundingClientRect().top + window.scrollY, s);
  const doAudit = (scope) => p.evaluate(audit, { insets, scope });
  console.log(`\n▶ ${tag}`);

  await p.goto(url, { waitUntil: 'domcontentloaded' });
  // En producción no existe window.__exp (solo desarrollo): ahí solo corre el flujo "perf".
  const perfOnly = flows.every((f) => f === 'perf');
  if (perfOnly) {
    await p.waitForSelector('#disponibilidad', { timeout: 120000 });
    await p.evaluate(() => { window.__exp ??= { getState: () => ({ heroIntro: 'done' }) }; });
  } else await p.waitForFunction(() => !!window.__exp, null, { timeout: 120000 });
  await p.addStyleTag({ content: 'nextjs-portal { display: none !important; }' });

  // ── Portada: video móvil e intro ──
  await p.waitForTimeout(600);
  const vids = await p.evaluate(() => [...document.querySelectorAll('video')].map((v) => (v.currentSrc || v.src).split('/').pop()).filter(Boolean));
  const phone = Math.min(run.w, run.h) < 600;
  if (vids.length) {
    // Portada compacta (vertical): franja 4:3 → base 1600 si (ancho/0.75)·DPR > 1100, si no -mobile.
    // Horizontal en teléfono: -mobile. Nunca 2560 en pantallas táctiles.
    const compact = !run.land && run.w <= 834;
    const drawn = (run.w / 0.75) * run.dpr;
    const want = compact ? (drawn > 1100 ? /night\.mp4$/ : /-mobile\.mp4$/) : phone ? /-mobile\.mp4$/ : /night(-mobile)?\.mp4$/;
    const bad = vids.filter((v) => /^(hero|intro)-/.test(v) && !want.test(v));
    report(tag, bad.length ? 'FAIL' : 'PASS', `portada: variante del video adecuada (${compact ? `franja, ${Math.round(drawn)} px físicos` : phone ? 'teléfono horizontal' : 'tableta'})`, vids.join(', '));
  } else report(tag, 'WARN', 'portada: no se encontró <video> (¿movimiento reducido o sin video?)');
  await p.waitForFunction(() => window.__exp.getState().heroIntro === 'done', null, { timeout: 25000 }).catch(() => {});
  await p.waitForTimeout(1800);
  await shot('00-hero');

  const landing = flows.includes('landing');
  if (landing) {
    const acc = emptyAcc();
    merge(acc, await doAudit());

    // Puntos de las casas: dentro de la pantalla; primer toque muestra la tarjeta (no entra aún).
    const spots = await p.evaluate(() =>
      [...document.querySelectorAll('.street-spot')].map((b) => {
        const r = b.querySelector('.street-spot__dot').getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2, name: b.getAttribute('aria-label') };
      }),
    );
    if (spots.length) {
      const s = spots.find((q) => q.x > 12 && q.x < run.w - 12 && q.y > 70 && q.y < run.h - 12) ?? spots[0];
      const under = await p.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('.street-spot, .hero-panel, .topbar') ? document.elementFromPoint(x, y).closest('.street-spot, .hero-panel, .topbar').className.split(' ')[0] : 'none', s);
      report(tag, under === 'street-spot' ? 'PASS' : 'WARN', 'portada: el punto de la casa no queda tapado', `${s.name} @${Math.round(s.x)},${Math.round(s.y)} bajo: ${under}`);
      await p.touchscreen.tap(s.x, s.y);
      await p.waitForTimeout(500);
      const st = await p.evaluate(() => {
        const card = document.querySelector('.street-spot.is-active .street-spot__card');
        const r = card?.getBoundingClientRect();
        return { stage: window.__exp.getState().stage, cinema: window.__exp.getState().cinema.phase, card: r ? [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)] : null, vw: innerWidth };
      });
      const entered = st.stage !== 'showroom' || st.cinema !== 'idle';
      report(tag, !entered && st.card ? 'PASS' : 'FAIL', 'portada: el primer toque en un punto muestra su tarjeta (sin entrar)', JSON.stringify(st));
      if (st.card) report(tag, st.card[0] >= 4 && st.card[2] <= st.vw - 4 ? 'PASS' : 'FAIL', 'portada: la tarjeta del punto cabe en pantalla', JSON.stringify(st.card));
      await shot('01-spot-card');
      if (entered) {
        await p.waitForFunction(() => window.__exp.getState().stage !== 'showroom', null, { timeout: 30000 }).catch(() => {});
        await p.evaluate(() => window.__exp.getState().goShowroom());
        await p.waitForTimeout(2500);
      } else {
        // Toque fuera: se cierra la tarjeta.
        const away = await p.evaluate(() => {
          for (const [fx, fy] of [[0.5, 0.45], [0.15, 0.3], [0.85, 0.3], [0.5, 0.2], [0.1, 0.5], [0.9, 0.6], [0.7, 0.75], [0.1, 0.15]]) {
            const x = innerWidth * fx;
            const y = innerHeight * fy;
            const el = document.elementFromPoint(x, y);
            const near = [...document.querySelectorAll('.street-spot')].some((b) => {
              const r = b.getBoundingClientRect();
              return x > r.left - 70 && x < r.right + 70 && y > r.top - 70 && y < r.bottom + 70;
            });
            if (el && !near && !el.closest('button, a, .street-spot, header')) return [x, y];
          }
          return [innerWidth * 0.5, innerHeight * 0.45];
        });
        await p.touchscreen.tap(away[0], away[1]);
        await p.waitForTimeout(300);
      }
    }

    // Lista de modelos de la portada: filas tocables y dentro de la pantalla.
    const rows = await p.evaluate(() => [...document.querySelectorAll('.hero-row')].map((b) => { const r = b.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom), Math.round(r.height)]; }));
    report(tag, rows.length === 3 && rows.every((r) => r[2] >= 44) ? 'PASS' : 'FAIL', 'portada: lista de modelos tocable', JSON.stringify({ rows, vh: run.h }));
    // Portada compacta: las tres casas y sus puntos dentro de la franja y de la pantalla.
    if (!run.land && run.w <= 834) {
      const band = await p.evaluate(() => {
        const b = document.querySelector('.hero__media').getBoundingClientRect();
        const dots = [...document.querySelectorAll('.street-spot__dot')].map((d) => d.getBoundingClientRect());
        const t = document.querySelector('.hero-panel__title')?.getBoundingClientRect();
        return { top: b.top, bottom: b.bottom, dots: dots.map((r) => [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)]), titleTop: t?.top };
      });
      const inside = band.dots.length === 3 && band.dots.every(([x, y]) => x > 8 && x < run.w - 8 && y > band.top && y < band.bottom);
      report(tag, inside && band.titleTop >= band.bottom - 1 ? 'PASS' : 'FAIL', 'portada compacta: las 3 casas en la franja y el título debajo', JSON.stringify(band));
    }

    // Menú (hamburguesa)
    const burger = p.locator('.lnav__burger');
    if (await burger.isVisible()) {
      await tapOr(tag, burger, 'menú: abrir');
      await p.waitForTimeout(700);
      merge(acc, await doAudit('.lnav-sheet'));
      const sheet = await p.evaluate(() => {
        const s = document.querySelector('.lnav-sheet');
        const links = [...(s?.querySelectorAll('a') ?? [])].map((a) => a.getBoundingClientRect());
        return { open: !!s, fits: links.every((r) => r.top >= 0 && r.bottom <= innerHeight), scrollable: s ? s.scrollHeight > s.clientHeight + 1 : false, first: links[0]?.top, last: links.at(-1)?.bottom };
      });
      report(tag, sheet.open && sheet.fits ? 'PASS' : sheet.open && sheet.scrollable ? 'WARN' : 'FAIL', 'menú: hoja abierta con todos los enlaces visibles (o desplazable)', JSON.stringify(sheet));
      await shot('02-menu');
      await tapOr(tag, burger, 'menú: cerrar');
      await p.waitForTimeout(500);
    } else report(tag, 'PASS', 'menú: enlaces en línea (sin hamburguesa)');

    // Recorrido completo de la landing, auditando cada media pantalla.
    const total = await p.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < total; y += run.h * 0.5) {
      await jump(y);
      await p.waitForTimeout(140);
      merge(acc, await doAudit());
    }
    // Encabezado con scroll: fondo opaco y altura estable.
    await jump(run.h * 2);
    await p.waitForTimeout(400);
    const head = await p.evaluate(() => {
      const h = document.querySelector('.topbar');
      const r = h.getBoundingClientRect();
      return { bg: getComputedStyle(h).backgroundColor, h: Math.round(r.height), top: Math.round(r.top) };
    });
    report(tag, head.bg !== 'rgba(0, 0, 0, 0)' && head.top === 0 ? 'PASS' : 'FAIL', 'encabezado con scroll: fondo y posición', JSON.stringify(head));

    // Secciones: capturas
    for (const [n, s] of [['03-manifesto', '#residencial'], ['04-models', '#modelos'], ['06-plan', '#disponibilidad'], ['07-loc', '#ubicacion'], ['08-fin', '#financiamiento'], ['09-proc', '#proceso'], ['10-contact', '#contacto']]) {
      const exists = await p.evaluate((q) => !!document.querySelector(q), s);
      if (!exists) continue;
      await jump((await topOf(s)) + (n === '06-plan' ? run.h * 0.4 : 0));
      await p.waitForTimeout(n === '04-models' || n === '06-plan' ? 2200 : 700);
      await shot(n);
    }
    await jump(total);
    await p.waitForTimeout(700);
    await shot('11-footer');

    // Maqueta giratoria: deslizar vertical = scroll de página; horizontal = gira (sin mover la página).
    if (cdp) {
      await jump((await topOf('.models__stage')) - run.h * 0.2);
      await p.waitForTimeout(1500);
      const box = await p.evaluate(() => { const r = document.querySelector('.models__view').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, h: r.height }; });
      const y0 = await p.evaluate(() => window.scrollY);
      await swipe(cdp, box.x, box.y + box.h * 0.2, 0, -Math.min(200, box.h * 0.4));
      await p.waitForTimeout(500);
      const y1 = await p.evaluate(() => window.scrollY);
      report(tag, y1 - y0 > 60 ? 'PASS' : 'FAIL', 'maqueta: deslizar en vertical desplaza la página', `Δy=${Math.round(y1 - y0)}`);
      const box2 = await p.evaluate(() => { const r = document.querySelector('.models__view').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      const a0 = await p.evaluate(() => [document.querySelector('.models__hud-angle')?.textContent, window.scrollY]);
      await swipe(cdp, box2.x - 100, box2.y, 200, 0, 400);
      await p.waitForTimeout(900);
      const a1 = await p.evaluate(() => [document.querySelector('.models__hud-angle')?.textContent, window.scrollY]);
      report(tag, a0[0] !== a1[0] && Math.abs(a1[1] - a0[1]) < 8 ? 'PASS' : 'FAIL', 'maqueta: deslizar en horizontal la gira sin mover la página', JSON.stringify({ a0, a1 }));

      // Plano del residencial (fijo con scroll): deslizar lo atraviesa; tocar un lote muestra su ficha.
      const planTop = await topOf('#disponibilidad');
      await jump(planTop + run.h * 0.6);
      await p.waitForTimeout(2200);
      const ys0 = await p.evaluate(() => window.scrollY);
      await swipe(cdp, run.w / 2, run.h * 0.6, 0, -180);
      await p.waitForTimeout(400);
      const ys1 = await p.evaluate(() => window.scrollY);
      report(tag, ys1 - ys0 > 60 ? 'PASS' : 'FAIL', 'plano: deslizar en vertical sigue desplazando la página', `Δy=${Math.round(ys1 - ys0)}`);
      const lot = await p.evaluate(() => {
        const labels = [...document.querySelectorAll('.plan-label')].filter((l) => +getComputedStyle(l).opacity > 0.5).map((l) => l.getBoundingClientRect());
        const view = document.querySelector('.plan__view').getBoundingClientRect();
        return { labels: labels.map((r) => [r.left + r.width / 2, r.bottom + 6]), view: [view.width, view.height] };
      });
      // Busca un punto que caiga sobre un lote: recorre una rejilla en el centro del plano.
      for (let k = 0; k < 3; k++) {
        await jump((await topOf('#disponibilidad')) + run.h * 0.6);
        await p.waitForTimeout(900);
        if (await p.evaluate(() => Math.abs(document.querySelector('.plan__sticky').getBoundingClientRect().top) < 2)) break;
      }
      let tapped = null;
      const idle = await p.evaluate(() => document.querySelector('.plan-card .plan-card__id')?.textContent ?? null);
      for (let gy = 0.35; gy <= 0.75 && !tapped; gy += 0.08) {
        for (let gx = 0.2; gx <= 0.8 && !tapped; gx += 0.1) {
          const hit = await p.evaluate(([x, y]) => {
            const el = document.elementFromPoint(x, y);
            return el?.closest('.plan__view') ? true : false;
          }, [run.w * gx, run.h * gy]);
          if (!hit) continue;
          await p.touchscreen.tap(run.w * gx, run.h * gy);
          await p.waitForTimeout(250);
          const card = await p.evaluate(() => document.querySelector('.plan-card .plan-card__id')?.textContent ?? null);
          if (card && card !== idle) tapped = { rect: await p.evaluate(() => { const r = document.querySelector('.plan-card').getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom), innerHeight]; }), at: [Math.round(run.w * gx), Math.round(run.h * gy)], card, stage: await p.evaluate(() => window.__exp.getState().stage) };
        }
      }
      report(tag, tapped && tapped.stage === 'showroom' ? 'PASS' : 'FAIL', 'plano: tocar un lote muestra su ficha (sin entrar aún)', JSON.stringify({ tapped, labels: lot.labels.length }));
      const card = tapped?.rect ?? null;
      if (card) report(tag, card[1] <= card[2] && card[0] >= 0 ? 'PASS' : 'FAIL', 'plano: la ficha del lote cabe en pantalla', JSON.stringify(card));
      await shot('06b-plan-lot');

      // Deslizadores del financiamiento: arrastre táctil del pulgar.
      const rng = await p.evaluate(() => { const el = document.querySelector('#financiamiento input[type=range]'); el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return { x: r.left, w: r.width, y: r.top + r.height / 2, v: el.value, min: el.min, max: el.max, h: r.height }; });
      await p.waitForTimeout(500);
      const rr = await p.evaluate(() => { const r = document.querySelector('#financiamiento input[type=range]').getBoundingClientRect(); return { x: r.left, w: r.width, y: r.top + r.height / 2 }; });
      const frac = (rng.v - rng.min) / (rng.max - rng.min);
      const sx = rr.x + 10 + (rr.w - 20) * frac;
      const yb = await p.evaluate(() => window.scrollY);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: sx, y: rr.y }] });
      for (let i = 1; i <= 8; i++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: sx - i * 14, y: rr.y + i * 0.6 }] });
        await p.waitForTimeout(16);
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await p.waitForTimeout(300);
      const after = await p.evaluate(() => [document.querySelector('#financiamiento input[type=range]').value, window.scrollY]);
      report(tag, after[0] !== rng.v && Math.abs(after[1] - yb) < 4 ? 'PASS' : 'FAIL', 'financiamiento: el deslizador se arrastra con el dedo', JSON.stringify({ before: rng.v, after: after[0], dy: after[1] - yb, h: rng.h }));
    }

    // Formulario: enfocar un campo no debe esconderlo (el teclado se simula achicando la ventana).
    const inputBox = await p.evaluate(() => { const el = document.querySelector('#contacto input'); el.scrollIntoView({ block: 'center' }); return !!el; });
    if (inputBox) {
      await p.waitForTimeout(900);
      await tapOr(tag, p.locator('#contacto input').first(), 'contacto: primer campo');
      await p.waitForTimeout(400);
      const focus = await p.evaluate(() => document.activeElement?.tagName);
      report(tag, focus === 'INPUT' ? 'PASS' : 'FAIL', 'contacto: el campo recibe el foco al tocarlo', focus);
      await p.evaluate(() => document.activeElement?.blur());
    }

    flush(tag, 'landing', acc);
  }

  // ── Visor 3D ──
  if (flows.includes('viewer')) {
    // Desde la sección de modelos, para comprobar luego que se vuelve al mismo punto.
    await p.evaluate(() => document.querySelector('#modelos').scrollIntoView());
    await p.waitForTimeout(800);
    // Maquilishuat: dos plantas (navegador de plantas).
    const tab = p.locator('.mnames [role="tab"]').filter({ hasText: 'Maquilishuat' });
    if (await tab.count()) await tapOr(tag, tab.first(), 'modelos: pestaña Maquilishuat');
    await p.waitForTimeout(900);
    await p.evaluate(() => document.querySelector('.minfo__actions .btn-primary').scrollIntoView({ block: 'center' }));
    await p.waitForTimeout(400);
    const savedY = await p.evaluate(() => window.scrollY);
    await tapOr(tag, p.locator('.minfo__actions .btn-primary'), 'modelos: "Explorar en 3D"');
    await p.waitForFunction(() => window.__exp.getState().stage === 'space', null, { timeout: 30000 }).catch(() => {});
    await p.waitForFunction(() => window.__exp.getState().cinema.phase === 'idle' && window.__exp.getState().portal.phase === 'idle', null, { timeout: 45000 }).catch(() => {});
    await p.waitForTimeout(3500);
    const st = await p.evaluate(() => ({ stage: window.__exp.getState().stage, space: window.__exp.getState().space }));
    report(tag, st.stage === 'space' ? 'PASS' : 'FAIL', 'visor: tocar "Explorar en 3D" abre la maqueta', JSON.stringify(st));
    await shot('20-viewer');

    const layout = await p.evaluate(() => {
      const r = (s) => { const el = document.querySelector(s); if (!el) return null; const b = el.getBoundingClientRect(); return { t: Math.round(b.top), b: Math.round(b.bottom), l: Math.round(b.left), r: Math.round(b.right), h: Math.round(b.height) }; };
      return { vh: innerHeight, vw: innerWidth, panel: r('.space-panel'), tour: r('.room-tour'), floor: r('.floor-nav'), launcher: r('[aria-haspopup="dialog"]'), top: r('.topbar') };
    });
    const overlap = (a, b) => a && b && a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
    // Hoja inferior: fracción de pantalla tapada. Panel lateral: fracción del ancho.
    const side = layout.panel && layout.panel.t < layout.vh / 3;
    const coverage = !layout.panel ? 0 : side ? (layout.panel.r - layout.panel.l) / layout.vw : (layout.panel.h * (layout.panel.r - layout.panel.l)) / (layout.vh * layout.vw);
    report(tag, coverage < (side ? 0.5 : 0.34) ? 'PASS' : 'FAIL', `visor: el panel de la casa no tapa demasiado la maqueta (${side ? 'lateral' : 'hoja inferior'})`, `${Math.round(coverage * 100)}% ${JSON.stringify(layout.panel)}`);
    const clashes = [['panel', 'tour'], ['panel', 'floor'], ['tour', 'floor'], ['launcher', 'panel'], ['launcher', 'floor'], ['tour', 'top']].filter(([a, b]) => overlap(layout[a], layout[b]));
    report(tag, clashes.length ? 'FAIL' : 'PASS', 'visor: controles sin solaparse', clashes.map((c) => c.join('×')).join(', ') + ` ${JSON.stringify(layout)}`);
    const vacc = emptyAcc();
    merge(vacc, await doAudit());

    // Recorrido por espacios (RoomTour): siguiente.
    const next = p.locator('.room-tour__nav .room-tour__btn').nth(1);
    if (await next.count()) {
      await tapOr(tag, next, 'visor: botón "Espacio siguiente"');
      await p.waitForTimeout(1500);
      const room = await p.evaluate(() => window.__exp.getState().focusRoom);
      report(tag, room ? 'PASS' : 'FAIL', 'visor: el recorrido por espacios avanza', String(room));
      await shot('21-room');
      merge(vacc, await doAudit());
    }
    // Plantas
    const baja = p.locator('.floor-nav__btn').nth(1);
    if (await baja.count()) {
      await tapOr(tag, baja, 'visor: botón "Planta baja"');
      await p.waitForTimeout(1500);
      const lv = await p.evaluate(() => window.__exp.getState().level);
      report(tag, lv === 'baja' ? 'PASS' : 'FAIL', 'visor: el navegador de plantas cambia a planta baja', lv);
      await shot('22-floor-baja');
    }
    // Plano
    await tapOr(tag, p.locator('.view-seg__btn').nth(1), 'visor: botón "Plano"');
    await p.waitForTimeout(2500);
    const pst = await p.evaluate(() => window.__exp.getState().stage);
    report(tag, pst === 'plan' ? 'PASS' : 'FAIL', 'visor: modo plano', pst);
    await shot('23-plan');
    merge(vacc, await doAudit());
    // Medir: dos toques sobre la maqueta dejan una cota.
    await tapOr(tag, p.locator('.view-seg__btn').nth(2), 'visor: botón "Medir"');
    await p.waitForTimeout(2500);
    const free = await p.evaluate(() => {
      const panel = document.querySelector('.space-panel')?.getBoundingClientRect();
      const tour = document.querySelector('.room-tour')?.getBoundingClientRect();
      const tourTop = tour && tour.top < innerHeight / 2;
      let top = Math.max(tourTop ? tour.bottom : 80, 80);
      const sheet = panel && panel.top > innerHeight / 3;
      let bottom = sheet ? panel.top : innerHeight - 20;
      if (tour && !tourTop) bottom = Math.min(bottom, tour.top);
      const floor = document.querySelector('.floor-nav')?.getBoundingClientRect();
      // (En teléfonos las plantas son una píldora arriba, bajo el encabezado: acota por arriba.)
      if (floor && floor.top < innerHeight / 2) top = Math.max(top, floor.bottom + 8);
      else if (floor && floor.top > top && floor.top < bottom && floor.left < innerWidth / 3) bottom = Math.min(bottom, floor.top);
      const right = panel && !sheet ? panel.left : innerWidth;
      return { top, bottom, right };
    });
    const cy = (free.top + free.bottom) / 2;
    let dims = [];
    for (const fx of [0.3, 0.7, 0.4, 0.6, 0.5, 0.35, 0.65]) {
      const x = free.right * fx;
      const y = cy + (fx - 0.5) * 20;
      const what = await p.evaluate(([xx, yy]) => document.elementFromPoint(xx, yy)?.tagName, [x, y]);
      if (what === 'CANVAS') await p.touchscreen.tap(x, y);
      await p.waitForTimeout(450);
      dims = await p.evaluate(() => [...document.querySelectorAll('.dim-label.is-accent')].map((d) => d.textContent));
      if (dims.length) break;
    }
    report(tag, dims.length ? 'PASS' : 'WARN', 'visor: medir con dos toques deja una cota', `${JSON.stringify(dims)} libre=${JSON.stringify(free)}`);
    await shot('24-measure');
    await tapOr(tag, p.locator('.view-seg__btn').nth(0), 'visor: botón "Maqueta"');
    await p.waitForTimeout(800);

    // Gestos sobre el lienzo: arrastrar no debe desplazar la página (está bloqueada en el visor).
    if (cdp) {
      const az0 = await p.evaluate(() => [window.__controls?.azimuthAngle, window.scrollY]);
      await swipe(cdp, run.w * 0.3, cy, run.w * 0.35, 0, 400);
      await p.waitForTimeout(700);
      const az1 = await p.evaluate(() => [window.__controls?.azimuthAngle, window.scrollY]);
      report(tag, az0[0] !== az1[0] && az1[1] === az0[1] ? 'PASS' : 'WARN', 'visor: arrastrar con un dedo gira la maqueta', JSON.stringify({ az0, az1 }));
      const pinch0 = await p.evaluate(() => window.__controls?.distance);
      await cdp.send('Input.synthesizePinchGesture', { x: Math.round(free.right / 2), y: Math.round(cy), scaleFactor: 1.6, gestureSourceType: 'touch' }).catch(() => {});
      await p.waitForTimeout(900);
      const pinch1 = await p.evaluate(() => [window.__controls?.distance, window.visualViewport.scale]);
      report(tag, pinch1[1] === 1 ? 'PASS' : 'FAIL', 'visor: pellizcar no hace zoom a la página', JSON.stringify({ pinch0, pinch1 }));
      if (pinch1[1] !== 1) await cdp.send('Emulation.resetPageScaleFactor').catch(() => {});
      const pc = await p.evaluate(() => { const r = document.querySelector('.space-panel')?.getBoundingClientRect(); return r ? [r.left + r.width / 2, r.top + r.height / 2] : null; });
      if (pc) {
        await cdp.send('Input.synthesizePinchGesture', { x: Math.round(pc[0]), y: Math.round(pc[1]), scaleFactor: 1.6, gestureSourceType: 'touch' }).catch(() => {});
        await p.waitForTimeout(600);
        const sc = await p.evaluate(() => window.visualViewport.scale);
        report(tag, sc === 1 ? 'PASS' : 'FAIL', 'visor: pellizcar sobre el panel no agranda la interfaz', `scale=${sc}`);
        if (sc !== 1) await cdp.send('Emulation.resetPageScaleFactor').catch(() => {});
      }
    }

    // Asesor: abrir, enfocar el campo y simular el teclado (la ventana visual se achica).
    // En teléfonos el lanzador se oculta en el visor: se abre con "Cotizar con el asesor" del panel.
    // (En teléfonos la hoja de la casa va plegada: "Cotizar" y "Volver" están al expandirla.)
    const expandSheet = async () => {
      const grab = p.locator('.space-sheet__grab');
      if ((await grab.count()) && (await grab.getAttribute('aria-expanded')) !== 'true') {
        await tapOr(tag, grab, 'visor: expandir la hoja de la casa');
        await p.waitForTimeout(600);
        report(tag, (await grab.getAttribute('aria-expanded')) === 'true' ? 'PASS' : 'FAIL', 'visor: la hoja de la casa se expande (aria-expanded)');
      }
    };
    const launcher = p.locator('[aria-haspopup="dialog"]').first();
    if (await launcher.isVisible().catch(() => false)) await tapOr(tag, launcher, 'asesor: lanzador');
    else {
      await expandSheet();
      await tapOr(tag, p.locator('.space-panel .btn-primary'), 'asesor: "Cotizar con el asesor" del panel');
    }
    await p.waitForTimeout(900);
    await shot('25-advisor');
    const aacc = emptyAcc();
    merge(aacc, await doAudit('[role="dialog"]'));
    flush(tag, 'asesor', aacc);
    const ta = p.locator('[role="dialog"] textarea');
    if (await ta.count()) {
      await tapOr(tag, ta, 'asesor: campo de texto');
      await p.waitForTimeout(300);
      const kb = Math.round(run.h * (run.land ? 0.55 : 0.4));
      await p.setViewportSize({ width: run.w, height: run.h - kb });
      await p.waitForTimeout(600);
      const comp = await p.evaluate(() => {
        const t = document.querySelector('[role="dialog"] textarea').getBoundingClientRect();
        const hd = document.querySelector('[role="dialog"] header')?.getBoundingClientRect();
        return { inputBottom: Math.round(t.bottom), header: hd ? Math.round(hd.top) : null, vh: innerHeight, focused: document.activeElement?.tagName };
      });
      report(tag, comp.inputBottom <= comp.vh && comp.header >= 0 ? 'PASS' : 'FAIL', 'asesor: con el teclado abierto el campo y el encabezado siguen visibles', JSON.stringify(comp));
      await shot('26-advisor-keyboard');
      await p.setViewportSize({ width: run.w, height: run.h });
      await p.waitForTimeout(300);
    }
    await tapOr(tag, p.locator('[role="dialog"] header button').last(), 'asesor: cerrar');
    await p.waitForTimeout(500);
    flush(tag, 'visor', vacc);

    // Volver a los modelos: misma posición de scroll en la landing.
    await expandSheet();
    await tapOr(tag, p.locator('.space-panel > .btn-primary + button, .space-sheet__back'), 'visor: "Volver a los modelos"');
    await p.waitForFunction(() => window.__exp.getState().stage === 'showroom', null, { timeout: 20000 }).catch(() => {});
    await p.waitForTimeout(2500);
    const backY = await p.evaluate(() => window.scrollY);
    report(tag, Math.abs(backY - savedY) < 40 ? 'PASS' : 'FAIL', 'visor: "Volver a los modelos" restaura el scroll de la landing', `antes ${Math.round(savedY)} · después ${Math.round(backY)}`);
    await shot('27-back');
  }

  // ── Rendimiento: tiempos de cuadro al pasar por las escenas 3D con la CPU 4× más lenta ──
  if (flows.includes('perf') && cdp) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const range = await p.evaluate(() => {
      const top = (s) => document.querySelector(s).getBoundingClientRect().top + window.scrollY;
      return { from: top('#modelos') - innerHeight, to: top('#disponibilidad') + document.querySelector('#disponibilidad').offsetHeight };
    });
    await jump(range.from);
    await p.waitForTimeout(2500);
    const r = await p.evaluate(({ from, to }) => new Promise((resolve) => {
      const rows = [];
      let last = performance.now();
      const steps = 240;
      let i = 0;
      const tick = (now) => {
        rows.push(now - last);
        last = now;
        window.scrollTo(0, from + ((to - from) * i) / steps);
        if (++i <= steps) requestAnimationFrame(tick);
        else {
          const t = rows.slice(3).sort((a, b) => a - b);
          const pct = (q) => +t[Math.floor(t.length * q)].toFixed(1);
          resolve({ fps: +(1000 / (t.reduce((a, b) => a + b, 0) / t.length)).toFixed(1), p50: pct(0.5), p95: pct(0.95), over50: t.filter((x) => x > 50).length });
        }
      };
      requestAnimationFrame(tick);
    }), range);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    report(tag, 'INFO', 'rendimiento (CPU 4×, SwiftShader): modelos → plano', JSON.stringify(r));
  }

  const errs = [...new Set(errors)];
  report(tag, errs.length ? 'FAIL' : 'PASS', 'sin errores de consola', errs.slice(0, 5).join(' | '));
  await ctx.close();
}

await browser.close();
console.log(`\n${results.join('\n')}`);
const total = results.filter((r) => !r.startsWith('INFO')).length;
console.log(`\n${total - fails - warns} PASS · ${warns} WARN · ${fails} FAIL  (capturas en ${out})`);
process.exit(fails || (strict && warns) ? 1 : 0);
