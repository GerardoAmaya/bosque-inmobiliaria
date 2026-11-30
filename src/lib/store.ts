'use client';
// Estado global de la experiencia: una sola escena 3D que cambia de "etapa".
//   showroom → sala con las 3 maquetas
//   space    → un modelo de casa en maqueta (con su panel)
//   plan     → el mismo modelo en planta 2D con medidas
//
// Dos maneras de cambiar de escena:
//   · Portal (iris de luz): asesor, tarjetas, "← Modelos". Ver runPortal.
//   · Entrada cinematográfica: desde la calle de la portada. Un video renderizado vuela a la casa,
//     levanta el techo y termina cenital; la maqueta 3D toma el relevo desde esa misma vista
//     (CinematicVeil + Director). Ver openModel(..., { cinematic: true }).
import { create } from 'zustand';
import { type ModelId, UNIT_BY_ID, UNITS } from './inventory';
import type { Insets } from './layout';
import { type LevelId, SPACES } from './spaces';

export type Stage = 'showroom' | 'space' | 'plan';
/**
 * Hora del render de la calle. Solo existen 'night' (por defecto) y 'day'; 'sunset' queda por
 * compatibilidad con selectores viejos y se trata como noche (ver setTimeOfDay).
 */
export type TimeOfDay = 'day' | 'sunset' | 'night';
/** Horas con render propio (video y fotos de la calle). */
export type RenderTime = 'day' | 'night';
export const renderTime = (t: TimeOfDay): RenderTime => (t === 'day' ? 'day' : 'night');
export type PortalPhase = 'idle' | 'closing' | 'covered' | 'opening';
/**
 * Entrada cinematográfica:
 *   playing   → el video de la casa aparece sobre la portada (la escena aún no cambia)
 *   covered   → el video tapa la pantalla; detrás ya se montó la maqueta (cámara cenital)
 *   revealing → el video se desvanece y la cámara baja a la vista 3/4
 */
/** Avisos breves (Notice): el texto de cada código está en el diccionario (t.notice). */
export type NoticeCode = 'loadError';

export type CinemaPhase = 'idle' | 'playing' | 'covered' | 'revealing';

export interface Cinema {
  phase: CinemaPhase;
  model: ModelId | null;
  unitId: string | null;
  /** Video del vuelo a la casa; null = entrada suave sin video (falta el clip o movimiento reducido). */
  clip: string | null;
  /** El video ya terminó (su último cuadro queda en pantalla hasta que la maqueta esté lista). */
  clipDone: boolean;
  /** Espera antes de reproducir el video (la portada rebobina su recorrido al cuadro 1). */
  leadMs: number;
}

export interface OpenModelOptions {
  /** Entrada desde la calle: sin iris; la maqueta arranca cenital y baja a la vista 3/4. */
  cinematic?: boolean;
  /** Video que cubre la entrada (house-<modelo>-<hora>.mp4). */
  clip?: string | null;
  /** Espera antes del video, mientras la portada rebobina (ms). */
  leadMs?: number;
}

