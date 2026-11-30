'use client';
// Sección Modelos: la maqueta 3D real de cada casa sobre una mesa giratoria (lienzo compartido).
// Los nombres de las casas son a la vez el título y el selector; al cambiar, la casa se hunde en
// la mesa y la siguiente sube. Al lado, solo lo esencial: lema, una línea de datos, precio y una
// acción principal.
import { AnimatePresence, motion } from 'motion/react';
import { type KeyboardEvent, useEffect, useId, useRef } from 'react';
import { useI18n } from '@/i18n/client';
import { MODEL_ORDER, MODELS, type ModelId, unitsOfModel } from '@/lib/inventory';
import { SPACES } from '@/lib/spaces';
import { useExperience } from '@/lib/store';
import { useLanding } from './landing-store';
import { clickPoint } from './point';
import { AnimatedUSD, EASE, Eyebrow, Magnetic, useReduce } from './primitives';
import { scrollToSection } from './smooth-scroll';
import { runtime } from './three/runtime';
import { Stage3D } from './three/Stage3D';
import { TurntableScene } from './three/TurntableScene';

const storeys = (id: ModelId) => SPACES[id].storeys?.levels.length ?? 1;

const STATS = Object.fromEntries(
  MODEL_ORDER.map((id) => {
    const av = unitsOfModel(id).filter((u) => u.status === 'available');
    return [id, { from: av.length ? Math.min(...av.map((u) => u.price)) : null, available: av.length }];
  }),
) as Record<ModelId, { from: number | null; available: number }>;


/** Indicador de grados de la mesa (se actualiza fuera de React mientras está en pantalla). */
function AngleReadout() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      if (ref.current && runtime.onScreen.models) ref.current.textContent = `${String(Math.round(runtime.turntable.angle)).padStart(3, '0')}°`;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <span ref={ref} className="tabular-nums">
      000°
    </span>
  );
}

