'use client';
// Portada: la calle de Bosque Alto renderizada en Blender + Cycles (scripts/render/street.py).
// Un video en bucle (ida y vuelta) recorre la calle despacio; los puntos de cada casa modelo
// siguen a las casas cuadro a cuadro (posiciones exportadas por Blender en street-hero-<hora>.json).
// Un click vuela a la casa con su propio video (techo que se levanta, vista cenital) y la maqueta
// 3D toma el relevo desde ese mismo encuadre (CinematicVeil + Director).
// Sin video (falta, falla o movimiento reducido) se muestra la foto fija con los mismos puntos.
import '@/styles/hero.css';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { clipMissing, clipReadyToPlay, COMPACT_HERO, houseClip, preloadClip, videoSources, waitForClip } from '@/components/scene/clips';
import { useI18n } from '@/i18n/client';
import { MODELS, type ModelId, unitsOfModel } from '@/lib/inventory';
import { type RenderTime, renderTime, useExperience } from '@/lib/store';

const TIMES: RenderTime[] = ['night', 'day'];
const STILL: Record<RenderTime, string> = { night: '/renders/street-night.jpg', day: '/renders/street-day.jpg' };
/** Velocidad del intro. */
const INTRO_RATE = 1.35;
/** Rebobinado del recorrido al cuadro 1 antes del vuelo a una casa (ms, como máximo). */
const REWIND_MAX_MS = 480;
/** El intro corre una vez por sesión. */
const INTRO_KEY = 'bosque-alto:intro';
/** Si el intro no arranca en este tiempo (no existe o la red es lenta), se usa la entrada CSS. */
const INTRO_START_MS = 1500;
/** Cuenta los arranques del efecto del intro (distingue el doble efecto de desarrollo de un desmontaje real). */
const introRun = { n: 0 };
/** Duración de la entrada CSS de la foto fija (coincide con hero.css). */
const REVEAL_MS = 1600;
const FEATURED: ModelId[] = ['olivo', 'ceiba', 'maquilishuat'];

interface Spot {
  model: ModelId;
  x: number;
  y: number;
  baseY: number;
  left: number;
  right: number;
}
interface StillSpots {
  aspect: number;
  spots: Spot[];
}
interface HeroTrack {
  aspect: number;
  fps: number;
  frames: Spot[][];
}

/** Dónde iba el video al salir de la portada: al volver, sigue desde ahí. */
const resume = { at: 0 };
/**
 * Rebobina el recorrido (ida y vuelta) hasta su cuadro 1, por el camino más corto: en la primera
 * mitad hacia atrás hasta 0; en la segunda, hacia adelante hasta el final (que vuelve al cuadro 1).
 * El vuelo a la casa arranca exactamente desde ahí, sin salto. Devuelve la duración (ms).
 */
function rewindLoop(v: HTMLVideoElement) {
  v.pause();
  const D = v.duration;
  const t0 = v.currentTime;
  const end = t0 < D / 2 ? 0 : D;
  const dist = Math.abs(end - t0);
  resume.at = 0;
  if (dist < 1 / 24) {
    v.currentTime = 0;
    return 0;
  }
  // Proporcional a lo que falta (de ~0.18 s a REWIND_MAX_MS en el punto más lejano).
  const ms = Math.round(180 + (REWIND_MAX_MS - 180) * Math.min(1, dist / (D / 2)));
  const ease = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);
  const s0 = performance.now();
  const step = () => {
    const p = Math.min(1, (performance.now() - s0) / ms);
    if (p >= 1) {
      v.currentTime = 0;
      return;
    }
    const t = t0 + (end - t0) * ease(p);
    v.currentTime = Math.min(D - 0.01, Math.max(0, t));
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  return ms;
}

const pauseAndRemember = (v: HTMLVideoElement) => {
  v.pause();
  resume.at = v.currentTime;
};

