// Videos del vuelo a cada casa (house-<modelo>-<hora>.mp4, ver scripts/render/encode.mjs).
// Un solo <video> por clip, compartido: la portada lo precarga al pasar el cursor sobre la casa y
// el velo cinematográfico (CinematicVeil) reproduce ese mismo elemento, ya con datos en caché.
import type { ModelId } from '@/lib/inventory';
import type { RenderTime } from '@/lib/store';

type Status = 'loading' | 'ok' | 'missing';

interface Entry {
  el: HTMLVideoElement;
  status: Status;
}

const pool = new Map<string, Entry>();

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
    return window.innerWidth < 640 ? ['-portrait', '-mobile', ''] : ['-portrait', '', '-mobile'];
  }
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  // Portada compacta: el video se dibuja a (ancho de la franja / 0.75) × DPR píxeles físicos
  // (360 px @3 → 1440 px). Con la variante de 960 px se veía borrosa: la base si hace falta.
  if (HERO.test(base) && window.matchMedia(COMPACT_HERO).matches) {
    const drawn = (window.innerWidth / (BAND_ASPECT / VIDEO_ASPECT)) * dpr;
    return conn?.saveData || drawn <= MOBILE_MAX_PX ? ['-mobile', ''] : ['', '-mobile'];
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
    const entry: Entry = { el, status: 'loading' };
    el.addEventListener('loadedmetadata', () => (entry.status = 'ok'));
    videoSources(el, src, () => (entry.status = 'missing'));
    pool.set(src, entry);
    e = entry;
  } else if (level === 'auto' && e.el.preload !== 'auto') {
    e.el.preload = 'auto';
  }
  return e.el;
}

export const clipOk = (src: string) => pool.get(src)?.status === 'ok';

/** Proporción (ancho / alto) del clip que se está usando: 16:9, o 9:16 si es el vertical. */
export function clipAspect(src: string | null | undefined): number {
  const el = src ? pool.get(src)?.el : null;
  return el && el.videoWidth && el.videoHeight ? el.videoWidth / el.videoHeight : 16 / 9;
}
