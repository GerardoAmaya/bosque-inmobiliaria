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
 * Variantes de cada video (scripts/render/encode.mjs): -2560 (pantallas grandes de alta densidad),
 * la base (1600/1920 px) y -mobile (960 px). Se prueban en orden: si una no existe, la siguiente.
 */
type Tier = '-2560' | '' | '-mobile';
function tiers(): Tier[] {
  if (typeof window === 'undefined') return [''];
  // Teléfonos, también en horizontal (852×393 @3 mediría 2556 px físicos y bajaría el 2560).
  if (window.matchMedia('(max-width: 767px), (max-height: 500px) and (pointer: coarse)').matches) return ['-mobile', ''];
  const physical = window.screen.width * (window.devicePixelRatio || 1);
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  // Tabletas (puntero táctil): nunca la variante 2560 (pesa el doble y no se aprecia).
  const touch = window.matchMedia('(pointer: coarse)').matches;
  return physical >= 2200 && !conn?.saveData && !touch ? ['-2560', '', '-mobile'] : ['', '-mobile'];
}
/** Solo la portada (intro y bucle, a pantalla completa) tiene versión 2560; los vuelos llegan a 1920. */
const HAS_2560 = /^(intro|hero)-/;
export const videoUrls = (base: string) =>
  tiers()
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