const media = (query: string, server: boolean) => ({
  subscribe: (cb: () => void) => {
    const m = window.matchMedia(query);
    m.addEventListener('change', cb);
    return () => m.removeEventListener('change', cb);
  },
  get: () => window.matchMedia(query).matches,
  server: () => server,
});
/** Acercamiento suave hacia la casa (entrada sin video): sin pausa, se funde mientras avanza. */
function zoomTowards(el: HTMLElement, s: Spot | undefined) {
  // Se acerca llevando la casa hacia el centro de la pantalla (escalar alrededor de la casa la
  // sacaba del cuadro cuando está cerca de un borde). Todo con origen 0 0 para poder calcularlo.
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  const host = (el.offsetParent as HTMLElement | null)?.getBoundingClientRect() ?? { left: 0, top: 0 };
  // Parte del estado actual del vaivén (si lo hay), pasado a origen 0 0, para no dar un salto.
  const cs = getComputedStyle(el).transform;
  const m = cs && cs !== 'none' ? new DOMMatrix(cs) : new DOMMatrix();
  const e0 = m.e + (1 - m.a) * (w / 2);
  const f0 = m.f + (1 - m.d) * (h / 2);
  el.style.animation = 'none';
  el.style.transition = 'none';
  el.style.transformOrigin = '0 0';
  el.style.transform = `matrix(${m.a}, 0, 0, ${m.d}, ${e0}, ${f0})`;
  el.classList.add('is-leaving');
  void el.offsetWidth;
  const k = 1.45;
  const px = (s?.x ?? 0.5) * w;
  // Un poco por debajo del punto (la casa está bajo el marcador).
  const py = (s ? (s.y + s.baseY) / 2 : 0.5) * h;
  // Hacia el centro, pero sin que la imagen deje ver sus bordes (las casas cerca del borde
  // derecho llegan hasta donde la imagen alcanza).
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  const ox = host.left + el.offsetLeft;
  const oy = host.top + el.offsetTop;
  const tx = clamp(window.innerWidth / 2 - ox - k * px, window.innerWidth - ox - k * w, -ox);
  const ty = clamp(window.innerHeight / 2 - oy - k * py, window.innerHeight - oy - k * h, -oy);
  el.style.transition = 'transform 1s cubic-bezier(0.3, 0, 0.15, 1), opacity 0.5s ease 0.45s';
  el.style.transform = `translate(${tx}px, ${ty}px) scale(${k})`;
  el.style.opacity = '0';
}

const REDUCE = media('(prefers-reduced-motion: reduce)', true);
const useMedia = (q: ReturnType<typeof media>) => useSyncExternalStore(q.subscribe, q.get, q.server);

async function getJSON<T>(url: string): Promise<T | null> {
  try {
    const r = await fetch(url);
    if (!r.ok) return null;
    return (await r.json()) as T;
  } catch {
    return null;
  }
}

/**
 * Cuadro del render que se ve en el video en ida y vuelta: 2N-2 cuadros, ida 0…N-1 y vuelta
 * N-2…1 (así lo codifica scripts/render/encode.mjs).
 */
const frameAt = (time: number, fps: number, n: number) => {
  if (n < 2) return 0;
  const total = 2 * n - 2;
  const f = Math.floor(time * fps + 1e-3) % total;
  return f < n ? f : total - f;
};

/**
 * Centro horizontal de las tres casas modelo en el cuadro (0–1). Sus puntos van de x ≈ 0.39 a
 * 0.85 en todo el recorrido (street-hero-night.json) y la Maquilishuat llega hasta el borde
 * derecho del render (x ≈ 1.0) en parte del recorrido: con la franja 4:3 (75 % del ancho) este
 * centro deja ver de 0.25 a 1.0, el máximo hacia la derecha.
 */
const HOUSES_X = 0.625;

/**
 * Caja que ocupa la imagen con object-fit: cover (para ubicar los puntos sobre las casas). A
 * pantalla completa cubre la ventana; en la portada compacta (franja 4:3 bajo el encabezado)
 * cubre la franja, recortada solo a los lados y centrada en las tres casas.
 */
