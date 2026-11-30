'use client';
// Sección Disponibilidad: el conjunto en 3D (lienzo compartido). La sección queda fija mientras
// se desplaza: el plano cenital se levanta en maqueta, las casas suben en ola desde el acceso y
// la cámara orbita. Cada volumen tiene el color de su estado real (UNITS); el cursor muestra la
// ficha del lote y un click en una casa disponible la abre en el visor (openUnit).
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef } from 'react';
import { useI18n } from '@/i18n/client';
import { AMENITIES, MODEL_ORDER, MODELS, UNIT_BY_ID, UNITS } from '@/lib/inventory';
import { useExperience } from '@/lib/store';
import { useLanding } from './landing-store';
import { clickPoint } from './point';
import { Counter, EASE, Eyebrow, SplitText, Tilt } from './primitives';
import { runtime } from './three/runtime';
import { SitePlanScene } from './three/SitePlanScene';
import { Stage3D } from './three/Stage3D';

/** Pausa al final de la sección fija, en altos de ventana (debe coincidir con el CSS de .plan). */
const HOLD = 0.7;

export function Availability() {
  const openUnit = useExperience((s) => s.openUnit);
  const modelFilter = useLanding((s) => s.lotModel);
  const setModelFilter = useLanding((s) => s.setLotModel);
  const onlyAvailable = useLanding((s) => s.onlyAvailable);
  const setOnlyAvailable = useLanding((s) => s.setOnlyAvailable);
  const sel = useLanding((s) => s.lot);
  const setSel = useLanding((s) => s.setLot);
  const section = useRef<HTMLElement>(null);
  const pointerType = useRef('mouse');
  const { t, fmt } = useI18n();
  type AmenityKey = keyof typeof t.data.amenities;
  const amenity = (id: string) => t.data.amenities[id as AmenityKey];

  const counts = useMemo(() => {
    const list = UNITS.filter((u) => modelFilter === 'all' || u.model === modelFilter);
    return {
      available: list.filter((u) => u.status === 'available').length,
      reserved: list.filter((u) => u.status === 'reserved').length,
      sold: list.filter((u) => u.status === 'sold').length,
      total: list.length,
    };
  }, [modelFilter]);
  const unit = sel ? (UNIT_BY_ID.get(sel) ?? null) : null;

  // Progreso de la sección fija (0 al fijarse, 1 cuando las casas terminan de levantarse).
  useEffect(() => {
    const el = section.current;
    if (!el) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      // Al terminar de levantarse las casas, la sección se queda quieta este tramo antes de soltar
      // (como en Proceso), para alcanzar a ver el plano completo. El CSS suma este alto a .plan.
      const hold = window.innerHeight * HOLD;
      const span = Math.max(1, r.height - window.innerHeight - hold);
      runtime.siteplan.progress = Math.min(1, Math.max(0, -r.top / span));
    };
    const on = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', on);
      window.removeEventListener('resize', on);
    };
  }, []);

  const pickAt = (e: React.PointerEvent | React.MouseEvent, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    return runtime.siteplan.pick(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  };
  const visible = (id: string) => {
    const u = UNIT_BY_ID.get(id);
    return !!u && (modelFilter === 'all' || u.model === modelFilter) && (!onlyAvailable || u.status === 'available');
  };

  const view = {
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      pointerType.current = e.pointerType;
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType !== 'mouse') return;
      const id = pickAt(e, e.currentTarget);
      const next = id && visible(id) ? id : null;
      if (next !== useLanding.getState().lot) setSel(next);
      e.currentTarget.style.cursor = next ? 'pointer' : '';
    },
    onPointerLeave: (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === 'mouse') setSel(null);
    },
    onClick: (e: React.MouseEvent<HTMLDivElement>) => {
      const id = pickAt(e, e.currentTarget);
      if (!id || !visible(id)) {
        if (pointerType.current !== 'mouse') setSel(null);
        return;
      }
      // En pantallas táctiles el primer toque solo muestra la ficha.
      if (pointerType.current !== 'mouse' && sel !== id) {
        setSel(id);
        return;
      }
      setSel(id);
      if (UNIT_BY_ID.get(id)?.status !== 'sold') openUnit(id, { x: e.clientX, y: e.clientY });
    },
  };

  return (
    <section ref={section} id="disponibilidad" className="plan" aria-labelledby="plan-title">
      <div className="plan__sticky">
        <Stage3D name="siteplan" className="plan__view" {...view}>
          <SitePlanScene />
        </Stage3D>
        <div className="plan__labels" aria-hidden>
          {AMENITIES.map((a) => (
            <span
              key={a.id}
              ref={(el) => {
                runtime.siteplan.labels[a.id] = el;
              }}
              className="plan-label"
            >
              <span className="plan-label__t">{t.data.amenityShort[a.id as AmenityKey] ?? a.name}</span>
              <span className="plan-label__h">{amenity(a.id)?.hours ?? a.hours}</span>
            </span>
          ))}
        </div>

        <div className="plan__ui wrap">
          <header className="plan__head">
            <Eyebrow n="03">{t.availability.eyebrow}</Eyebrow>
            <SplitText id="plan-title" className="font-display plan__title" lines={[{ text: t.availability.title[0] }, { text: t.availability.title[1], em: true }]} />
            <p className="plan__counts" aria-live="polite">
              <span className="is-available">
                <b className="font-display">
                  <Counter value={counts.available} duration={1} />
                </b>{' '}
                {t.availability.available}
              </span>
              <span className="is-reserved">
                <b className="font-display">
                  <Counter value={counts.reserved} duration={1} />
                </b>{' '}
                {t.availability.reserved}
              </span>
              <span className="is-sold">
                <b className="font-display">
                  <Counter value={counts.sold} duration={1} />
                </b>{' '}
                {t.availability.sold}
              </span>
            </p>
          </header>

          <div className="plan__filters">
            <div className="seg" role="group" aria-label={t.availability.filter}>
              <button type="button" aria-pressed={modelFilter === 'all'} onClick={() => setModelFilter('all')}>
                {t.availability.all}
              </button>
              {MODEL_ORDER.map((id) => (
                <button key={id} type="button" aria-pressed={modelFilter === id} onClick={() => setModelFilter(id)}>
                  {MODELS[id].name}
                </button>
              ))}
            </div>
            <label className="switch">
              <input type="checkbox" checked={onlyAvailable} onChange={(e) => setOnlyAvailable(e.target.checked)} />
              <span className="switch__track" aria-hidden />
              {t.availability.onlyAvailable}
            </label>
          </div>

          <div className="plan__card-slot">
            <Tilt className="plan-card" max={4}>
              <div aria-live="polite">
                <AnimatePresence mode="wait" initial={false}>
                  {unit ? (
                    <motion.div key={unit.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.28, ease: EASE }}>
                      <div className="plan-card__top">
                        <p className="plan-card__id">{t.availability.house(unit.id)}</p>
                        <span className={`pill pill--${unit.status}`}>{t.data.status[unit.status]}</span>
                      </div>
                      <p className="font-display plan-card__model">{t.availability.model(MODELS[unit.model].name)}</p>
                      <p className="plan-card__line">
                        {t.availability.line(unit.status === 'sold' ? t.availability.soldPrice : fmt.usd(unit.price), unit.land, t.data.orientation[unit.orientation])}
                      </p>
                      <p className="plan-card__feature">{t.data.feature[unit.orientation]}</p>
                      {unit.status === 'sold' ? (
                        <p className="plan-card__note">{t.availability.soldNote}</p>
                      ) : (
                        <button type="button" className="btn btn-primary plan-card__cta" onClick={(e) => openUnit(unit.id, clickPoint(e))}>
                          {t.availability.explore(unit.id)}
                        </button>
                      )}
                    </motion.div>
                  ) : (
                    <motion.div key="idle" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
                      <p className="plan-card__id">{t.availability.idleTitle}</p>
                      <p className="font-display plan-card__model">
                        {t.availability.free(counts.available, counts.total)}
                      </p>
                      <p className="plan-card__note">{t.availability.idleNote}</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </Tilt>
            <ul className="plan__legend" aria-label={t.availability.legend}>
              <li>
                <i className="is-available" /> {t.data.status.available}
              </li>
              <li>
                <i className="is-reserved" /> {t.data.status.reserved}
              </li>
              <li>
                <i className="is-sold" /> {t.data.status.sold}
              </li>
            </ul>
          </div>
        </div>

        {/* Acceso por teclado y lector de pantalla: cada casa como botón (resalta la casa en 3D). */}
        <ul className="sr-only" aria-label={t.availability.srUnits}>
          {UNITS.map((u) => (
            <li key={u.id}>
              <button
                type="button"
                onFocus={() => setSel(u.id)}
                onBlur={() => setSel(null)}
                onClick={(e) => u.status !== 'sold' && openUnit(u.id, clickPoint(e))}
                aria-disabled={u.status === 'sold'}
              >
                {t.availability.srUnit(u.id, MODELS[u.model].name, t.data.status[u.status], u.status !== 'sold' ? fmt.usd(u.price) : null)}
              </button>
            </li>
          ))}
        </ul>
        <ul className="sr-only" aria-label={t.availability.srAmenities}>
          {AMENITIES.map((a) => (
            <li key={a.id}>
              {t.availability.amenityLine(amenity(a.id)?.name ?? a.name, amenity(a.id)?.description ?? a.description, amenity(a.id)?.hours ?? a.hours)}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
