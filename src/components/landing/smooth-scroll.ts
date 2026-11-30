'use client';
// Scroll suave (Lenis) sincronizado con ScrollTrigger. Se crea solo en la landing y se destruye
// mientras el visor 3D está abierto (scroll bloqueado).
import Lenis from 'lenis';
import { gsap, ScrollTrigger } from './gsap';

let lenis: Lenis | null = null;
let tick: ((time: number) => void) | null = null;

export const getLenis = () => lenis;

export function startLenis() {
  if (lenis || typeof window === 'undefined') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  lenis = new Lenis({
    duration: 1.15,
    easing: (t) => Math.min(1, 1.001 - 2 ** (-10 * t)),
    allowNestedScroll: true,
    // El panel del asesor y otros diálogos se desplazan por su cuenta.
    prevent: (node) => !!node.closest?.('[role="dialog"], [data-lenis-prevent]'),
  });
  lenis.on('scroll', ScrollTrigger.update);
  tick = (time) => lenis?.raf(time * 1000);
  gsap.ticker.add(tick);
  gsap.ticker.lagSmoothing(0);
}

export function stopLenis() {
  if (tick) gsap.ticker.remove(tick);
  tick = null;
  lenis?.destroy();
  lenis = null;
}

/** Lleva la página a una sección (con Lenis si está activo). */
export function scrollToSection(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  const top = id === 'inicio' ? 0 : el;
  if (lenis) {
    lenis.scrollTo(top, { duration: 1.4 });
    return;
  }
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (top === 0) window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
  else el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
}

/** Secciones de la navegación (los nombres van en el diccionario: t.nav.sections[id]). */
export const SECTIONS = [{ id: 'residencial' }, { id: 'modelos' }, { id: 'disponibilidad' }, { id: 'ubicacion' }, { id: 'financiamiento' }, { id: 'proceso' }] as const;
