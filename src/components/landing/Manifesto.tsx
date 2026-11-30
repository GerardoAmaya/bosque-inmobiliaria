'use client';
// Sección 1: qué es Bosque Alto. Sube como un telón sobre la portada. Una frase editorial que se
// enciende palabra por palabra con el scroll, un sello circular que gira con la página y las
// cifras del proyecto en una sola línea tipográfica (sin cajas).
import { useCallback, useRef } from 'react';
import { LogoMark } from '@/components/ui/Logo';
import { useI18n } from '@/i18n/client';
import { MODEL_ORDER, PROJECT, UNITS } from '@/lib/inventory';
import { gsap, MOTION_OK, useGSAP } from './gsap';
import { Counter, Eyebrow, ScrubText } from './primitives';
import { scrollToSection } from './smooth-scroll';

const taken = UNITS.filter((u) => u.status !== 'available').length;
const takenPct = Math.round((taken / UNITS.length) * 100);
const year = Number(PROJECT.delivery.split(' ')[1]);
const int = (v: number) => String(Math.round(v));

export function Manifesto() {
  const root = useRef<HTMLElement>(null);
  const { locale, t, fmt } = useI18n();
  const pct = useCallback((v: number) => fmt.pct(Math.round(v)), [fmt]);
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        gsap.fromTo('.seal__ring', { rotate: -40 }, { rotate: 200, ease: 'none', scrollTrigger: { trigger: root.current, start: 'top bottom', end: 'bottom top', scrub: 0.4 } });
        gsap.from('.mani__stats > div', {
          clipPath: 'inset(0 100% 0 0)',
          duration: 1.1,
          ease: 'power3.out',
          stagger: 0.09,
          scrollTrigger: { trigger: '.mani__stats', start: 'top 88%', once: true },
        });
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  return (
    <section ref={root} id="residencial" className="mani" aria-labelledby="mani-title">
      <div className="wrap">
        <div className="mani__top">
          <Eyebrow n="01">{t.manifesto.eyebrow}</Eyebrow>
          <h2 id="mani-title" className="sr-only">
            {t.manifesto.srTitle}
          </h2>
        </div>
        <div className="mani__grid">
          {/* key: al cambiar de idioma se vuelve a montar para que GSAP anime las palabras nuevas. */}
          <ScrubText key={locale} className="mani__statement font-display" text={t.manifesto.statement(PROJECT.homes)} accent={t.manifesto.accent} />
          <div className="seal" aria-hidden>
            <svg viewBox="0 0 200 200" className="seal__ring">
              <defs>
                <path id="seal-path" d="M100 100 m -78 0 a 78 78 0 1 1 156 0 a 78 78 0 1 1 -156 0" />
              </defs>
              <text>
                <textPath href="#seal-path" textLength="488">
                  {t.manifesto.seal}
                </textPath>
              </text>
            </svg>
            <span className="seal__mark">
              <LogoMark size={46} />
            </span>
          </div>
        </div>

        <div className="mani__foot">
          <dl className="mani__stats">
            <div>
              <dd className="font-display">
                <Counter value={PROJECT.homes} format={int} />
              </dd>
              <dt>{t.manifesto.stats.homes}</dt>
            </div>
            <div>
              <dd className="font-display">
                <Counter value={MODEL_ORDER.length} format={int} duration={1.2} />
              </dd>
              <dt>{t.manifesto.stats.models}</dt>
            </div>
            <div>
              <dd className="font-display">
                <Counter value={takenPct} format={pct} />
              </dd>
              <dt>{t.manifesto.stats.taken}</dt>
            </div>
            <div>
              <dd className="font-display">
                <Counter value={year} format={int} duration={1.4} from={year - 8} />
              </dd>
              <dt>{t.manifesto.stats.delivery}</dt>
            </div>
          </dl>
          <a
            href="#modelos"
            className="quiet-link"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection('modelos');
            }}
          >
            {t.manifesto.link}
          </a>
        </div>
      </div>
    </section>
  );
}
