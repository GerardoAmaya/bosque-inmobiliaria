'use client';
// Navegador de plantas ("ascensor") de las casas de dos plantas, sobre la maqueta 3D: vertical a la
// izquierda en escritorio; en teléfonos y tabletas en vertical, una píldora horizontal pequeña
// arriba a la izquierda (2 · 1) bajo el encabezado. "2 · Planta alta" arriba (la casa
// armada) y "1 · Planta baja" abajo (la planta alta se levanta y deja ver la baja). Un indicador
// se desliza a la planta activa. Teclado: RePág / AvPág (y flechas dentro del control).
// No se muestra en las casas de una planta ni en el plano 2D (ahí se ven las dos lado a lado).
import '@/styles/hero.css';
import { useEffect, useRef } from 'react';
import { useI18n } from '@/i18n/client';
import { useViewerLayout } from '@/lib/layout';
import { FLOORS, hasStoreys } from '@/lib/levels';
import { useExperience } from '@/lib/store';

export function FloorSwitch() {
  const space = useExperience((s) => s.space);
  const stage = useExperience((s) => s.stage);
  const level = useExperience((s) => s.level);
  const setLevel = useExperience((s) => s.setLevel);
  const advisorOpen = useExperience((s) => s.advisorOpen);
  const root = useRef<HTMLDivElement>(null);
  const { t } = useI18n();
  const show = hasStoreys(space) && stage === 'space';
  const pill = useViewerLayout() !== 'desktop';

  // RePág sube a la planta alta, AvPág baja a la planta baja.
  useEffect(() => {
    if (!show || advisorOpen) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (e.key === 'PageUp') setLevel('alta');
      else if (e.key === 'PageDown') setLevel('baja');
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [show, advisorOpen, setLevel]);

  if (!show) return null;
  const idx = Math.max(0, FLOORS.findIndex((f) => f.id === level));
  const thumb = <span className="floor-nav__thumb" style={{ transform: pill ? `translateX(${idx * 100}%)` : `translateY(${idx * 100}%)` }} aria-hidden />;
  const buttons = FLOORS.map((f) => (
    <button
      key={f.id}
      type="button"
      role="radio"
      aria-checked={level === f.id}
      tabIndex={level === f.id ? 0 : -1}
      className={`floor-nav__btn ${level === f.id ? 'is-on' : ''}`}
      onClick={() => setLevel(f.id)}
      title={`${t.data.levels[f.id]} (${t.floors.keys[f.id]})`}
      aria-label={pill ? t.data.levels[f.id] : undefined}
    >
      <span className="floor-nav__n">{f.n}</span>
      {!pill && <span className="floor-nav__label">{t.data.levels[f.id]}</span>}
    </button>
  ));
  return (
    <div
      ref={root}
      className={`floor-nav ${pill ? 'floor-nav--pill' : ''}`}
      role="radiogroup"
      aria-label={t.floors.label}
      onKeyDown={(e) => {
        const to = e.key === 'ArrowUp' || (pill && e.key === 'ArrowLeft') ? 0 : e.key === 'ArrowDown' || (pill && e.key === 'ArrowRight') ? 1 : -1;
        if (to < 0) return;
        e.preventDefault();
        e.stopPropagation();
        setLevel(FLOORS[to].id);
        root.current?.querySelectorAll<HTMLButtonElement>('.floor-nav__btn')[to]?.focus();
      }}
    >
      {pill && (
        <span className="floor-nav__cap" aria-hidden>
          {t.floors.short}
        </span>
      )}
      {pill ? (
        <span className="floor-nav__track">
          {thumb}
          {buttons}
        </span>
      ) : (
        <>
          {thumb}
          {buttons}
        </>
      )}
    </div>
  );
}