function useCoverBox(aspect: number, root: React.RefObject<HTMLDivElement | null>) {
  const [box, setBox] = useState({ w: 0, h: 0, x: 0, y: 0 });
  useEffect(() => {
    const update = () => {
      const el = root.current;
      const compact = !!el && window.matchMedia(COMPACT_HERO).matches;
      const vw = compact ? el.clientWidth : window.innerWidth;
      const vh = compact ? el.clientHeight : window.innerHeight;
      const w = Math.max(vw, vh * aspect);
      const h = w / aspect;
      let x: number;
      if (compact) {
        // Fracción visible del ancho; la ventana se centra en las casas sin salirse del cuadro.
        const f = vw / w;
        x = -Math.min(1 - f, Math.max(0, HOUSES_X - f / 2)) * w;
      } else {
        // Parte del sobrante que se recorta a la izquierda (0.5 = centrado). En móvil se centra
        // en las casas modelo. (El velo cinematográfico usa el mismo foco: object-position 72%.)
        const focus = vw < 640 ? 0.72 : 0.5;
        x = (vw - w) * focus;
      }
      setBox({ w, h, x, y: (vh - h) / 2 });
    };
    update();
    window.addEventListener('resize', update);
    const ro = typeof ResizeObserver !== 'undefined' && root.current ? new ResizeObserver(update) : null;
    if (ro && root.current) ro.observe(root.current);
    return () => {
      window.removeEventListener('resize', update);
      ro?.disconnect();
    };
  }, [aspect, root]);
  return box;
}