interface State {
  stage: Stage;
  /** Modelo abierto (maqueta, plano o recorrido). */
  space: ModelId | null;
  /** Casa concreta elegida (desde el asesor), si la hay. */
  unitId: string | null;
  /** Modelo resaltado en la sala (hover de tarjeta o maqueta). */
  hoverModel: ModelId | null;
  timeOfDay: TimeOfDay;
  measuring: boolean;
  /** Cambia cada vez que se activa la cinta métrica (descarta los puntos anteriores). */
  measureSession: number;
  /** Espacio enfocado dentro de la maqueta (la cámara vuela hacia él). */
  focusRoom: string | null;
  /**
   * Casas de dos plantas: planta que se ve en la maqueta 3D (ver src/lib/levels.ts). 'alta' = la
   * casa armada (por defecto al entrar); 'baja' = la planta alta se levanta y deja ver la baja.
   * El plano 2D siempre muestra las dos lado a lado y, al salir, vuelve a esta planta.
   */
  level: LevelId;
  /** `model`: modelo al que se entra (el velo lo nombra); null = de vuelta al residencial. */
  portal: { phase: PortalPhase; x: number; y: number; model: ModelId | null };
  cinema: Cinema;
  /**
   * Intro de la portada (el vuelo de la cámara que baja del bosque a la calle, una vez por
   * sesión). 'playing' mientras corre (o mientras la portada aún decide si correrlo); 'done'
   * cuando la calle ya está en reposo y sus puntos aparecen. El texto de la portada se sincroniza
   * con esto.
   */
  heroIntro: 'playing' | 'done';
  setHeroIntro: (v: 'playing' | 'done') => void;
  /**
   * Hueco libre de la maqueta en pantalla (entre encabezado, controles y panel), medido por
   * ViewerInsets en teléfonos y tabletas: el Director encuadra ahí. null en escritorio.
   */
  viewInsets: Insets | null;
  setViewInsets: (i: Insets | null) => void;
  /** Cuenta cada cambio de escena por el portal (la cámara reencuadra en cada visita). */
  visit: number;
  advisorOpen: boolean;
  spaceReady: boolean;
  /** Aviso breve para el usuario (errores de carga): código; el texto va en el diccionario. */
  notice: NoticeCode | null;

  setHoverModel: (m: ModelId | null) => void;
  setTimeOfDay: (t: TimeOfDay) => void;
  setMeasuring: (m: boolean) => void;
  setFocusRoom: (r: string | null) => void;
  setLevel: (l: LevelId) => void;
  setAdvisorOpen: (o: boolean) => void;
  setSpaceReady: (r: boolean) => void;
  setNotice: (n: NoticeCode | null) => void;

  goShowroom: () => void;
  openModel: (id: ModelId, at?: { x: number; y: number }, unitId?: string | null, opts?: OpenModelOptions) => void;
  /** El velo cinematográfico ya cubre la pantalla: se cambia la escena detrás. */
  cinemaCover: () => void;
  /** El video de la entrada terminó (o falló): se revela la maqueta en cuanto esté lista. */
  cinemaClipDone: () => void;
  /** El video no llegó a arrancar: se sigue con la entrada suave (sin video). */
  cinemaClipFailed: () => void;
  /** Hay una transición en curso (portal o entrada cinematográfica). */
  isTransitioning: () => boolean;
  /** Abre el modelo de una casa concreta (lo usa el asesor). Las vendidas no se abren. */
  openUnit: (id: string, at?: { x: number; y: number }) => void;
  setStage: (s: Stage) => void;
  recoverFromLoadError: () => void;
}

const center = () => ({ x: typeof window === 'undefined' ? 0 : window.innerWidth / 2, y: typeof window === 'undefined' ? 0 : window.innerHeight / 2 });

const CLOSE_MS = 450;
const OPEN_MS = 650;
/** Desvanecido del velo cinematográfico al revelar la maqueta (coincide con hero.css). */
const REVEAL_MS = 420;
/** Si el video no llega a mostrarse, la escena cambia igual tras este tiempo. */
const CINEMA_COVER_MAX_MS = 2600;
/** Si el video se traba, se da por terminado tras este tiempo (el clip dura ~3 s). */
const CINEMA_CLIP_MAX_MS = 9000;

const IDLE_CINEMA: Cinema = { phase: 'idle', model: null, unitId: null, clip: null, clipDone: false, leadMs: 0 };

/** Temporizadores del portal: se cancelan juntos para que una transición nunca pise a otra. */
let timers: number[] = [];
const later = (fn: () => void, ms: number) => {
  timers.push(window.setTimeout(fn, ms));
};
const clearTimers = () => {
  timers.forEach((t) => window.clearTimeout(t));
  timers = [];
};

const inSpaceStage = (stage: Stage) => stage === 'space' || stage === 'plan';

