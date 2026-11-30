'use client';
// Ventana visual en variables CSS (--vv-h, --vv-top en <html>) y data-keyboard="true" cuando el
// teclado en pantalla la achica. En iOS el teclado no cambia el alto de la página (100dvh sigue
// igual) y un panel fijo a pantalla completa quedaría con el campo tapado: el asesor en móvil usa
// estas variables para seguir al área visible.
import { useEffect } from 'react';

export function ViewportVars() {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement;
    let raf = 0;
    const update = () => {
      raf = 0;
      root.style.setProperty('--vv-h', `${Math.round(vv.height)}px`);
      root.style.setProperty('--vv-top', `${Math.round(vv.offsetTop)}px`);
      // Con zoom de pellizco la ventana visual también se achica: solo cuenta a escala 1.
      root.dataset.keyboard = String(vv.scale < 1.05 && window.innerHeight - vv.height > 120);
    };
    const on = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    vv.addEventListener('resize', on);
    vv.addEventListener('scroll', on);
    return () => {
      cancelAnimationFrame(raf);
      vv.removeEventListener('resize', on);
      vv.removeEventListener('scroll', on);
      root.style.removeProperty('--vv-h');
      root.style.removeProperty('--vv-top');
      delete root.dataset.keyboard;
    };
  }, []);
  return null;
}