export function Models() {
  const reduce = useReduce();
  const uid = useId();
  const { t, fmt } = useI18n();
  const current = useLanding((s) => s.model);
  const setModel = useLanding((s) => s.setModel);
  const lifted = useLanding((s) => s.lifted);
  const setLifted = useLanding((s) => s.setLifted);
  const setLotModel = useLanding((s) => s.setLotModel);
  const openModel = useExperience((s) => s.openModel);
  const tabs = useRef<Partial<Record<ModelId, HTMLButtonElement | null>>>({});
  const drag = useRef({ x: 0, t: 0, v: 0, id: -1 });
  const info = MODELS[current];
  const stats = STATS[current];
  const two = storeys(current) > 1;

  const select = (id: ModelId, focus = false) => {
    if (id !== current) setModel(id);
    if (focus) tabs.current[id]?.focus();
  };

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = MODEL_ORDER.indexOf(current);
    const n = MODEL_ORDER.length;
    const next = ({ ArrowRight: (i + 1) % n, ArrowDown: (i + 1) % n, ArrowLeft: (i - 1 + n) % n, ArrowUp: (i - 1 + n) % n, Home: 0, End: n - 1 } as Record<string, number>)[e.key];
    if (next === undefined) return;
    e.preventDefault();
    select(MODEL_ORDER[next], true);
  };

  // Arrastre de la maqueta (horizontal; el scroll vertical del dedo sigue funcionando).
  const tt = runtime.turntable;
  const pointer = {
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      drag.current = { x: e.clientX, t: performance.now(), v: 0, id: e.pointerId };
      tt.dragging = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      runtime.invalidate();
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      const d = drag.current;
      if (!tt.dragging || e.pointerId !== d.id) return;
      const now = performance.now();
      const dx = e.clientX - d.x;
      d.v = dx / Math.max(1, now - d.t);
      d.x = e.clientX;
      d.t = now;
      tt.dragDx += dx;
      runtime.invalidate();
    },
    onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerId !== drag.current.id) return;
      tt.dragging = false;
      tt.releaseV = performance.now() - drag.current.t < 80 ? drag.current.v : 0;
      runtime.invalidate();
    },
    onPointerCancel: () => {
      tt.dragging = false;
    },
    onPointerEnter: (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === 'mouse') tt.hover = true;
      runtime.invalidate();
    },
    onPointerLeave: () => {
      tt.hover = false;
      runtime.invalidate();
    },
    onKeyDown: (e: KeyboardEvent<HTMLDivElement>) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      tt.releaseV = e.key === 'ArrowLeft' ? -0.9 : 0.9;
      runtime.invalidate();
    },
  };

  return (
    <section id="modelos" className="models" aria-labelledby={`${uid}-title`}>
      <div className="models__stage">
        <Stage3D
          name="models"
          className="models__view"
          tabIndex={0}
          role="img"
          aria-label={t.models.stageAria(info.name)}
          {...pointer}
        >
          <TurntableScene />
        </Stage3D>
        <div className="models__hud" aria-hidden>
          <span className="models__hud-angle">
            <AngleReadout />
          </span>
          <span className="models__hud-sep" />
          <span className="models__hud-hint">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
              <path d="M4 12h16M7 9l-3 3 3 3M17 9l3 3-3 3" />
            </svg>
            {t.models.drag}
          </span>
        </div>
        <AnimatePresence>
          {two && (
            <motion.button
              key="lift"
              type="button"
              className="models__lift"
              aria-pressed={lifted}
              onClick={() => setLifted(!lifted)}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0, transition: { delay: 0.9, duration: 0.5, ease: EASE } }}
              exit={{ opacity: 0, y: 6, transition: { duration: 0.2 } }}
            >
              <span className="models__lift-icon" aria-hidden>
                <i />
                <i />
              </span>
              <span className="models__lift-t">{lifted ? t.models.liftDown : t.models.liftUp}</span>
              <span className="models__lift-k">{t.models.liftHint}</span>
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      <div className="wrap models__grid">
        <div className="models__side">
          <Eyebrow n="02">{t.models.eyebrow}</Eyebrow>
          <h2 id={`${uid}-title`} className="sr-only">
            {t.models.srTitle}
          </h2>
          <div role="tablist" aria-label={t.models.tablist} aria-orientation="vertical" className="mnames" onKeyDown={onKey}>
            {MODEL_ORDER.map((id, i) => {
              const on = id === current;
              return (
                <button
                  key={id}
                  ref={(el) => {
                    tabs.current[id] = el;
                  }}
                  type="button"
                  role="tab"
                  id={`${uid}-tab-${id}`}
                  aria-selected={on}
                  aria-controls={`${uid}-panel`}
                  tabIndex={on ? 0 : -1}
                  className={`mname ${on ? 'is-on' : ''}`}
                  onClick={() => select(id)}
                >
                  <span className="mname__n">{String(i + 1).padStart(2, '0')}</span>
                  <span className="mname__t font-display">{MODELS[id].name}</span>
                  <span className="mname__m">{MODELS[id].area} m²</span>
                  {on && <motion.span layoutId={`${uid}-mark`} className="mname__mark" transition={{ type: 'spring', stiffness: 380, damping: 34 }} aria-hidden />}
                </button>
              );
            })}
          </div>

          <div role="tabpanel" id={`${uid}-panel`} aria-labelledby={`${uid}-tab-${current}`} className="minfo">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={current}
                initial={reduce ? false : 'hide'}
                animate="show"
                exit="out"
                variants={{
                  hide: {},
                  show: { transition: { staggerChildren: 0.07, delayChildren: 0.2 } },
                  out: { opacity: 0, transition: { duration: 0.18 } },
                }}
              >
                {[
                  <p key="tag" className="minfo__tag font-display">
                    {t.data.models[current].tagline}.
                  </p>,
                  <p key="spec" className="minfo__spec">
                    {t.models.spec(info.area, info.bedrooms, info.baths, fmt.num(info.baths), storeys(current))}
                  </p>,
                  <p key="price" className="minfo__price">
                    <span className="minfo__from">{stats.from ? t.models.from : t.models.basePrice}</span>
                    <strong className="font-display">
                      <AnimatedUSD value={stats.from ?? info.basePrice} />
                    </strong>
                    <span className="minfo__avail">
                      <i className="status-dot" data-status={stats.available ? 'available' : 'sold'} aria-hidden />
                      {stats.available ? t.models.available(stats.available) : t.models.soldOut}
                    </span>
                  </p>,
                ].map((el) => (
                  <span key={el.key} className="minfo__mask">
                    <motion.span
                      className="block"
                      variants={{ hide: { y: '110%' }, show: { y: '0%', transition: { duration: 0.8, ease: EASE } } }}
                    >
                      {el}
                    </motion.span>
                  </span>
                ))}
              </motion.div>
            </AnimatePresence>
            <div className="minfo__actions">
              <Magnetic>
                <button type="button" className="btn btn-primary btn-lg" onClick={(e) => openModel(current, clickPoint(e))}>
                  {t.models.explore}
                  <span className="btn__arrow" aria-hidden>
                    →
                  </span>
                </button>
              </Magnetic>
              <a
                href="#disponibilidad"
                className="quiet-link"
                onClick={(e) => {
                  e.preventDefault();
                  setLotModel(current);
                  scrollToSection('disponibilidad');
                }}
              >
                {t.models.lots}
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
