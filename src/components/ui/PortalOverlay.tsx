'use client';
// Transición "Portal": un iris se cierra sobre el punto del click,
// la escena cambia detrás y el portal se abre desde el centro.
import gsap from 'gsap';
import { useEffect, useRef } from 'react';
import { useI18n } from '@/i18n/client';
import { MODELS, PROJECT } from '@/lib/inventory';
import { useExperience } from '@/lib/store';

export function PortalOverlay() {
  const portal = useExperience((s) => s.portal);
  const { t } = useI18n();
  const title = portal.model ? t.portal.model(MODELS[portal.model].name) : PROJECT.name;
  const root = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLDivElement>(null);
  const state = useRef({ r: 0 });

  useEffect(() => {
    const el = root.current;
    const ringEl = ring.current;
    const labelEl = label.current;
    if (!el || !ringEl || !labelEl) return;
    const st = state.current;
    const max = Math.hypot(window.innerWidth, window.innerHeight);
    gsap.killTweensOf(st);

    if (portal.phase === 'closing') {
      // El portal crece desde el click hasta cubrir la pantalla.
      el.style.visibility = 'visible';
      el.style.maskImage = 'none';
      el.style.webkitMaskImage = 'none';
      st.r = 0;
      gsap.fromTo(labelEl, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.6, delay: 0.12, ease: 'expo.out' });
      gsap.to(st, {
        r: max,
        duration: 0.45,
        ease: 'expo.inOut',
        onUpdate: () => {
          el.style.clipPath = `circle(${st.r}px at ${portal.x}px ${portal.y}px)`;
          ringEl.style.width = ringEl.style.height = `${st.r * 2}px`;
          ringEl.style.left = `${portal.x}px`;
          ringEl.style.top = `${portal.y}px`;
          ringEl.style.opacity = String(1 - st.r / max);
        },
      });
    }

    // Cubierto: velo completo, sin importar en qué punto quedó la animación anterior.
    if (portal.phase === 'covered') {
      el.style.visibility = 'visible';
      el.style.clipPath = 'none';
      el.style.maskImage = 'none';
      el.style.webkitMaskImage = 'none';
      ringEl.style.opacity = '0';
      labelEl.style.opacity = '1';
    }

    // Inactivo: el velo nunca queda visible (aunque una animación se haya interrumpido).
    if (portal.phase === 'idle') {
      el.style.visibility = 'hidden';
      ringEl.style.opacity = '0';
    }

    if (portal.phase === 'opening') {
      // Se abre un agujero desde el centro que revela la nueva escena.
      el.style.clipPath = 'none';
      const cx = window.innerWidth / 2;
      const cy = window.innerHeight / 2;
      st.r = 0;
      gsap.to(labelEl, { opacity: 0, y: -10, duration: 0.25, ease: 'power2.in' });
      gsap.to(st, {
        r: max * 0.75,
        duration: 0.62,
        ease: 'expo.inOut',
        onUpdate: () => {
          const m = `radial-gradient(circle at ${cx}px ${cy}px, transparent ${st.r}px, #000 ${st.r + 1.5}px)`;
          el.style.maskImage = m;
          el.style.webkitMaskImage = m;
          ringEl.style.width = ringEl.style.height = `${st.r * 2}px`;
          ringEl.style.left = `${cx}px`;
          ringEl.style.top = `${cy}px`;
          ringEl.style.opacity = String(Math.min(1, (1 - st.r / (max * 0.75)) * 1.6));
        },
        onComplete: () => {
          el.style.visibility = 'hidden';
          ringEl.style.opacity = '0';
        },
      });
    }
  }, [portal.phase, portal.x, portal.y]);

  return (
    <>
      <div
        ref={root}
        className="portal-veil"
        aria-hidden={portal.phase === 'idle'}
        // Mientras dura la transición, el velo absorbe los clicks (evita dobles aperturas).
        style={{ visibility: 'hidden', pointerEvents: portal.phase === 'idle' ? 'none' : 'auto' }}
      >
        <div className="portal-veil__glow" />
        <div ref={label} className="portal-veil__label">
          <span className="eyebrow">{t.portal.eyebrow}</span>
          <span className="font-display">{title}</span>
        </div>
      </div>
      <div ref={ring} className="portal-ring" aria-hidden />
      <div className="sr-only" aria-live="polite">
        {portal.phase === 'covered' ? t.portal.opening(title) : ''}
      </div>
    </>
  );
}
