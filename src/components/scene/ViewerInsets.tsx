'use client';
// Mide el hueco libre de la maqueta en teléfonos y tabletas (entre el encabezado, la píldora de
// plantas, el recorrido y la hoja/panel de la casa) y lo deja en el store (viewInsets): el
// Director encuadra la maqueta centrada y lo más grande posible en ese hueco.
// Mientras la hoja inferior está expandida no se mide (se superpone a propósito).
import { useEffect } from 'react';
import { fitsToFreeArea, type Insets } from '@/lib/layout';
import { useExperience } from '@/lib/store';

const SELECTORS = ['.topbar__brand', '.topbar nav', '.lswitch--bar', '.floor-nav', '.room-tour', '.space-panel'];
/** Aire entre la maqueta y los controles (px). */
const GAP = 10;

/** Zonas seguras (muesca, barra de inicio) en px: se leen de un elemento con padding env(). */
let probe: HTMLDivElement | null = null;
function safeArea(): Insets {
  if (!probe) {
    probe = document.createElement('div');
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText = 'position:fixed;inset:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
    document.body.appendChild(probe);
  }
  const cs = getComputedStyle(probe);
  return { t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0 };
}

function measure(): Insets | null {
  if (!fitsToFreeArea()) return null;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  // La maqueta (y sus etiquetas) tampoco entra en las zonas seguras.
  const sa = safeArea();
  const ins: Insets = { t: sa.t, r: sa.r + (sa.r ? GAP : 0), b: sa.b, l: sa.l + (sa.l ? GAP : 0) };
  for (const sel of SELECTORS) {
    const el = document.querySelector<HTMLElement>(sel);
    if (!el) continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || getComputedStyle(el).visibility === 'hidden') continue;
    // Se descuenta del lado que menos hueco quita (una hoja abajo, un panel a la derecha, una
    // píldora arriba…).
    const cost = { t: r.bottom * vw, b: (vh - r.top) * vw, l: r.right * vh, r: (vw - r.left) * vh };
    const side = (Object.keys(cost) as (keyof typeof cost)[]).reduce((a, k) => (cost[k] < cost[a] ? k : a), 't');
    if (side === 't') ins.t = Math.max(ins.t, r.bottom + GAP);
    else if (side === 'b') ins.b = Math.max(ins.b, vh - r.top + GAP);
    else if (side === 'l') ins.l = Math.max(ins.l, r.right + GAP);
    else ins.r = Math.max(ins.r, vw - r.left + GAP);
  }
  return { t: Math.round(ins.t), r: Math.round(ins.r), b: Math.round(ins.b), l: Math.round(ins.l) };
}

export function ViewerInsets() {
  const stage = useExperience((s) => s.stage);
  const active = stage === 'space' || stage === 'plan';
  useEffect(() => {
    const { setViewInsets } = useExperience.getState();
    if (!active) return;
    const tick = () => {
      const prev = useExperience.getState().viewInsets;
      // Con la hoja de la casa expandida no se reencuadra (se superpone a propósito), ni mientras se
      // pliega (su alto pasa por valores intermedios). La primera medida no espera.
      if (prev && document.querySelector('.space-panel[data-expanded="true"]')) return;
      if (prev && Date.now() - Number(document.documentElement.dataset.sheetAt || 0) < 700) return;
      const next = measure();
      if (!next || !prev) {
        if (next !== prev) setViewInsets(next);
        return;
      }
      // Solo cambios reales (no el baile de un píxel de las animaciones).
      const moved = Math.max(Math.abs(next.t - prev.t), Math.abs(next.r - prev.r), Math.abs(next.b - prev.b), Math.abs(next.l - prev.l));
      if (moved > 8) setViewInsets(next);
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [active]);
  return null;
}