export const useExperience = create<State>((set, get) => {
  /**
   * Transición "Portal": un iris de luz se cierra en el punto del click, cambia la escena y se reabre.
   * Solo corre una a la vez (un doble click no apila transiciones). Si la escena nueva no monta un
   * modelo distinto (mismo modelo ya abierto), el portal se reabre por su cuenta.
   */
  const busy = () => get().portal.phase !== 'idle' || get().cinema.phase !== 'idle';

  const runPortal = (at: { x: number; y: number } | undefined, model: ModelId | null, swap: () => { remounts: boolean }) => {
    if (busy()) return;
    clearTimers();
    const p = at ?? center();
    set({ portal: { phase: 'closing', x: p.x, y: p.y, model }, spaceReady: false });
    later(() => {
      const { remounts } = swap();
      set((s) => ({ portal: { ...s.portal, phase: 'covered' }, visit: s.visit + 1 }));
      if (!remounts) later(() => get().setSpaceReady(true), 250);
      // Red de seguridad: si la escena nueva nunca avisa que está lista (un archivo que no cargó,
      // una pestaña con una versión vieja del sitio), el portal se abre solo; nunca queda tapando.
      const v = get().visit;
      later(() => {
        if (get().portal.phase === 'covered' && get().visit === v) get().setSpaceReady(true);
      }, 6000);
    }, CLOSE_MS);
  };

  /** Revela la maqueta cuando el video terminó y la escena 3D ya está en pantalla. */
  const maybeReveal = () => {
    const { cinema, spaceReady } = get();
    if (cinema.phase !== 'covered' || !cinema.clipDone || !spaceReady) return;
    set({ cinema: { ...cinema, phase: 'revealing' } });
    later(() => set({ cinema: IDLE_CINEMA }), REVEAL_MS);
  };

  return {
    stage: 'showroom',
    space: null,
    unitId: null,
    hoverModel: null,
    timeOfDay: 'night',
    measuring: false,
    measureSession: 0,
    focusRoom: null,
    level: 'alta',
    portal: { phase: 'idle', x: 0, y: 0, model: null },
    cinema: IDLE_CINEMA,
    heroIntro: 'playing',
    setHeroIntro: (heroIntro) => set({ heroIntro }),
    viewInsets: null,
    setViewInsets: (viewInsets) => set({ viewInsets }),
    visit: 0,
    advisorOpen: false,
    spaceReady: false,
    notice: null,

    setHoverModel: (hoverModel) => set({ hoverModel }),
    // Solo hay renders de día y de noche: 'sunset' (selector viejo) se muestra como noche.
    setTimeOfDay: (t) => set({ timeOfDay: renderTime(t) }),
    setMeasuring: (measuring) => set((s) => ({ measuring, measureSession: measuring ? s.measureSession + 1 : s.measureSession })),
    setFocusRoom: (focusRoom) => {
      const { space, level } = get();
      // Un cuarto de la otra planta: primero se cambia de planta (la cámara vuela a él igual).
      const room = focusRoom && space ? SPACES[space].rooms.find((r) => r.name === focusRoom) : null;
      const nextLevel = room?.level ?? level;
      set({ focusRoom, level: nextLevel, stage: focusRoom ? 'space' : get().stage, measuring: false });
    },
    setLevel: (level) => set({ level, focusRoom: null, measuring: false }),
    setAdvisorOpen: (advisorOpen) => set({ advisorOpen }),
    setNotice: (notice) => set({ notice }),
    setSpaceReady: (spaceReady) => {
      set({ spaceReady });
      // Cuando la escena nueva ya está en pantalla, el portal se abre.
      if (spaceReady && get().portal.phase === 'covered') {
        set((s) => ({ portal: { ...s.portal, phase: 'opening' } }));
        later(() => set((s) => ({ portal: { ...s.portal, phase: 'idle' } })), OPEN_MS);
      }
      if (spaceReady) maybeReveal();
    },

    isTransitioning: busy,

    goShowroom: () => {
      const { stage, portal } = get();
      if (portal.phase !== 'idle' || stage === 'showroom') return;
      runPortal(undefined, null, () => {
        set({ stage: 'showroom', space: null, unitId: null, measuring: false, hoverModel: null, focusRoom: null, level: 'alta' });
        return { remounts: true };
      });
    },

    openModel: (id, at, unitId = null, opts) => {
      if (opts?.cinematic) {
        if (busy()) return;
        clearTimers();
        const clip = opts.clip ?? null;
        const leadMs = clip ? Math.max(0, opts.leadMs ?? 0) : 0;
        set({ cinema: { phase: 'playing', model: id, unitId, clip, clipDone: !clip, leadMs }, spaceReady: false });
        // El velo avisa cuando cubre la pantalla (cinemaCover); si nunca llega a hacerlo, se sigue igual.
        later(() => get().cinemaCover(), CINEMA_COVER_MAX_MS + leadMs);
        return;
      }
      runPortal(at, id, () => {
        const { stage, space } = get();
        const remounts = !(inSpaceStage(stage) && space === id);
        set({ stage: 'space', space: id, unitId, measuring: false, focusRoom: null, hoverModel: null, level: 'alta' });
        return { remounts };
      });
    },

    cinemaCover: () => {
      const { cinema, stage, space } = get();
      if (cinema.phase !== 'playing' || !cinema.model) return;
      const id = cinema.model;
      const remounts = !(inSpaceStage(stage) && space === id);
      set((s) => ({
        stage: 'space',
        space: id,
        unitId: cinema.unitId,
        measuring: false,
        focusRoom: null,
        hoverModel: null,
        level: 'alta',
        spaceReady: false,
        visit: s.visit + 1,
        cinema: { ...s.cinema, phase: 'covered' },
      }));
      if (!remounts) later(() => get().setSpaceReady(true), 250);
      if (!get().cinema.clipDone) later(() => get().cinemaClipDone(), CINEMA_CLIP_MAX_MS);
    },

    cinemaClipDone: () => {
      const { cinema } = get();
      if (cinema.phase === 'idle' || cinema.phase === 'revealing' || cinema.clipDone) return;
      set({ cinema: { ...cinema, clipDone: true } });
      maybeReveal();
    },

    cinemaClipFailed: () => {
      const { cinema } = get();
      if ((cinema.phase !== 'playing' && cinema.phase !== 'covered') || !cinema.clip) return;
      set({ cinema: { ...cinema, clip: null, clipDone: true } });
      maybeReveal();
    },

    openUnit: (id, at) => {
      const unit = UNIT_BY_ID.get(id);
      if (!unit || unit.status === 'sold') return;
      get().openModel(unit.model, at, id);
    },

    setStage: (stage) => set({ stage, focusRoom: null }),

    /** Un modelo no cargó: volver a la sala y avisar, sin dejar el portal tapando la pantalla. */
    recoverFromLoadError: () => {
      clearTimers();
      set({
        stage: 'showroom',
        space: null,
        unitId: null,
        measuring: false,
        notice: 'loadError',
      });
      // La entrada cinematográfica se descarta: el velo se desvanece sobre la portada.
      if (get().cinema.phase !== 'idle') {
        set((s) => ({ cinema: { ...s.cinema, phase: 'revealing' }, spaceReady: true }));
        later(() => set({ cinema: IDLE_CINEMA }), REVEAL_MS);
      }
      if (get().portal.phase === 'idle') return;
      set((s) => ({ portal: { ...s.portal, phase: 'covered' } }));
      get().setSpaceReady(true);
    },
  };
});

// Solo en desarrollo: permite que los scripts de QA manejen la experiencia.
if (typeof window !== 'undefined' && process.env.NODE_ENV !== 'production') {
  (window as unknown as { __exp: typeof useExperience; __units: typeof UNITS }).__exp = useExperience;
  (window as unknown as { __units: typeof UNITS }).__units = UNITS;
}
