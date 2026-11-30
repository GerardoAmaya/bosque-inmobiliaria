'use client';
// Estado mutable compartido entre el DOM de la landing y las escenas 3D (que viven en otro
// reconciliador vía <View>). No provoca renders: lo leen los useFrame en cada cuadro.

/** Escenas 3D de la landing. */
export type SceneName = 'models' | 'siteplan';

export const runtime = {
  /** ¿La escena está en pantalla? (IntersectionObserver del contenedor DOM) */
  onScreen: { models: false, siteplan: false } as Record<SceneName, boolean>,
  /** Mesa giratoria de Modelos: arrastre y hover (lo escribe el DOM). */
  turntable: {
    dragging: false,
    /** Píxeles arrastrados desde el último cuadro (se consumen en useFrame). */
    dragDx: 0,
    /** Velocidad del arrastre al soltar (px/ms), para la inercia. */
    releaseV: 0,
    /** Cursor sobre la maqueta (levanta la planta alta del Maquilishuat). */
    hover: false,
    /** Ángulo actual (grados, para el indicador del DOM). */
    angle: 0,
  },
  /** Plano del conjunto: puntero en coordenadas normalizadas del visor y progreso del scroll. */
  siteplan: {
    /** 0 = plano cenital, 1 = maqueta armada (scroll de la sección fija). */
    progress: 0,
    /** Casa bajo un punto del visor (coordenadas normalizadas -1..1); la registra la escena. */
    pick: (() => null) as (x: number, y: number) => string | null,
    /** Etiquetas DOM de las amenidades: la escena las ubica sobre su punto 3D. */
    labels: {} as Record<string, HTMLElement | null>,
  },
  /** Pide un cuadro al lienzo compartido (lo registra LandingCanvas). */
  invalidate: () => {},
};

export const prefersReducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
