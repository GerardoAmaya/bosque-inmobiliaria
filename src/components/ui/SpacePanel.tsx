'use client';
// Panel de la casa abierta: lo esencial y nada más (nombre, precio, medidas, modo de vista y la
// acción principal). Los espacios se recorren desde la barra inferior (RoomTour) o tocando los
// puntos de la maqueta.
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '@/i18n/client';
import { useViewerLayout } from '@/lib/layout';
import { MODELS, UNIT_BY_ID, unitsOfModel } from '@/lib/inventory';
import { roomSize, SPACES } from '@/lib/spaces';
import { useExperience } from '@/lib/store';
import { RoomTour } from './RoomTour';

const ease = [0.22, 1, 0.36, 1] as const;

type Mode = '3d' | 'plan' | 'measure';
const MODES: Mode[] = ['3d', 'plan', 'measure'];

export function SpacePanel() {
  const stage = useExperience((s) => s.stage);
  const unitId = useExperience((s) => s.unitId);
  const space = useExperience((s) => s.space);
  const measuring = useExperience((s) => s.measuring);
  const setMeasuring = useExperience((s) => s.setMeasuring);
  const setStage = useExperience((s) => s.setStage);
  const goShowroom = useExperience((s) => s.goShowroom);
  const setAdvisorOpen = useExperience((s) => s.setAdvisorOpen);
  const { t, fmt } = useI18n();
  const layout = useViewerLayout();

  if (!space) return null;
  const model = MODELS[space];
  const def = SPACES[space];
  const unit = unitId ? UNIT_BY_ID.get(unitId) : null;
  const homes = unitsOfModel(space);
  const available = homes.filter((u) => u.status === 'available');
  const from = available.length ? Math.min(...available.map((u) => u.price)) : null;
  const mode: Mode = stage === 'plan' ? 'plan' : measuring ? 'measure' : '3d';

  const setMode = (m: Mode) => {
    if (m === 'plan') {
      setMeasuring(false);
      setStage('plan');
    } else {
      if (stage !== 'space') setStage('space');
      setMeasuring(m === 'measure' && mode !== 'measure');
    }
  };

  const specs = [
    t.space.area(model.area),
    t.space.land(unit?.land ?? model.land),
    t.space.bedrooms(model.bedrooms),
    t.space.baths(model.baths),
    t.space.parking(model.parking),
    ...(def.storeys ? [t.space.storeys] : []),
  ];
  // En el plano: área de espacios por planta (las cotas detalladas están sobre el dibujo).
  const perLevel = def.storeys?.levels.map((l) => ({
    name: t.data.levels[l.id],
    area: def.rooms.filter((r) => (r.level ?? 'baja') === l.id).reduce((t, r) => t + roomSize(r).area, 0),
  }));

  // Teléfonos y tabletas en vertical (y teléfonos en horizontal): hoja plegable; la maqueta manda.
  if (layout !== 'desktop') {
    return (
      <>
        <SpaceSheet
          key={layout}
          side={layout === 'phone-land'}
          name={model.name}
          price={unit ? fmt.usd(unit.price) : from ? fmt.usd(from) : t.space.soldOut}
          priceNote={!unit && from ? t.space.from : null}
          eyebrow={unit ? t.space.unitEyebrow(unit.id, t.data.status[unit.status]) : t.data.models[space].tagline}
          available={unit ? null : t.space.available(available.length)}
          specs={specs}
          mode={mode}
          setMode={setMode}
          perLevel={mode === 'plan' && perLevel ? perLevel.map((l) => `${l.name}: ${fmt.dec(l.area, 0)} m²`).join(' · ') : null}
          onQuote={() => setAdvisorOpen(true)}
          onBack={goShowroom}
        />
        <RoomTour />
      </>
    );
  }

  return (
    <>
      <motion.aside
        initial={{ opacity: 0, x: 32 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: 32 }}
        transition={{ duration: 0.7, ease, delay: 0.15 }}
        className="space-panel glass pointer-events-auto fixed right-4 bottom-[5.25rem] z-30 w-[calc(100%-2rem)] max-w-[22rem] p-5 sm:top-28 sm:right-8 sm:bottom-auto sm:p-6"
      >
        <p className="eyebrow">{unit ? t.space.unitEyebrow(unit.id, t.data.status[unit.status]) : t.data.models[space].tagline}</p>
        <h2 className="font-display mt-2 text-[2.4rem] leading-none text-mist-100 sm:text-[2.9rem]">{model.name}</h2>

        <p className="mt-3 flex items-baseline gap-2 text-sm text-mist-300">
          <span className="font-display text-[1.45rem] leading-none text-mist-100 tabular-nums">
            {unit ? fmt.usd(unit.price) : from ? fmt.usd(from) : t.space.soldOut}
          </span>
          {!unit && from && <span>{t.space.from}</span>}
          {!unit && <span className="ml-auto text-xs">{t.space.available(available.length)}</span>}
        </p>

        <p className="mt-3 text-[0.8rem] leading-relaxed text-mist-300">
          {specs.map((s, i) => (
            <span key={s}>
              {i > 0 && <span aria-hidden> · </span>}
              <span className="whitespace-nowrap">{s}</span>
            </span>
          ))}
        </p>

        <div className="view-seg mt-5" role="radiogroup" aria-label={t.space.viewLabel}>
          {MODES.map((m) => (
            <button key={m} type="button" role="radio" aria-checked={mode === m} className={`view-seg__btn ${mode === m ? 'is-on' : ''}`} onClick={() => setMode(m)}>
              {t.space.modes[m]}
            </button>
          ))}
        </div>

        {mode === 'measure' && <p className="mt-3 text-xs text-portal">{t.space.measureHint}</p>}
        {mode === 'plan' && perLevel && (
          <p className="mt-3 text-xs text-mist-300">
            {perLevel.map((l, i) => (
              <span key={l.name}>
                {i > 0 && ' · '}
                {l.name}: <span className="tabular-nums text-mist-100">{fmt.dec(l.area, 0)} m²</span>
              </span>
            ))}
          </p>
        )}

        <button type="button" className="btn btn-primary mt-5 w-full" onClick={() => setAdvisorOpen(true)}>
          {t.space.quote}
        </button>
        <button type="button" className="mt-3 w-full text-center text-xs text-mist-300 transition hover:text-mist-100" onClick={goShowroom}>
          {t.space.back}
        </button>
      </motion.aside>
      <RoomTour />
    </>
  );
}

