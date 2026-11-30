// Distribución del visor 3D según el espacio disponible (las mismas consultas que usan los estilos:
// src/styles/hero.css y mobile.css).
//
//   desktop     ≥ 1024 px de ancho (o pantallas medianas apaisadas): panel a la derecha, recorrido
//               abajo, plantas a la izquierda. Encuadre clásico del Director.
//   compact     teléfonos y tabletas en vertical (o cualquier ventana angosta): la maqueta arriba,
//               una hoja inferior plegable, recorrido en una píldora y plantas en una píldora arriba.
//   phone-land  teléfonos en horizontal (poca altura): panel lateral compacto.
// En compact y phone-land el Director encuadra la maqueta en el hueco libre real (ViewerInsets).
import { useSyncExternalStore } from 'react';

export type ViewerLayout = 'desktop' | 'compact' | 'phone-land';

export const COMPACT_QUERY = '(max-width: 639px), (max-width: 1023px) and (orientation: portrait)';
export const PHONE_LAND_QUERY = '(min-width: 640px) and (max-height: 540px) and (orientation: landscape)';

export function viewerLayout(): ViewerLayout {
  if (typeof window === 'undefined') return 'desktop';
  if (window.matchMedia(COMPACT_QUERY).matches) return 'compact';
  if (window.matchMedia(PHONE_LAND_QUERY).matches) return 'phone-land';
  return 'desktop';
}

/**
 * ¿El Director encuadra en el hueco libre medido? En teléfonos y tabletas siempre; en escritorio
 * solo en pantallas de menos de 1280 px (tableta horizontal, portátil chico), donde el encuadre
 * clásico cortaba la maqueta. Desde 1280 px el escritorio queda como siempre.
 */
// En todos los tamaños: en escritorio grande el encuadre clásico cortaba la Olivo (1440–1728 px).
export const fitsToFreeArea = () => typeof window !== 'undefined';

/** Hueco libre de la maqueta (px desde cada borde de la ventana). */
export interface Insets {
  t: number;
  r: number;
  b: number;
  l: number;
}

// Hook: distribución actual (se actualiza al girar o cambiar el tamaño). En el servidor, escritorio.

const subscribe = (cb: () => void) => {
  window.addEventListener('resize', cb);
  window.addEventListener('orientationchange', cb);
  return () => {
    window.removeEventListener('resize', cb);
    window.removeEventListener('orientationchange', cb);
  };
};
export const useViewerLayout = (): ViewerLayout => useSyncExternalStore(subscribe, viewerLayout, () => 'desktop');
