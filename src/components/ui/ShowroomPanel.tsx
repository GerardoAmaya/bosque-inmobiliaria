'use client';
// Texto de la portada + selector de modelos (sincronizado con los puntos de la calle).
// La entrada es escalonada: rótulo, título letra por letra, bajada y las filas del selector,
// cuyos filetes se dibujan de izquierda a derecha. Si la portada tiene intro aérea
// (store.heroIntro), espera a que termine (con un tope de seguridad de 9 s).
import { motion, type Variants } from 'motion/react';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { COMPACT_HERO } from '@/components/scene/clips';
import { SplitText } from '@/components/landing/primitives';
import { useI18n } from '@/i18n/client';
import { MODEL_ORDER, MODELS, PROJECT, UNITS, unitsOfModel } from '@/lib/inventory';
import { useExperience } from '@/lib/store';

const ease = [0.22, 1, 0.36, 1] as const;


const fade: Variants = {
  hide: { opacity: 0, y: 14 },
  show: (d: number) => ({ opacity: 1, y: 0, transition: { duration: 0.9, delay: d, ease } }),
};
const rule: Variants = {
  hide: { scaleX: 0 },
  show: (d: number) => ({ scaleX: 1, transition: { duration: 1.1, delay: d, ease } }),
};
const rise: Variants = {
  hide: { y: '115%' },
  show: (d: number) => ({ y: '0%', transition: { duration: 0.9, delay: d, ease } }),
};

/** Red de seguridad: si la intro de la portada nunca avisa, el texto entra igual. */
const INTRO_SAFETY_MS = 9000;
const subscribeCompact = (cb: () => void) => {
  const m = window.matchMedia(COMPACT_HERO);
  m.addEventListener('change', cb);
  return () => m.removeEventListener('change', cb);
};
function useIntroDone() {
  const intro = useExperience((s) => s.heroIntro);
  // Portada compacta: la intro corre solo en la franja de arriba; el texto, debajo, entra ya
  // (si esperara, la pantalla quedaría vacía bajo la franja durante la intro).
  const compact = useSyncExternalStore(subscribeCompact, () => window.matchMedia(COMPACT_HERO).matches, () => false);
  const [timedOut, setTimedOut] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setTimedOut(true), INTRO_SAFETY_MS);
    return () => window.clearTimeout(t);
  }, []);
  return intro === 'done' || timedOut || compact;
}

export function ShowroomPanel() {
  const hoverModel = useExperience((s) => s.hoverModel);
  const setHoverModel = useExperience((s) => s.setHoverModel);
  const openModel = useExperience((s) => s.openModel);
  const setAdvisorOpen = useExperience((s) => s.setAdvisorOpen);
  const play = useIntroDone();
  const { t, fmt } = useI18n();

  const models = useMemo(
    () =>
      MODEL_ORDER.map((id) => {
        const available = unitsOfModel(id).filter((u) => u.status === 'available');
        return { id, info: MODELS[id], available: available.length, from: available.length ? Math.min(...available.map((u) => u.price)) : null };
      }),
    [],
  );
  const availableTotal = useMemo(() => UNITS.filter((u) => u.status === 'available').length, []);
  const state = play ? 'show' : 'hide';
  // Tiempos de la coreografía (s): el título dura ~1.1 s; el selector entra mientras termina.
  const T = { eyebrow: 0.05, title: 0.18, lead: 0.85, pick: 1.0 };

  return (
    <motion.div className="hero-panel" initial="hide" animate={state}>
      <motion.p className="hero-panel__eyebrow" variants={fade} custom={T.eyebrow}>
        <span className="hero-panel__dot" aria-hidden />
        {t.hero.eyebrow(PROJECT.location, t.data.delivery)}
      </motion.p>
      <SplitText
        as="h1"
        id="hero-title"
        className="font-display hero-panel__title"
        play={play}
        delay={T.title}
        stagger={0.022}
        lineGap={0.12}
        lines={[{ text: t.hero.title[0] }, { text: t.hero.title[1], em: true }]}
      />
      <motion.p className="hero-panel__lead" variants={fade} custom={T.lead}>
        {t.hero.lead(PROJECT.homes, PROJECT.location.split(',')[0])}
      </motion.p>

      <div className="hero-pick">
        <motion.p className="hero-pick__head" variants={fade} custom={T.pick}>
          <span>{t.hero.pick}</span>
          <span className="hero-pick__count">
            {t.hero.count(availableTotal, PROJECT.homes)}
          </span>
        </motion.p>
        <ul className="hero-pick__list" onMouseLeave={() => setHoverModel(null)}>
          {models.map((m, i) => {
            const d = T.pick + 0.08 + i * 0.09;
            return (
              <li key={m.id} className="hero-pick__item">
                <motion.span className="hero-pick__rule" variants={rule} custom={d} aria-hidden />
                <button
                  type="button"
                  onMouseEnter={() => setHoverModel(m.id)}
                  onFocus={() => setHoverModel(m.id)}
                  onBlur={() => setHoverModel(null)}
                  onClick={(e) => openModel(m.id, { x: e.clientX || window.innerWidth / 2, y: e.clientY || window.innerHeight / 2 })}
                  className={`hero-row ${hoverModel === m.id ? 'is-active' : ''}`}
                  aria-label={t.hero.rowAria(m.info.name, m.info.area, m.info.bedrooms, m.from ? fmt.usd(m.from) : null)}
                >
                  <span className="hero-row__mask">
                    <motion.span className="hero-row__inner" variants={rise} custom={d + 0.1}>
                      <span className="hero-row__n">{String(i + 1).padStart(2, '0')}</span>
                      <span className="hero-row__name font-display">{m.info.name}</span>
                      <span className="hero-row__meta">
                        {t.hero.rowMeta(m.info.area, m.info.bedrooms)}
                      </span>
                      <span className="hero-row__price">{m.from ? fmt.usd(m.from) : t.hero.soldOut}</span>
                      <span className="hero-row__go" aria-hidden>
                        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M5 12h14M13 6l6 6-6 6" />
                        </svg>
                      </span>
                    </motion.span>
                  </span>
                </button>
              </li>
            );
          })}
          <li className="hero-pick__item" aria-hidden>
            <motion.span className="hero-pick__rule" variants={rule} custom={T.pick + 0.08 + 3 * 0.09} />
          </li>
        </ul>
        <motion.button type="button" className="hero-pick__ask" variants={fade} custom={T.pick + 0.55} onClick={() => setAdvisorOpen(true)}>
          {t.hero.ask} <span>{t.hero.askCta}</span>
        </motion.button>
      </div>
    </motion.div>
  );
}
