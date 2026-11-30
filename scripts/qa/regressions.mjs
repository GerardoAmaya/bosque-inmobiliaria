// Regresiones del flujo Bosque Alto: entrada cinematográfica desde la calle (con o sin video
// del vuelo), portal (mismo modelo, doble click, salida a mitad), casas vendidas, y en cada
// modelo los botones de espacios enfocan la cámara. Idiomas: /en en inglés, "/" redirige según
// Accept-Language o la cookie, y el selector ES/EN cambia el idioma sin perder el estado del visor.
// Uso: node scripts/qa/regressions.mjs [url]   (por defecto http://localhost:3000/es)
import { chromium } from 'playwright-core';

// El sitio vive bajo /es y /en ("/" redirige): las pruebas de flujo corren en español.
const url = process.argv[2] ?? 'http://localhost:3000/es';
const origin = new URL(url).origin;
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const results = [];
const check = (name, ok, detail = '') => results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
const exp = (fn, arg) => page.evaluate(fn, arg);
const veil = () => page.evaluate(() => {
  const el = document.querySelector('.portal-veil');
  return { phase: window.__exp.getState().portal.phase, visibility: el ? getComputedStyle(el).visibility : 'none' };
});
const idle = () => {
  const s = window.__exp.getState();
  return s.portal.phase === 'idle' && s.cinema.phase === 'idle';
};
// Click en el punto de una casa de la portada (por DOM: el texto de la portada puede taparlo).
const clickSpot = (name) => page.getByRole('button', { name: `Entrar al modelo ${name}` }).evaluate((b) => b.click());
const settle = async () => {
  await page.waitForFunction(idle, null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(400);
};

await page.goto(url);
await page.waitForFunction(() => !!window.__exp, null, { timeout: 120000 });
// El aviso de errores de Next en desarrollo (de otras partes en obra) no debe tapar los clicks.
await page.addStyleTag({ content: 'nextjs-portal { display: none !important; }' });
await page.waitForTimeout(5000);

// 0a. Intro de la portada (una vez por sesión; sin video, entrada CSS): termina y deja la calle en reposo.
await page.waitForFunction(() => window.__exp.getState().heroIntro === 'done', null, { timeout: 20000 }).catch(() => {});
// El video del intro se desvanece y se retira ~0.6 s después de marcar 'done'.
await page.waitForTimeout(1200);
const intro = await exp(() => ({ heroIntro: window.__exp.getState().heroIntro, leftover: !!document.querySelector('.street-hero__intro') }));
check('el intro de la portada termina (o se reemplaza por la entrada CSS)', intro.heroIntro === 'done' && !intro.leftover, JSON.stringify(intro));
await page.waitForTimeout(1500);

// 0. Portada: puntos interactivos sobre las 3 casas modelo.
const spots = await page.locator('.street-spot').count();
check('portada muestra los 3 puntos de casas modelo', spots === 3, `${spots}`);

// 0b. Los puntos siguen a las casas del video (si ya existen el video y su recorrido).
const tracked = await page.evaluate(async () => {
  const time = window.__exp.getState().timeOfDay === 'day' ? 'day' : 'night';
  const json = await fetch(`/renders/street-hero-${time}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const video = document.querySelector('.street-hero__frame.is-on video');
  if (!json || !video || video.paused) return null;
  const btn = document.querySelectorAll('.street-spot')[1];
  const a = btn.style.left;
  await new Promise((r) => setTimeout(r, 1500));
  return { a, b: btn.style.left, t: video.currentTime };
});
if (tracked) check('los puntos siguen a las casas del video', tracked.a !== tracked.b, JSON.stringify(tracked));
else console.log('(sin video de portada o sin recorrido por cuadro: se usan los puntos de la foto fija)');

// 1. Click en un punto: entrada cinematográfica, sin iris. Con el video del vuelo, el velo lo
//    reproduce y queda en su último cuadro hasta que la maqueta esté lista; sin video, la portada
//    se acerca suave y se funde. En ambos casos el portal no se usa.
const clipExists = await page.evaluate(async () => {
  const time = window.__exp.getState().timeOfDay === 'day' ? 'day' : 'night';
  const r = await fetch(`/renders/video/house-ceiba-${time}.mp4`, { method: 'HEAD' }).catch(() => null);
  return !!r?.ok;
});
await page.evaluate(() => {
  window.__phases = { portal: new Set(), cinema: [] };
  window.__exp.subscribe((s) => {
    window.__phases.portal.add(s.portal.phase);
    const c = window.__phases.cinema;
    if (c[c.length - 1] !== s.cinema.phase) c.push(s.cinema.phase);
  });
});
const t0 = Date.now();
await clickSpot('Ceiba');
await page.waitForFunction(() => window.__exp.getState().cinema.phase !== 'idle', null, { timeout: 5000 }).catch(() => {});
const veilVideo = await page.evaluate(() => {
  const v = document.querySelector('.cine-veil__video');
  // (Bajado entero, el video toma su fuente de memoria (blob:): el nombre va en data-clip.)
  return v ? { src: (v.dataset.clip || v.currentSrc.split('/').pop()), paused: v.paused } : null;
});
await page.waitForFunction(() => window.__exp.getState().cinema.phase === 'revealing', null, { timeout: 30000 }).catch(() => {});
const revealAt = Date.now() - t0;
const topDown = await exp(() => {
  const c = window.__controls;
  return { polar: c.polarAngle, ready: window.__exp.getState().spaceReady };
});
await settle();
let st = await exp(() => ({ stage: window.__exp.getState().stage, space: window.__exp.getState().space }));
const phases = await exp(() => ({ portal: [...window.__phases.portal], cinema: window.__phases.cinema }));
check(
  `click en la casa entra con transición cinematográfica (${clipExists ? 'con video del vuelo' : 'sin video: acercamiento suave'})`,
  st.stage === 'space' && st.space === 'ceiba',
  JSON.stringify({ ...st, revealAt }),
);
check('la entrada cinematográfica no usa el iris del portal', phases.portal.every((p) => p === 'idle'), JSON.stringify(phases));
check('fases del velo: playing → covered → revealing → idle', phases.cinema.join(',') === 'playing,covered,revealing,idle', phases.cinema.join(','));
if (clipExists) check('el velo reproduce el video del vuelo a la casa', veilVideo?.src?.startsWith('house-ceiba-'), JSON.stringify(veilVideo));
check('la maqueta arranca cenital (relevo del último cuadro)', topDown.polar < 0.15 && topDown.ready, JSON.stringify(topDown));
await page.waitForTimeout(2500);
const iso = await exp(() => window.__controls.polarAngle);
check('luego baja a la vista 3/4', iso > 0.6, iso.toFixed(2));
const veilState = await page.evaluate(() => {
  const el = document.querySelector('.cine-veil');
  return el ? { phase: el.dataset.phase, visibility: getComputedStyle(el).visibility, pe: el.style.pointerEvents } : null;
});
check('el velo termina oculto y sin bloquear clicks', veilState?.phase === 'idle' && veilState.pe === 'none', JSON.stringify(veilState));

// 1b. Volver a la portada (← Modelos): reaparece la calle y el video sigue.
await page.getByRole('button', { name: '← Modelos' }).click({ timeout: 5000 }).catch(() => exp(() => window.__exp.getState().goShowroom()));
await settle();
await page.waitForTimeout(1500);
const back = await page.evaluate(() => {
  const v = document.querySelector('.street-hero__frame.is-on video');
  // Solo cuenta si el video existe (sin él, la portada muestra la foto fija).
  const ok = v && !v.error && v.readyState >= 2;
  return { stage: window.__exp.getState().stage, spots: document.querySelectorAll('.street-spot[data-placed]').length, video: ok ? { paused: v.paused, t: v.currentTime } : null };
});
check('volver muestra la portada con sus puntos', back.stage === 'showroom' && back.spots === 3, JSON.stringify(back));
if (back.video) check('al volver el video de la portada sigue reproduciéndose', !back.video.paused, JSON.stringify(back.video));

// 1c. Un segundo click mientras dura la entrada no apila transiciones.
await clickSpot('Olivo');
await page.waitForTimeout(150);
await exp(() => window.__exp.getState().openModel('maquilishuat'));
await clickSpot('Maquilishuat').catch(() => {});
await settle();
st = await exp(() => ({ stage: window.__exp.getState().stage, space: window.__exp.getState().space, portal: window.__exp.getState().portal.phase }));
check('clicks durante la entrada no apilan transiciones', st.stage === 'space' && st.space === 'olivo' && st.portal === 'idle', JSON.stringify(st));
await exp(() => window.__exp.getState().openModel('ceiba'));
await settle();

// 2. Abrir el mismo modelo otra vez (p. ej. desde el asesor) no deja el portal cubierto.
await exp(() => window.__exp.getState().openModel('ceiba'));
await page.waitForTimeout(4000);
let v = await veil();
check('mismo modelo reabre el portal', v.phase === 'idle' && v.visibility === 'hidden', JSON.stringify(v));

// 3. Doble apertura a 250 ms: una sola transición, sin velo pegado.
await exp(() => window.__exp.getState().goShowroom());
await settle();
await exp(() => {
  const s = window.__exp.getState();
  s.openModel('olivo');
  setTimeout(() => s.openModel('olivo'), 250);
});
await page.waitForTimeout(5000);
v = await veil();
check('doble click no deja el velo pegado', v.phase === 'idle' && v.visibility === 'hidden', JSON.stringify(v));

// 4. Volver a la portada a mitad de la transición se ignora.
await exp(() => window.__exp.getState().goShowroom());
await settle();
await exp(() => {
  const s = window.__exp.getState();
  s.openModel('maquilishuat');
  setTimeout(() => s.goShowroom(), 300);
});
await page.waitForTimeout(5000);
st = await exp(() => window.__exp.getState().stage);
v = await veil();
check('volver a la portada durante el portal se ignora', st === 'space' && v.visibility === 'hidden', `stage=${st} ${JSON.stringify(v)}`);

// 5. Una casa vendida no se abre (desde el asesor).
await exp(() => window.__exp.getState().goShowroom());
await settle();
const soldId = await exp(() => window.__units.find((u) => u.status === 'sold')?.id);
await exp((id) => window.__exp.getState().openUnit(id), soldId);
await page.waitForTimeout(1500);
st = await exp(() => ({ stage: window.__exp.getState().stage, phase: window.__exp.getState().portal.phase }));
check('casa vendida no se abre', st.stage === 'showroom' && st.phase === 'idle', `${soldId} ${JSON.stringify(st)}`);

// 6. Cada modelo: el recorrido (‹ ›) enfoca la cámara en cada espacio y "Toda la casa" vuelve.
//    En la casa de dos plantas recorre los espacios de la planta activa (la alta, al entrar).
for (const model of ['olivo', 'ceiba', 'maquilishuat']) {
  await exp((m) => window.__exp.getState().openModel(m), model);
  await settle();
  await page.waitForTimeout(1500);
  const tour = page.getByRole('navigation', { name: 'Recorrido por espacios' });
  const total = Number((await tour.textContent()).match(/(\d+) espacios/)?.[1] ?? 0);
  const misses = [];
  const seen = new Set();
  for (let i = 0; i < total; i++) {
    const before = await exp(() => window.__controls.camera.position.toArray());
    await tour.getByRole('button', { name: 'Espacio siguiente' }).click();
    await page.waitForTimeout(1100);
    const after = await exp(() => window.__controls.camera.position.toArray());
    const focus = await exp(() => window.__exp.getState().focusRoom);
    const moved = Math.hypot(after[0] - before[0], after[1] - before[1], after[2] - before[2]);
    if (!focus || seen.has(focus) || moved < 0.3) misses.push(`${focus}(${moved.toFixed(1)}m)`);
    seen.add(focus);
  }
  check(`${model}: cada espacio del recorrido enfoca la cámara (${total})`, total > 0 && misses.length === 0, misses.join(', '));
  await tour.getByRole('button', { name: 'Ver toda la casa', exact: true }).click();
  await page.waitForTimeout(600);
  const focus = await exp(() => window.__exp.getState().focusRoom);
  check(`${model}: "Toda la casa" vuelve a la vista completa`, focus === null, String(focus));
  await exp(() => window.__exp.getState().goShowroom());
  await settle();
}

// 7. Casa de dos plantas (Maquilishuat): entra con la casa armada ("Planta alta"); el ascensor
//    (o AvPág) levanta la planta alta y deja ver la baja; un cuarto de la otra planta cambia de
//    planta primero; el plano 2D muestra las dos lado a lado y al salir vuelve a la planta activa.
await exp(() => window.__exp.getState().openModel('maquilishuat'));
await settle();
await page.waitForTimeout(2000);
const target = () => exp(() => ({ x: +window.__controls._target.x.toFixed(1), y: +window.__controls._target.y.toFixed(1) }));
const floorState = () =>
  exp(() => ({
    level: window.__exp.getState().level,
    nav: document.querySelectorAll('.floor-nav [role="radio"]').length,
    on: document.querySelector('.floor-nav [aria-checked="true"]')?.textContent ?? null,
    labels: document.querySelectorAll('.level-label').length,
    dots: document.querySelectorAll('.room-dot').length,
  }));
let fs = await floorState();
let tg = await target();
check('dos plantas: entra con la casa armada en "Planta alta" y el ascensor', fs.level === 'alta' && fs.nav === 2 && fs.on?.includes('Planta alta') && fs.labels === 0 && fs.dots === 8 && tg.y > 2, JSON.stringify({ ...fs, ...tg }));
await page.keyboard.press('PageDown');
await page.waitForTimeout(2200);
fs = await floorState();
tg = await target();
check('dos plantas: AvPág levanta la planta alta y muestra la baja', fs.level === 'baja' && fs.on?.includes('Planta baja') && fs.dots === 6 && tg.y < 2.2, JSON.stringify({ ...fs, ...tg }));
await exp(() => window.__exp.getState().setFocusRoom('Suite principal'));
await page.waitForTimeout(2200);
fs = await floorState();
tg = await target();
check('dos plantas: un cuarto de arriba vuelve a la planta alta y vuela a él', fs.level === 'alta' && tg.y > 2.5, JSON.stringify({ ...fs, ...tg }));
await page.getByRole('radio', { name: /Planta baja/ }).click();
await page.waitForTimeout(2200);
await exp(() => window.__exp.getState().setStage('plan'));
await page.waitForTimeout(2500);
fs = await floorState();
const plan = await exp(() => ({ rooms: document.querySelectorAll('.room-plan-label').length, dims: document.querySelectorAll('.dim-label').length }));
check('dos plantas: el plano 2D muestra ambas plantas lado a lado con sus cotas', fs.labels === 2 && fs.nav === 0 && plan.rooms === 14 && plan.dims === 4, JSON.stringify({ ...fs, ...plan }));
await exp(() => window.__exp.getState().setStage('space'));
await page.waitForTimeout(2200);
fs = await floorState();
check('dos plantas: al salir del plano vuelve a la planta activa', fs.level === 'baja' && fs.dots === 6 && fs.nav === 2, JSON.stringify(fs));
await page.keyboard.press('PageUp');
await page.waitForTimeout(1600);
fs = await floorState();
check('dos plantas: RePág vuelve a la planta alta', fs.level === 'alta' && fs.dots === 8, JSON.stringify(fs));
await exp(() => window.__exp.getState().goShowroom());
await settle();

// 8. Idiomas. "/" redirige con Accept-Language (sin cookie) y respeta la cookie NEXT_LOCALE.
const redirectOf = async (headers) => (await fetch(`${origin}/`, { redirect: 'manual', headers })).headers.get('location') ?? '';
const rEn = await redirectOf({ 'accept-language': 'en-US,en;q=0.9' });
const rEs = await redirectOf({ 'accept-language': 'fr-FR,fr;q=0.9' });
const rCookie = await redirectOf({ 'accept-language': 'en-US,en;q=0.9', cookie: 'NEXT_LOCALE=es' });
check('"/" redirige: Accept-Language en → /en, sin coincidencia → /es, cookie es → /es', rEn.endsWith('/en') && rEs.endsWith('/es') && rCookie.endsWith('/es'), JSON.stringify({ rEn, rEs, rCookie }));

// 9. El selector ES/EN dentro del visor 3D: cambia el idioma en el cliente sin recargar, sin volver
//    a montar los lienzos WebGL y sin perder etapa, modelo, planta ni espacio enfocado.
await exp(() => window.__exp.getState().openModel('maquilishuat'));
await settle();
await page.waitForTimeout(1500);
await exp(() => window.__exp.getState().setLevel('baja'));
await page.waitForTimeout(800);
await exp(() => window.__exp.getState().setFocusRoom('Sala'));
await page.waitForTimeout(1200);
const snap = () =>
  exp(() => {
    const s = window.__exp.getState();
    return { stage: s.stage, space: s.space, level: s.level, focusRoom: s.focusRoom, heroIntro: s.heroIntro, visit: s.visit };
  });
const before = await snap();
await exp(() => {
  window.__noReload = true;
  document.querySelectorAll('canvas').forEach((c, i) => (c.dataset.qaMark = String(i)));
});
await page.locator('.topbar .lswitch__opt[hreflang="en"]').click();
await page.waitForTimeout(1200);
const afterEn = await snap();
const enView = await exp(() => ({
  path: location.pathname,
  lang: document.documentElement.lang,
  noReload: window.__noReload === true,
  canvases: document.querySelectorAll('canvas').length,
  marked: document.querySelectorAll('canvas[data-qa-mark]').length,
  tour: document.querySelector('.room-tour')?.getAttribute('aria-label'),
  room: document.querySelector('.room-tour__name')?.textContent,
  floor: document.querySelector('.floor-nav [aria-checked="true"]')?.textContent,
  title: document.title,
}));
check(
  'ES→EN en el visor: misma etapa, modelo, planta y espacio enfocado',
  JSON.stringify(before) === JSON.stringify(afterEn),
  JSON.stringify({ before, afterEn }),
);
check(
  'ES→EN en el visor: sin recarga ni lienzos WebGL nuevos; URL, <html lang> y textos en inglés',
  enView.path === '/en' && enView.lang === 'en' && enView.noReload && enView.canvases > 0 && enView.marked === enView.canvases && enView.tour === 'Room-by-room tour' && enView.room === 'Living room' && enView.floor?.includes('Ground floor') && enView.title.includes('Homes in Santa Tecla'),
  JSON.stringify(enView),
);
await page.locator('.topbar .lswitch__opt[hreflang="es"]').click();
await page.waitForTimeout(1000);
const backEs = await exp(() => ({ path: location.pathname, lang: document.documentElement.lang, room: document.querySelector('.room-tour__name')?.textContent, marked: document.querySelectorAll('canvas[data-qa-mark]').length }));
const afterEs = await snap();
check('EN→ES vuelve al español con el mismo estado', backEs.path === '/es' && backEs.lang === 'es' && backEs.room === 'Sala' && JSON.stringify(before) === JSON.stringify(afterEs), JSON.stringify({ ...backEs, afterEs }));
await exp(() => window.__exp.getState().goShowroom());
await settle();

// 10. /en renderiza en inglés desde el servidor (HTML inicial) y en la página.
const enHtml = await (await fetch(`${origin}/en`)).text();
check('/en: HTML del servidor en inglés con <html lang="en"> y hreflang', enHtml.includes('<html lang="en"') && enHtml.includes('Your home, before') && enHtml.includes('hrefLang="es"'), '');
const enPage = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await enPage.goto(`${origin}/en`);
await enPage.waitForTimeout(3000);
const enText = await enPage.evaluate(() => ({
  h1: document.querySelector('#hero-title')?.getAttribute('aria-label'),
  spot: document.querySelector('.street-spot')?.getAttribute('aria-label'),
  launcher: [...document.querySelectorAll('button')].some((b) => b.textContent?.trim() === 'AI advisor'),
  spanish: /Elige un modelo|Agendar visita|Disponibilidad|Financiamiento/.test(document.body.innerText),
}));
check('/en: portada, puntos de la calle y asesor en inglés (sin textos en español)', enText.h1 === 'Your home, before it even exists.' && enText.spot?.startsWith('Step inside the') && enText.launcher && !enText.spanish, JSON.stringify(enText));
await enPage.close();

check('sin errores de página', errors.length === 0, errors.slice(0, 2).join(' | '));
console.log(results.join('\n'));
await browser.close();
