'use client';
// Sección Proceso: de la reserva a las llaves. En escritorio la sección queda fija y los pasos
// avanzan en horizontal con el scroll (una línea de progreso los une); el último panel es el
// avance de obra. En móvil, los pasos van en vertical con un riel que se llena.
import { motion, useMotionValueEvent, useScroll, useSpring, useTransform } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '@/i18n/client';
import { Eyebrow, SplitText, useReduce } from './primitives';

/** Pasos de compra: los textos están en el diccionario (t.process.steps), en este orden. */
const STEP_COUNT = 4;

const WORKS = [
  { k: 'earthworks', v: 100 },
  { k: 'utilities', v: 68 },
  { k: 'clubhouse', v: 34 },
  { k: 'homes', v: 22 },
] as const;

function useWide() {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const m = window.matchMedia('(min-width: 1024px)');
    const on = () => setWide(m.matches);
    on();
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return wide;
}

export function Process() {
  const reduce = useReduce();
  const wide = useWide();
  const { locale, t, fmt } = useI18n();
  const STEPS = t.process.steps;
  const root = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [shift, setShift] = useState(0);
  // Pausa al final: con el último panel (avance de obra) a la vista, la sección se queda quieta
  // este tramo de scroll antes de soltar, para que dé tiempo de leerlo.
  const [hold, setHold] = useState(0);
  const travel = shift > 0 ? shift / (shift + hold) : 1;
  const { scrollYProgress } = useScroll({ target: root, offset: ['start start', 'end end'] });
  const p = useSpring(scrollYProgress, { stiffness: 160, damping: 30, mass: 0.4 });
  const x = useTransform(p, (v) => -Math.min(1, v / travel) * shift);
  const fill = useTransform(p, (v) => Math.min(1, v / (travel * 0.92)));
  const [reached, setReached] = useState(0);
  useMotionValueEvent(scrollYProgress, 'change', (raw) => {
    const v = Math.min(1, raw / travel);
    const n = Math.min(STEP_COUNT + 1, Math.floor(v * (STEP_COUNT + 0.6)) + 1);
    if (n !== reached) setReached(n);
  });

  useEffect(() => {
    const measure = () => {
      const t = track.current;
      if (!t) return;
      setShift(Math.max(0, t.scrollWidth - window.innerWidth));
      setHold(Math.round(window.innerHeight * 0.75));
    };
    measure();
    window.addEventListener('resize', measure);
    document.fonts?.ready.then(measure).catch(() => {});
    return () => window.removeEventListener('resize', measure);
    // (locale: el ancho de la pista cambia con el idioma.)
  }, [wide, locale]);

  const horizontal = wide && !reduce;

  return (
    <section ref={root} id="proceso" className={`proc ${horizontal ? 'is-h' : ''}`} aria-labelledby="proc-title" style={horizontal ? { height: `calc(100svh + ${shift + hold}px)` } : undefined}>
      <div className="proc__sticky">
        <div className="wrap proc__head">
          <Eyebrow n="06">{t.process.eyebrow}</Eyebrow>
          <SplitText id="proc-title" className="font-display proc__title" lines={[{ text: t.process.title[0] }, { text: t.process.title[1], em: true }]} />
        </div>
        <div className="proc__rail wrap" aria-hidden>
          <span className="proc__rail-line">
            <motion.span style={{ scaleX: horizontal ? fill : 1 }} />
          </span>
        </div>
        <motion.div ref={track} className="proc__track" style={horizontal ? { x } : undefined}>
          <ol className="proc__steps">
            {STEPS.map((s, i) => (
              <li key={i} className={`step ${!horizontal || i < reached ? 'is-on' : ''}`}>
                <span className="step__n font-display" aria-hidden>
                  {String(i + 1).padStart(2, '0')}
                </span>
                <p className="step__when">{s.when}</p>
                <h3 className="font-display step__title">{s.t}</h3>
                <p className="step__desc">{s.d}</p>
              </li>
            ))}
          </ol>
          <div className={`works ${!horizontal || reached > STEPS.length ? 'is-on' : ''}`}>
            <p className="works__title font-display">{t.process.worksTitle}</p>
            <ul>
              {WORKS.map((w) => (
                <li key={w.k}>
                  <div className="works__row">
                    <span>{t.process.works[w.k]}</span>
                    <span className="tabular-nums">{fmt.pct(w.v)}</span>
                  </div>
                  <div className="works__bar">
                    <span style={{ ['--v' as string]: w.v / 100 }} />
                  </div>
                </li>
              ))}
            </ul>
            <p className="works__note">{t.process.worksNote}</p>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