export function StreetHero() {
  const timeOfDay = useExperience((s) => s.timeOfDay);
  const hoverModel = useExperience((s) => s.hoverModel);
  const stage = useExperience((s) => s.stage);
  const cinemaPhase = useExperience((s) => s.cinema.phase);
  const cinemaClip = useExperience((s) => s.cinema.clip);
  const cinemaModel = useExperience((s) => s.cinema.model);
  const heroIntro = useExperience((s) => s.heroIntro);
  const setHoverModel = useExperience((s) => s.setHoverModel);
  const openModel = useExperience((s) => s.openModel);
  const setSpaceReady = useExperience((s) => s.setSpaceReady);
  const time = renderTime(timeOfDay);
  const reduce = useMedia(REDUCE);
  const { t, fmt } = useI18n();

  const [aspect, setAspect] = useState(16 / 9);
  const [loaded, setLoaded] = useState<Record<string, boolean>>({});
  /** Horas cuyo video ya se pidió (el otro solo se descarga si se cambia la hora). */
  const [seen, setSeen] = useState<RenderTime[]>([time]);
  if (!seen.includes(time)) setSeen([...seen, time]);
  /** Estado de cada video: reproduciéndose (se ve encima de la foto) o fallido. */
  const [videoState, setVideoState] = useState<Partial<Record<RenderTime, 'playing' | 'failed'>>>({});

  const root = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const box = useCoverBox(aspect, root);
  const videos = useRef<Partial<Record<RenderTime, HTMLVideoElement | null>>>({});
  const spotEls = useRef<Partial<Record<ModelId, HTMLButtonElement | null>>>({});
  const hlEls = useRef<Partial<Record<ModelId, HTMLSpanElement | null>>>({});
  // Pantallas táctiles: el primer toque en un punto muestra su tarjeta; el segundo entra a la casa.
  const tapArm = useRef<{ m: ModelId | null; armed: boolean }>({ m: null, armed: false });
  /** Posiciones: foto fija (cuadro 1) y recorrido cuadro a cuadro de cada hora. */
  const still = useRef<Spot[] | null>(null);
  const tracks = useRef<Partial<Record<RenderTime, HeroTrack | null>>>({});
  const started = useRef<Partial<Record<RenderTime, boolean>>>({});
  const dataVersion = useRef(0);
  /** Posición actual de cada casa en pantalla (para acercar la imagen hacia ella). */
  const current = useRef<Partial<Record<ModelId, Spot>>>({});

  const prices = useMemo(
    () =>
      Object.fromEntries(
        FEATURED.map((m) => {
          const av = unitsOfModel(m).filter((u) => u.status === 'available');
          return [m, av.length ? Math.min(...av.map((u) => u.price)) : null];
        }),
      ) as Record<ModelId, number | null>,
    [],
  );

  // Posiciones: se piden en tiempo de ejecución (los archivos del recorrido pueden no existir aún).
  useEffect(() => {
    let alive = true;
    void getJSON<StillSpots>('/renders/street-hotspots.json').then((d) => {
      if (!alive || !d) return;
      still.current = d.spots;
      setAspect(d.aspect);
      dataVersion.current++;
    });
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => {
    // (Solo escribe en refs: no importa si la respuesta llega tras desmontar o en el doble efecto
    // de desarrollo; cada hora se pide una vez.)
    for (const t of seen) {
      if (t in tracks.current) continue;
      tracks.current[t] = null;
      void getJSON<HeroTrack>(`/renders/street-hero-${t}.json`).then((d) => {
        tracks.current[t] = d && Array.isArray(d.frames) && d.frames.length ? d : null;
        dataVersion.current++;
      });
    }
  }, [seen]);

  // Cada cuadro: los puntos y el resalte siguen a las casas del video (por estilo, sin re-render).
  useEffect(() => {
    let raf = 0;
    let lastKey = '';
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const t = renderTime(useExperience.getState().timeOfDay);
      const v = videos.current[t];
      const track = tracks.current[t];
      let spots = still.current;
      let key = `still-${dataVersion.current}`;
      if (track) {
        const idx = v && started.current[t] ? frameAt(v.currentTime, track.fps || 24, track.frames.length) : 0;
        spots = track.frames[idx] ?? spots;
        key = `${t}-${idx}-${dataVersion.current}`;
      }
      // (También al abrir o cerrar una tarjeta: hay que mantenerla dentro de la pantalla.)
      key += `-${useExperience.getState().hoverModel ?? ''}-${window.innerWidth}`;
      if (!spots || key === lastKey) return;
      lastKey = key;
      // Posición real en pantalla (la imagen va recortada con cover: x normalizada no basta).
      const lr = layer.current?.getBoundingClientRect();
      const vw = window.innerWidth;
      for (const s of spots) {
        current.current[s.model] = s;
        const btn = spotEls.current[s.model];
        if (btn) {
          btn.style.left = `${s.x * 100}%`;
          btn.style.top = `${s.y * 100}%`;
          // Cerca del borde derecho la tarjeta se abre hacia la izquierda. Con histéresis: el
          // recorrido de la cámara mueve la casa y, sin ella, la tarjeta saltaría de lado a lado.
          const sx = lr ? lr.left + s.x * lr.width : s.x * vw;
          const edge = btn.classList.contains('is-edge');
          const room = vw - sx;
          // Mientras la tarjeta está abierta (hover) no cambia de lado: saltaría bajo el cursor.
          if (!btn.classList.contains('is-active')) btn.classList.toggle('is-edge', edge ? room < 170 : room < 130);
          // Lo mismo cerca del borde izquierdo (franja compacta): la tarjeta se abre hacia la derecha.
          const edgeL = btn.classList.contains('is-edge-l');
          if (!btn.classList.contains('is-active')) btn.classList.toggle('is-edge-l', edgeL ? sx < 115 : sx < 95);
          btn.dataset.placed = '';
          // Tarjeta abierta: siempre entera dentro de la ventana (12 px de margen). Se corre en x
          // (--card-dx) sin mover el punto, que sigue sobre la casa.
          const card = btn.querySelector<HTMLElement>('.street-spot__card');
          if (card) {
            if (btn.classList.contains('is-active')) {
              const cur = parseFloat(card.style.getPropertyValue('--card-dx')) || 0;
              const r = card.getBoundingClientRect();
              if (r.width > 0) {
                // (+4 % del ancho: la tarjeta crece al abrirse, escala 0.96 → 1.04.)
                const M = 12 + r.width * 0.04;
                const left = r.left - cur;
                const right = r.right - cur;
                let dx = right > vw - M ? vw - M - right : 0;
                if (left + dx < M) dx = M - left;
                card.style.setProperty('--card-dx', `${Math.round(dx)}px`);
              }
            } else card.style.removeProperty('--card-dx');
          }
        }
        const hl = hlEls.current[s.model];
        if (hl) {
          hl.style.left = `${s.left * 100}%`;
          hl.style.width = `${(s.right - s.left) * 100}%`;
          hl.style.top = `${s.baseY * 100}%`;
        }
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Solo se reproduce el video de la hora elegida, y solo si la portada se ve y no se está
  // entrando a una casa. Al cambiar de hora el nuevo video arranca en el mismo punto del recorrido.
  const prevTime = useRef(time);
  const [inView, setInView] = useState(true);
  useEffect(() => {
    const el = root.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.05 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const run = inView && stage === 'showroom' && cinemaPhase === 'idle' && !reduce && heroIntro === 'done';
  useEffect(() => {
    const from = videos.current[prevTime.current];
    const to = videos.current[time];
    if (from && to && from !== to && from.readyState > 0) {
      resume.at = from.currentTime;
      try {
        to.currentTime = from.currentTime;
      } catch {
        /* sin metadatos aún */
      }
    }
    prevTime.current = time;
    for (const t of TIMES) {
      const v = videos.current[t];
      if (!v) continue;
      if (t === time && run) void v.play().catch(() => {});
      else if (t !== time) {
        // El de la otra hora se pausa cuando ya terminó el fundido.
        const tv = v;
        window.setTimeout(() => {
          if (renderTime(useExperience.getState().timeOfDay) !== t) tv.pause();
        }, 1000);
      } else {
        v.pause();
        resume.at = v.currentTime;
      }
    }
  }, [time, run, seen]);

  // Intro (una vez por sesión): la cámara baja del bosque y se posa en el cuadro 1 del bucle.
  // Su último cuadro es el primero del bucle, así que al terminar se cambia de video sin corte.
  // Cualquier click, scroll o tecla lo adelanta. Sin intro (ya se vio, movimiento reducido, no
  // existe o no arranca a tiempo): la foto aparece con una entrada corta (escala y fundido).
  useEffect(() => {
    const el = root.current;
    const host = layer.current;
    if (!el || !host || useExperience.getState().heroIntro !== 'playing') return;
    const { setHeroIntro } = useExperience.getState();
    introRun.n++;
    const timers: number[] = [];
    let video: HTMLVideoElement | null = null;
    let finished = false;
    const reveal = () => {
      if (finished) return;
      finished = true;
      cleanup();
      video?.remove();
      el.dataset.reveal = '';
      timers.push(window.setTimeout(() => delete el.dataset.reveal, REVEAL_MS + 100));
      setHeroIntro('done');
    };
    const finish = () => {
      if (finished) return;
      if (!video || video.readyState < 2) return reveal();
      finished = true;
      cleanup();
      // El bucle arranca en su cuadro 1 (= último del intro), visible al instante debajo; el
      // intro se desvanece encima.
      resume.at = 0;
      const loop = videos.current[renderTime(useExperience.getState().timeOfDay)];
      if (loop && loop.readyState > 0) loop.currentTime = 0;
      el.dataset.introEnd = '';
      setHeroIntro('done');
      const v = video;
      requestAnimationFrame(() => {
        v.classList.add('is-out');
        timers.push(window.setTimeout(() => delete el.dataset.introEnd, 60));
        timers.push(window.setTimeout(() => v.remove(), 600));
      });
    };
    const skip = () => finish();
    const events = ['pointerdown', 'wheel', 'touchmove', 'keydown'] as const;
    function cleanup() {
      events.forEach((e) => window.removeEventListener(e, skip));
    }

    let first = false;
    try {
      first = !window.sessionStorage.getItem(INTRO_KEY);
      window.sessionStorage.setItem(INTRO_KEY, '1');
    } catch {
      first = false;
    }
    const reduceNow = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (first && !reduceNow) {
      video = document.createElement('video');
      video.className = 'street-hero__intro';
      video.muted = true;
      video.defaultMuted = true;
      video.playsInline = true;
      video.setAttribute('playsinline', '');
      video.setAttribute('aria-hidden', 'true');
      video.preload = 'auto';
      // Más ágil que el render (4 s → ~3 s); el último cuadro sigue siendo el primero del bucle.
      video.defaultPlaybackRate = INTRO_RATE;
      video.playbackRate = INTRO_RATE;
      video.autoplay = true;
      // La mejor variante para esta pantalla; si no existe, la siguiente; si ninguna, entrada CSS.
      videoSources(video, `intro-${renderTime(useExperience.getState().timeOfDay)}`, reveal);
      host.appendChild(video);
    }
    const begin = () => {
      if (finished) return;
      if (!video) return reveal();
      video.addEventListener('ended', finish);
      video.addEventListener('playing', () => video?.classList.add('is-on'), { once: true });
      // (autoplay: arranca en cuanto puede reproducirse, con la variante que sí exista.)
      void video.play().catch(() => {});
      timers.push(
        window.setTimeout(() => {
          if (!video || video.paused || video.currentTime === 0) reveal();
        }, INTRO_START_MS),
      );
      events.forEach((e) => window.addEventListener(e, skip, { passive: true }));
    };
    // Arranca en cuanto se puede (no espera a las maquetas 3D: la pantalla de carga no tapa la portada).
    begin();
    return () => {
      cleanup();
      timers.forEach((t) => window.clearTimeout(t));
      if (!finished) {
        // Se desmontó a mitad. Si vuelve a montarse enseguida (doble efecto de desarrollo), el
        // intro arranca de nuevo; si no (se fue al visor 3D), queda como visto.
        finished = true;
        video?.remove();
        const run = ++introRun.n;
        try {
          window.sessionStorage.removeItem(INTRO_KEY);
        } catch {
          /* sin almacenamiento */
        }
        window.setTimeout(() => {
          if (introRun.n !== run) return;
          setHeroIntro('done');
          try {
            window.sessionStorage.setItem(INTRO_KEY, '1');
          } catch {
            /* sin almacenamiento */
          }
        }, 80);
      }
    };
  }, []);

  useEffect(
    () => () => {
      const v = videos.current[renderTime(useExperience.getState().timeOfDay)];
      if (v) resume.at = v.currentTime;
    },
    [],
  );

  // Precarga liviana (solo metadatos) del vuelo a cada casa: confirma que los videos existen.
  useEffect(() => {
    if (reduce) return;
    const t = window.setTimeout(() => FEATURED.forEach((m) => preloadClip(houseClip(m, time), 'metadata')), 1500);
    return () => window.clearTimeout(t);
  }, [time, reduce]);

  // Cuando la foto ya está en pantalla, el portal (si venía de un modelo) se abre.
  useEffect(() => {
    if (loaded[STILL[time]] || loaded[STILL.day]) {
      const t = window.setTimeout(() => {
        if (useExperience.getState().cinema.phase === 'idle') setSpaceReady(true);
      }, 120);
      return () => window.clearTimeout(t);
    }
  }, [loaded, time, setSpaceReady]);

  const hover = (m: ModelId | null) => {
    setHoverModel(m);
    if (m && !reduce) preloadClip(houseClip(m, time), 'auto');
  };

  // Entrada sin video del vuelo (no existe, falló o tardó): la portada se acerca a la casa.
  useEffect(() => {
    const el = layer.current;
    if (el && !reduce && cinemaPhase === 'playing' && !cinemaClip && cinemaModel) zoomTowards(el, current.current[cinemaModel]);
  }, [cinemaPhase, cinemaClip, cinemaModel, reduce]);

  // Entrada pendiente: el vuelo aún se descarga (anillo de avance en el punto de la casa).
  const pending = useRef<{ model: ModelId; cancel: () => void } | null>(null);
  useEffect(() => () => pending.current?.cancel(), []);

  const enter = (model: ModelId, e: React.MouseEvent) => {
    if (useExperience.getState().isTransitioning() || pending.current) return;
    const at = { x: e.clientX, y: e.clientY };
    const src = houseClip(model, time);
    // El velo cinematográfico funde el vuelo a la casa sobre la portada y hace el relevo a la
    // maqueta. El vuelo se reproduce solo si ya se puede de corrido: si aún se descarga (red lenta,
    // primera vez), el punto muestra el avance y la entrada arranca en cuanto alcanza; si tarda
    // más de 4 s o no existe, la entrada sigue sin video (suave). Nunca un video a tirones.
    if (reduce || clipMissing(src)) return go(model, null, at);
    if (clipReadyToPlay(src)) return go(model, src, at);
    const btn = spotEls.current[model];
    btn?.classList.add('is-loading');
    btn?.setAttribute('aria-busy', 'true');
    const w = waitForClip(src, (p) => btn?.style.setProperty('--p', p.toFixed(3)), 4000);
    pending.current = { model, cancel: w.cancel };
    void w.promise.then((ok) => {
      pending.current = null;
      btn?.classList.remove('is-loading');
      btn?.removeAttribute('aria-busy');
      btn?.style.removeProperty('--p');
      go(model, ok ? src : null, at);
    });
  };

  const go = (model: ModelId, clip: string | null, at: { x: number; y: number }) => {
    if (useExperience.getState().isTransitioning()) return;
    const v = videos.current[time];
    // Con el vuelo: la calle rebobina a su cuadro 1 (el primero del vuelo) y el vuelo sigue de ahí.
    let leadMs = 0;
    if (clip && v && started.current[time] && v.readyState >= 2 && Number.isFinite(v.duration)) leadMs = rewindLoop(v);
    else if (v) pauseAndRemember(v);
    openModel(model, at, null, { cinematic: true, clip, leadMs });
  };

  return (
    <div ref={root} className="street-hero" data-intro={heroIntro} aria-label={t.street.label}>
      <div
        ref={layer}
        // Sin video (no existe o falló), la foto fija tiene un vaivén lento para no quedar inmóvil.
        className={`street-hero__layer ${videoState[time] === 'failed' ? 'is-drifting' : ''}`}
        style={{ width: box.w, height: box.h, left: box.x, top: box.y }}
      >
        {TIMES.map((t) => (
          <div key={t} className={`street-hero__frame ${t === time ? 'is-on' : ''}`} aria-hidden>
            {/* (La foto de la otra hora solo se pide si se cambia de hora: ~1 MB menos al cargar.) */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={seen.includes(t) ? STILL[t] : undefined}
              alt=""
              draggable={false}
              onLoad={() => setLoaded((l) => ({ ...l, [STILL[t]]: true }))}
              onError={() => setLoaded((l) => ({ ...l, [STILL[t]]: false }))}
              className="street-hero__img"
            />
            {!reduce && seen.includes(t) && (
              <video
                ref={(el) => {
                  videos.current[t] = el;
                  // Mejor variante para esta pantalla (2560 / base / móvil), con respaldo.
                  if (el && !el.dataset.sources) {
                    el.dataset.sources = '1';
                    videoSources(el, `hero-${t}`, () => {
                      started.current[t] = false;
                      dataVersion.current++;
                      setVideoState((s) => ({ ...s, [t]: 'failed' }));
                    });
                  }
                }}
                className={`street-hero__video ${videoState[t] === 'playing' ? 'is-ready' : ''}`}
                poster={STILL[t]}
                muted
                playsInline
                autoPlay={t === time && run}
                loop
                preload={t === time ? 'auto' : 'metadata'}
                disablePictureInPicture
                onLoadedMetadata={(ev) => {
                  const el = ev.currentTarget;
                  if (resume.at > 0 && resume.at < el.duration) el.currentTime = resume.at;
                  if (renderTime(useExperience.getState().timeOfDay) !== t) return;
                  if (!run) el.pause();
                }}
                onPlaying={() => {
                  started.current[t] = true;
                  dataVersion.current++;
                  setVideoState((s) => (s[t] === 'playing' ? s : { ...s, [t]: 'playing' }));
                }}
              />
            )}
          </div>
        ))}

        {FEATURED.map((m, i) => {
          const info = MODELS[m];
          return (
            <button
              key={m}
              ref={(el) => {
                spotEls.current[m] = el;
              }}
              type="button"
              className={`street-spot ${hoverModel === m ? 'is-active' : ''}`}
              style={{ '--i': i } as React.CSSProperties}
              onMouseEnter={() => hover(m)}
              onMouseLeave={() => setHoverModel(null)}
              onFocus={() => hover(m)}
              onBlur={() => setHoverModel(null)}
              onPointerDown={(e) => {
                tapArm.current = { m, armed: e.pointerType !== 'mouse' && useExperience.getState().hoverModel !== m };
              }}
              onClick={(e) => {
                if (tapArm.current.armed && tapArm.current.m === m) {
                  tapArm.current.armed = false;
                  hover(m);
                  return;
                }
                enter(m, e);
              }}
              aria-label={t.street.enter(info.name)}
            >
              <span className="street-spot__dot" />
              <span className="street-spot__card">
                <strong>{info.name}</strong>
                <span>
                  {t.street.meta(info.area, info.bedrooms, fmt.num(info.baths))}
                </span>
                <em>
                  {prices[m] ? t.street.from(fmt.usd(prices[m]!)) : t.street.soldOut} · {t.street.go}
                </em>
              </span>
            </button>
          );
        })}
        {/* Resalte de la casa bajo el cursor */}
        {FEATURED.map((m) => (
          <span
            key={`hl-${m}`}
            ref={(el) => {
              hlEls.current[m] = el;
            }}
            aria-hidden
            className={`street-highlight ${hoverModel === m ? 'is-on' : ''}`}
          />
        ))}
      </div>
    </div>
  );
}
