// Videos del vuelo a cada casa (house-<modelo>-<hora>.mp4, ver scripts/render/encode.mjs).
// Un solo <video> por clip, compartido: la portada lo precarga al pasar el cursor sobre la casa y
// el velo cinematográfico (CinematicVeil) reproduce ese mismo elemento, ya con datos en caché.
import type { ModelId } from '@/lib/inventory';
import type { RenderTime } from '@/lib/store';

type Status = 'loading' | 'ok' | 'missing';

interface Entry {
  el: HTMLVideoElement;
  status: Status;
  /**
   * Descarga completa del vuelo (al tocar o pasar el cursor por la casa). preload="auto" no basta:
   * Chrome deja de descargar tras unos cuadros (y aun así informa HAVE_ENOUGH_DATA), y el vuelo
   * se trababa la primera vez en redes lentas. Se baja entero con fetch y el video lo toma de la
   * memoria (blob): reproducción sin pausas garantizada y avance medible.
   */
  full: 'none' | 'loading' | 'done' | 'failed';
  progress: number;
}

const pool = new Map<string, Entry>();
// Solo en desarrollo: los scripts de QA inspeccionan la descarga de los clips.
if (typeof window !== 'undefined' && process.env.NODE_ENV !== 'production') (window as unknown as { __clips: typeof pool }).__clips = pool;

/** Nombre base del vuelo a una casa (las variantes se eligen con videoSources). */
export const houseClip = (model: ModelId, time: RenderTime) => `house-${model}-${time}`;

/**
 * Portada compacta (teléfonos y tabletas pequeñas en vertical): la calle es una franja 4:3 de
 * ancho completo bajo el encabezado, no un fondo a pantalla completa (StreetHero, landing.css).
 * El video 16:9 se recorta solo a los lados: se ve el 75 % de su ancho.
 */
export const COMPACT_HERO = '(orientation: portrait) and (max-width: 834px)';
export const BAND_ASPECT = 4 / 3;
const VIDEO_ASPECT = 16 / 9;
/** Ancho del video (px físicos) a partir del cual la variante -mobile (960 px) se ve borrosa. */
const MOBILE_MAX_PX = 1100;

/**
 * Variantes de cada video (scripts/render/encode.mjs): -2560 (pantallas grandes de alta densidad),
 * la base (1600/1920 px) y -mobile (960 px). Se prueban en orden: si una no existe, la siguiente.
 */
type Tier = '-2560' | '' | '-mobile' | '-portrait';
const HERO = /^(intro|hero)-/;
const HOUSE = /^house-/;
function tiers(base: string): Tier[] {
  if (typeof window === 'undefined') return [''];
  const dpr = window.devicePixelRatio || 1;
  // Vuelo a una casa en teléfonos y tabletas chicas en vertical: el clip vertical (1080×1920).
  // Un 16:9 a pantalla completa en un 9:19.5 se recortaba y se ampliaba 4–5×. Si no existe, los
  // horizontales de siempre.
  if (HOUSE.test(base) && window.matchMedia(COMPACT_HERO).matches) {
    // Red lenta o ahorro de datos: el vertical pesa 4–5 MB; el -mobile (~1 MB) llega a tiempo.
    const net = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (net?.saveData || /(^|-)(2g|3g)$/.test(net?.effectiveType ?? '')) return ['-mobile', '-portrait', ''];
    return window.innerWidth < 640 ? ['-portrait', '-mobile', ''] : ['-portrait', '', '-mobile'];
  }
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  // Portada compacta: el video se dibuja a (ancho de la franja / 0.75) × DPR píxeles físicos
  // (360 px @3 → 1440 px). Con la variante de 960 px se veía borrosa: la base si hace falta.
  if (HERO.test(base) && window.matchMedia(COMPACT_HERO).matches) {
    const drawn = (window.innerWidth / (BAND_ASPECT / VIDEO_ASPECT)) * dpr;
    // (Red lenta: la variante liviana, aunque se vea algo más blanda.)
    const slow = /(^|-)(2g|3g)$/.test((conn as { effectiveType?: string } | undefined)?.effectiveType ?? '');
    return conn?.saveData || slow || drawn <= MOBILE_MAX_PX ? ['-mobile', ''] : ['', '-mobile'];
  }
  // Teléfonos, también en horizontal (852×393 @3 mediría 2556 px físicos y bajaría el 2560).
  if (window.matchMedia('(max-width: 767px), (max-height: 500px) and (pointer: coarse)').matches) return ['-mobile', ''];
  const physical = window.screen.width * dpr;
  // Tabletas (puntero táctil): nunca la variante 2560 (pesa el doble y no se aprecia).
  const touch = window.matchMedia('(pointer: coarse)').matches;
  return physical >= 2200 && !conn?.saveData && !touch ? ['-2560', '', '-mobile'] : ['', '-mobile'];
}
/** Solo la portada (intro y bucle, a pantalla completa) tiene versión 2560; los vuelos llegan a 1920. */
const HAS_2560 = HERO;
export const videoUrls = (base: string) =>
  tiers(base)
    .filter((t) => t !== '-2560' || HAS_2560.test(base))
    .map((t) => `/renders/video/${base}${t}.mp4`);

/**
 * Asigna al <video> la mejor variante y, si falla (no existe), la siguiente. `onAllFailed` cuando
 * ninguna sirve. Devuelve una función para dejar de escuchar.
 */
export function videoSources(el: HTMLVideoElement, base: string, onAllFailed?: () => void) {
  const urls = videoUrls(base);
  let i = 0;
  const next = () => {
    if (i >= urls.length) {
      el.removeEventListener('error', next);
      onAllFailed?.();
      return;
    }
    el.src = urls[i++];
  };
  el.addEventListener('error', next);
  next();
  return () => el.removeEventListener('error', next);
}

