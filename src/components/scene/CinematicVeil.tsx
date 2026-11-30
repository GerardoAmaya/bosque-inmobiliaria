'use client';
// Velo de la entrada cinematográfica (calle → maqueta). Vive fuera de la portada para seguir en
// pantalla cuando la escena cambia:
//   1. playing:   el video del vuelo a la casa aparece sobre la portada (fundido corto).
//   2. covered:   ya tapa todo; detrás se monta la maqueta con la cámara cenital (Director).
//                 Al terminar, el último cuadro (cenital, sin techo) queda quieto hasta que la
//                 maqueta 3D esté lista.
//   3. revealing: el video se funde con la maqueta, que está en el mismo encuadre, y la cámara
//                 baja suave a la vista 3/4.
// Sin video (falta el clip o movimiento reducido) el velo es un fundido al fondo del estudio.
import '@/styles/hero.css';
import { useEffect, useRef } from 'react';
import { useI18n } from '@/i18n/client';
import { MODELS } from '@/lib/inventory';
import { useExperience } from '@/lib/store';
import { preloadClip } from './clips';

/** Fundido de entrada del velo sobre la portada (coincide con hero.css). */
const FADE_IN_MS = 240;
const FADE_IN_SOFT_MS = 300;
/** Sin video: la portada se acerca a la casa (StreetHero) y el velo entra a mitad del movimiento. */
const SOFT_LEAD_MS = 420;
/** El vuelo a la casa se reproduce acelerado (3–4 s de render → ~2 s): la entrada se siente ágil. */
export const CLIP_RATE = 1.7;
/** Si el video no arranca en este tiempo, se sigue con la entrada suave (nunca una pausa larga). */
const START_TIMEOUT_MS = 900;

export function CinematicVeil() {
  const phase = useExperience((s) => s.cinema.phase);
  const clip = useExperience((s) => s.cinema.clip);
  const clipDone = useExperience((s) => s.cinema.clipDone);
  const model = useExperience((s) => s.cinema.model);
  const { t } = useI18n();
  const label = model ? t.portal.model(MODELS[model].name) : '';
  const leadMs = useExperience((s) => s.cinema.leadMs);
  const spaceReady = useExperience((s) => s.spaceReady);
  const root = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const active = phase !== 'idle';

  useEffect(() => {
    const el = root.current;
    const holder = host.current;
    if (!active || !el || !holder) return;
    const { cinemaCover, cinemaClipDone, cinemaClipFailed } = useExperience.getState();
    let coverTimer = 0;
    let started = false;
    // Cuando el velo ya cubre la portada, la escena cambia detrás.
    const start = (fade: number, coverAt = fade + 40) => {
      if (started) return;
      started = true;
      el.dataset.started = '';
      coverTimer = window.setTimeout(cinemaCover, coverAt);
    };

    if (!clip) {
      // Sin video: fundido al fondo del estudio mientras la portada se acerca a la casa.
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const lead = window.setTimeout(() => start(FADE_IN_SOFT_MS), reduce ? 16 : SOFT_LEAD_MS);
      return () => {
        window.clearTimeout(lead);
        window.clearTimeout(coverTimer);
        delete el.dataset.started;
      };
    }

    const v = preloadClip(clip, 'auto');
    holder.appendChild(v);
    v.defaultPlaybackRate = CLIP_RATE;
    v.playbackRate = CLIP_RATE;
    const onPlaying = () => {
      // La escena 3D se monta a mitad del vuelo, no al arrancar: montar la maqueta ocupa el hilo
      // principal ~0.1 s, y un video ya en marcha lo sigue reproduciendo el compositor sin tirón
      // (al arrancar sí se notaba). Aun así queda de sobra antes del último cuadro.
      const flight = Number.isFinite(v.duration) ? (v.duration / CLIP_RATE) * 1000 : 0;
      start(FADE_IN_MS, Math.max(FADE_IN_MS + 40, flight * 0.4));
      // En móvil el video arranca con el mismo recorte que la portada (foco en las casas, 72 %) y
      // se centra mientras vuela: el último cuadro queda centrado, como la maqueta 3D.
      // (El clip vertical de teléfonos ya viene centrado en la casa: sin corrimiento.)
      const portrait = v.videoHeight > v.videoWidth;
      if (portrait) v.style.objectPosition = '50% 50%';
      else if (window.innerWidth < 640 && Number.isFinite(v.duration)) {
        const secs = Math.max(0.4, v.duration / CLIP_RATE - 0.25);
        v.style.transition = `object-position ${secs}s cubic-bezier(0.45, 0, 0.25, 1)`;
        v.style.objectPosition = '50% 50%';
      }
    };
    const onEnded = () => cinemaClipDone();
    // Falla o tarda en arrancar: entrada suave (el clip pasa a null y este efecto se rehace).
    const onError = () => cinemaClipFailed();
    // La portada primero rebobina su recorrido hasta el cuadro 1 (= primer cuadro del vuelo).
    const slow = window.setTimeout(() => {
      if (!started) cinemaClipFailed();
    }, START_TIMEOUT_MS + leadMs);
    v.addEventListener('playing', onPlaying);
    v.addEventListener('ended', onEnded);
    v.addEventListener('error', onError);
    try {
      v.currentTime = 0;
    } catch {
      /* sin metadatos todavía: arranca desde 0 de todos modos */
    }
    const play = () => {
      if (v.error) return onError();
      void v.play().catch((e: unknown) => {
        // AbortError: el velo se cerró antes de arrancar; cualquier otro, se sigue sin video.
        if (!(e instanceof DOMException && e.name === 'AbortError')) onError();
      });
    };
    const lead = window.setTimeout(play, leadMs);

    return () => {
      window.clearTimeout(slow);
      window.clearTimeout(lead);
      v.style.transition = '';
      v.style.objectPosition = '';
      v.removeEventListener('playing', onPlaying);
      v.removeEventListener('ended', onEnded);
      v.removeEventListener('error', onError);
      window.clearTimeout(coverTimer);
      v.pause();
      v.remove();
      delete el.dataset.started;
    };
    // (leadMs solo cuenta al arrancar.)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, clip]);

  const loading = phase === 'covered' && clipDone && !spaceReady;

  return (
    <div
      ref={root}
      className="cine-veil"
      data-phase={phase}
      data-clip={clip ? '' : undefined}
      aria-hidden={!active}
      // Mientras cubre la pantalla absorbe los clicks (una sola transición a la vez).
      style={{ pointerEvents: phase === 'playing' || phase === 'covered' ? 'auto' : 'none' }}
    >
      <div ref={host} className="cine-veil__media" />
      <div className={`cine-veil__label ${loading || (phase === 'covered' && !clip) ? 'is-on' : ''}`}>
        <span className="eyebrow">Bosque Alto</span>
        <span className="font-display">{label}</span>
        {loading && <span className="cine-veil__hint">{t.portal.preparing}</span>}
      </div>
      <div className="sr-only" aria-live="polite">
        {phase === 'covered' ? t.portal.entering(label) : ''}
      </div>
    </div>
  );
}