/**
 * Hoja de la casa en teléfonos y tabletas: plegada muestra el nombre, el precio y las vistas
 * (Maqueta / Plano / Medir); el asa (tocar o deslizar hacia arriba) la expande con la ficha,
 * "Cotizar" y "Volver"; deslizar hacia abajo o tocar de nuevo la pliega. En horizontal va a la
 * derecha. Su alto plegado queda en --sheet-h (el recorrido se apoya encima).
 */
function SpaceSheet(props: {
  side: boolean;
  name: string;
  price: string;
  priceNote: string | null;
  eyebrow: string;
  available: string | null;
  specs: string[];
  mode: Mode;
  setMode: (m: Mode) => void;
  perLevel: string | null;
  onQuote: () => void;
  onBack: () => void;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLElement>(null);
  const drag = useRef<{ y: number } | null>(null);
  /** Un deslizamiento ya cambió la hoja: el click que le sigue no la vuelve a cambiar. */
  const swiped = useRef(false);

  // Alto plegado y estado (para el recorrido y el encuadre de la maqueta).
  useEffect(() => {
    const el = root.current;
    const html = document.documentElement;
    if (!el) return;
    html.dataset.sheet = open ? 'open' : 'closed';
    // Marca de tiempo: mientras la hoja se pliega o despliega no se reencuadra la maqueta.
    html.dataset.sheetAt = String(Date.now());
    if (!open && typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => html.style.setProperty('--sheet-h', `${Math.round(el.offsetHeight)}px`));
      ro.observe(el);
      return () => ro.disconnect();
    }
  }, [open]);
  useEffect(
    () => () => {
      delete document.documentElement.dataset.sheet;
      delete document.documentElement.dataset.sheetAt;
      document.documentElement.style.removeProperty('--sheet-h');
    },
    [],
  );

  const onDown = (e: React.PointerEvent) => {
    drag.current = { y: e.clientY };
    swiped.current = false;
  };
  const onUp = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    const dy = e.clientY - d.y;
    if (Math.abs(dy) > 28) {
      swiped.current = true;
      setOpen(dy < 0);
    }
  };

  return (
    <motion.aside
      ref={root}
      initial={{ opacity: 0, y: props.side ? 0 : 24, x: props.side ? 24 : 0 }}
      animate={{ opacity: 1, y: 0, x: 0 }}
      exit={{ opacity: 0, y: props.side ? 0 : 24, x: props.side ? 24 : 0 }}
      transition={{ duration: 0.45, ease, delay: 0.1 }}
      className={`space-panel space-sheet glass pointer-events-auto ${props.side ? 'space-sheet--side' : ''}`}
      data-expanded={open}
    >
      <button
        type="button"
        className="space-sheet__grab"
        aria-expanded={open}
        aria-controls="space-sheet-more"
        aria-label={open ? t.space.less : t.space.more}
        onClick={() => {
          if (!swiped.current) setOpen((o) => !o);
          swiped.current = false;
        }}
        onPointerDown={onDown}
        onPointerUp={onUp}
      >
        <span className="space-sheet__grip" aria-hidden />
        <span className="space-sheet__head">
          <span className="space-sheet__name font-display">{props.name}</span>
          <span className="space-sheet__price">
            <span className="font-display tabular-nums">{props.price}</span>
            {props.priceNote && <span className="space-sheet__note">{props.priceNote}</span>}
          </span>
          <svg className="space-sheet__chev" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M3.5 10 8 5.5l4.5 4.5" />
          </svg>
        </span>
      </button>

      <div className="view-seg space-sheet__seg" role="radiogroup" aria-label={t.space.viewLabel}>
        {MODES.map((m) => (
          <button key={m} type="button" role="radio" aria-checked={props.mode === m} className={`view-seg__btn ${props.mode === m ? 'is-on' : ''}`} onClick={() => props.setMode(m)}>
            {t.space.modes[m]}
          </button>
        ))}
      </div>
      {props.mode === 'measure' && <p className="space-sheet__hint">{t.space.measureHint}</p>}

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id="space-sheet-more"
            key="more"
            className="space-sheet__more"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.32, ease }}
          >
            <div className="space-sheet__inner">
              <p className="eyebrow">{props.eyebrow}</p>
              {props.available && <p className="space-sheet__avail">{props.available}</p>}
              <p className="space-sheet__specs">
                {props.specs.map((s, i) => (
                  <span key={s}>
                    {i > 0 && <span aria-hidden> · </span>}
                    <span className="whitespace-nowrap">{s}</span>
                  </span>
                ))}
              </p>
              {props.perLevel && <p className="space-sheet__levels tabular-nums">{props.perLevel}</p>}
              <div className="space-sheet__actions">
                <button type="button" className="btn btn-primary" onClick={props.onQuote}>
                  {t.space.quote}
                </button>
                <button type="button" className="space-sheet__back" onClick={props.onBack}>
                  {t.space.back}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.aside>
  );
}
