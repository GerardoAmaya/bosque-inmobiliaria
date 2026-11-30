'use client';
// Navegación de la landing para montar dentro del TopBar mientras stage === 'showroom':
// enlaces a secciones (con la sección activa resaltada), CTA "Agendar visita" y menú móvil.
// Uso en TopBar:  {stage === 'showroom' && <LandingNav />}
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AdvisorButton } from '@/components/ui/AdvisorButton';
import { LocaleSwitch } from '@/components/ui/LocaleSwitch';
import { useI18n } from '@/i18n/client';
import { getLenis, scrollToSection, SECTIONS } from './smooth-scroll';

export function LandingNav() {
  const { t } = useI18n();
  const [active, setActive] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const links = useRef<Record<string, HTMLAnchorElement | null>>({});
  const pill = useRef<HTMLUListElement>(null);
  const indicator = useRef<HTMLSpanElement>(null);
  const progress = useRef<HTMLSpanElement>(null);
  const [hover, setHover] = useState<string | null>(null);

  // Indicador que se desliza bajo el enlace con el cursor (o la sección activa).
  const place = useCallback(() => {
    const el = indicator.current;
    const box = pill.current;
    const target = links.current[hover ?? active ?? ''];
    if (!el || !box) return;
    if (!target) {
      el.style.opacity = '0';
      return;
    }
    // Posición relativa a la cápsula (cada <li> es su propio contexto: offsetLeft no sirve).
    const r = target.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    el.style.opacity = '1';
    el.style.width = `${r.width}px`;
    el.style.transform = `translateX(${r.left - b.left}px)`;
  }, [hover, active]);
  // (También al cambiar de idioma: los nombres cambian de ancho.)
  useLayoutEffect(() => place(), [place, t]);
  useEffect(() => {
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [place]);

  // Línea de progreso de lectura bajo el encabezado.
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      if (progress.current) progress.current.style.transform = `scaleX(${p})`;
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(raf);
    };
  }, []);

  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(e.target.id);
      },
      { rootMargin: '-45% 0px -50% 0px' },
    );
    for (const s of SECTIONS) {
      const el = document.getElementById(s.id);
      if (el) io.observe(el);
    }
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!open) return;
    const btn = toggle.current;
    getLenis()?.stop();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      getLenis()?.start();
      btn?.focus();
    };
  }, [open]);

  const go = (id: string) => (e: React.MouseEvent) => {
    e.preventDefault();
    setOpen(false);
    scrollToSection(id);
  };

  return (
    <>
      <nav aria-label={t.nav.label} className="lnav">
        <ul ref={pill} className="lnav__links" onMouseLeave={() => setHover(null)}>
          <span ref={indicator} aria-hidden className="lnav__indicator" />
          {SECTIONS.map((s) => (
            <li key={s.id}>
              <a
                ref={(el) => {
                  links.current[s.id] = el;
                }}
                href={`#${s.id}`}
                onClick={go(s.id)}
                onMouseEnter={() => setHover(s.id)}
                onFocus={() => setHover(s.id)}
                onBlur={() => setHover(null)}
                aria-current={active === s.id ? 'true' : undefined}
                className={(hover ?? active) === s.id ? 'is-lit' : undefined}
              >
                {t.nav.sections[s.id]}
              </a>
            </li>
          ))}
        </ul>
        <LocaleSwitch className={open ? 'is-covered' : ''} />
        <a href="#contacto" className="lnav__cta" onClick={go('contacto')}>
          <span>{t.nav.cta}</span>
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M3 8h10M9 4l4 4-4 4" />
          </svg>
        </a>
        <span aria-hidden className="lnav-progress">
          <span ref={progress} />
        </span>
        <AdvisorButton />
        <button ref={toggle} type="button" className="lnav__burger" aria-expanded={open} aria-controls="lnav-sheet" onClick={() => setOpen((o) => !o)}>
          <span className="sr-only">{open ? t.nav.closeMenu : t.nav.openMenu}</span>
          <span aria-hidden className={`lnav__burger-lines ${open ? 'is-open' : ''}`} />
        </button>
      </nav>
      <AnimatePresence>
        {open && (
          <motion.div
            id="lnav-sheet"
            className="lnav-sheet"
            role="dialog"
            aria-modal="true"
            aria-label={t.nav.menu}
            initial={{ clipPath: 'inset(0 0 100% 0)' }}
            animate={{ clipPath: 'inset(0 0 0% 0)' }}
            exit={{ clipPath: 'inset(0 0 100% 0)' }}
            transition={{ duration: 0.6, ease: [0.65, 0, 0.35, 1] }}
          >
            <div className="lnav-sheet__body">
            <motion.div className="lnav-sheet__lang" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.15, duration: 0.5 }}>
              <LocaleSwitch variant="sheet" />
            </motion.div>
            <ul>
              {SECTIONS.map((s) => ({ id: s.id, label: t.nav.sections[s.id] })).map((s, i) => (
                <motion.li key={s.id} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.05, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}>
                  <a href={`#${s.id}`} onClick={go(s.id)} className="font-display" autoFocus={i === 0}>
                    <span className="lnav-sheet__n">{String(i + 1).padStart(2, '0')}</span>
                    {s.label}
                  </a>
                </motion.li>
              ))}
            </ul>
            {/* "Agendar visita": botón principal al pie de la hoja (no un elemento más de la lista). */}
            <motion.a
              href="#contacto"
              onClick={go('contacto')}
              className="btn btn-primary btn-lg lnav-sheet__cta"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 + SECTIONS.length * 0.05, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            >
              {t.nav.cta}
            </motion.a>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