/**
 * Crea (o reutiliza) el <video> de un clip. `metadata` solo confirma que existe; `auto` descarga
 * lo necesario para reproducirlo sin espera.
 */
export function preloadClip(src: string, level: 'metadata' | 'auto' = 'auto'): HTMLVideoElement {
  // (src: nombre base del clip, ver houseClip.)
  let e = pool.get(src);
  if (!e) {
    const el = document.createElement('video');
    el.muted = true;
    el.defaultMuted = true;
    el.playsInline = true;
    el.setAttribute('playsinline', '');
    el.setAttribute('aria-hidden', 'true');
    el.disablePictureInPicture = true;
    el.preload = level;
    el.className = 'cine-veil__video';
    el.dataset.clip = src;
    const entry: Entry = { el, status: 'loading', full: 'none', progress: 0 };
    el.addEventListener('loadedmetadata', () => (entry.status = 'ok'));
    videoSources(el, src, () => (entry.status = 'missing'));
    pool.set(src, entry);
    e = entry;
  } else if (level === 'auto' && e.el.preload !== 'auto') {
    e.el.preload = 'auto';
  }
  if (level === 'auto') void downloadFull(e);
  return e.el;
}

/** Baja el clip entero (la variante que el video ya eligió) y lo pasa al video desde memoria. */
async function downloadFull(e: Entry) {
  if (e.full !== 'none' && e.full !== 'failed') return;
  e.full = 'loading';
  try {
    // La variante elegida se conoce cuando el video leyó sus metadatos.
    if (e.status === 'loading') await new Promise<void>((r) => {
      const done = () => r();
      e.el.addEventListener('loadedmetadata', done, { once: true });
      e.el.addEventListener('error', () => window.setTimeout(() => e.status !== 'loading' && done(), 0));
      window.setTimeout(done, 15000);
    });
    const url = e.el.currentSrc;
    if (e.status !== 'ok' || !url || url.startsWith('blob:')) throw new Error('sin clip');
    const res = await fetch(url);
    if (!res.ok || !res.body) throw new Error(String(res.status));
    const total = Number(res.headers.get('content-length')) || 0;
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      got += value.length;
      if (total) e.progress = Math.min(0.99, got / total);
    }
    const blob = new Blob(chunks as BlobPart[], { type: res.headers.get('content-type') || 'video/mp4' });
    // Si el video ya se está reproduciendo (el velo lo usa), no se le cambia la fuente a mitad.
    if (e.el.paused && e.el.currentTime === 0) {
      const ready = new Promise<void>((r) => {
        e.el.addEventListener('loadeddata', () => r(), { once: true });
        window.setTimeout(r, 3000);
      });
      e.el.src = URL.createObjectURL(blob);
      e.el.load();
      await ready;
    }
    e.progress = 1;
    e.full = 'done';
  } catch {
    e.full = 'failed';
  }
}

export const clipOk = (src: string) => pool.get(src)?.status === 'ok';
export const clipMissing = (src: string) => pool.get(src)?.status === 'missing';

/** Fracción del clip ya descargada desde el inicio (0…1). */
function bufferedFrac(el: HTMLVideoElement) {
  if (!Number.isFinite(el.duration) || el.duration <= 0) return 0;
  const b = el.buffered;
  for (let i = 0; i < b.length; i++) if (b.start(i) <= 0.1) return Math.min(1, b.end(i) / el.duration);
  return 0;
}

/** ¿Se puede reproducir de corrido, sin pausas? */
export function clipReadyToPlay(src: string) {
  const e = pool.get(src);
  // (readyState no sirve: Chrome dice HAVE_ENOUGH_DATA con 0.3 s en memoria y la descarga pausada.)
  return !!e && e.status === 'ok' && (e.full === 'done' || bufferedFrac(e.el) >= 0.999);
}

/**
 * Espera a que el clip se pueda reproducir de corrido (canplaythrough o descargado casi todo),
 * informando el avance (0…1). Se resuelve en false si no existe o si tarda más de `timeoutMs`.
 * `cancel()` lo abandona sin resolver.
 */
export function waitForClip(src: string, onProgress: (p: number) => void, timeoutMs = 4000) {
  const el = preloadClip(src, 'auto');
  let done = false;
  let finish: (ok: boolean) => void = () => {};
  const promise = new Promise<boolean>((resolve) => {
    finish = (ok) => {
      if (done) return;
      done = true;
      window.clearInterval(tick);
      window.clearTimeout(limit);
      el.removeEventListener('canplaythrough', onReady);
      resolve(ok);
    };
  });
  const onReady = () => clipReadyToPlay(src) && finish(true);
  el.addEventListener('canplaythrough', onReady);
  const tick = window.setInterval(() => {
    const e = pool.get(src);
    if (clipMissing(src) || e?.full === 'failed') return finish(false);
    onProgress(Math.max(e?.progress ?? 0, bufferedFrac(el)));
    if (clipReadyToPlay(src)) finish(true);
  }, 120);
  const limit = window.setTimeout(() => finish(clipReadyToPlay(src)), timeoutMs);
  if (clipReadyToPlay(src)) finish(true);
  return {
    promise,
    cancel: () => {
      done = true;
      window.clearInterval(tick);
      window.clearTimeout(limit);
      el.removeEventListener('canplaythrough', onReady);
    },
  };
}

/** Proporción (ancho / alto) del clip que se está usando: 16:9, o 9:16 si es el vertical. */
export function clipAspect(src: string | null | undefined): number {
  const el = src ? pool.get(src)?.el : null;
  return el && el.videoWidth && el.videoHeight ? el.videoWidth / el.videoHeight : 16 / 9;
}
