'use client';
// Pie de página: navegación, aviso de demo, créditos y la marca a gran escala, cuyas letras
// giran en X hasta su lugar al aparecer.
import Link from 'next/link';
import { useI18n } from '@/i18n/client';
import { PROJECT } from '@/lib/inventory';
import { scrollToSection, SECTIONS } from './smooth-scroll';
import { SplitText } from './primitives';

export function Footer() {
  const { locale, t } = useI18n();
  return (
    <footer className="foot" aria-labelledby="foot-title">
      <div className="wrap">
        <div className="foot__grid">
          <div className="foot__brand">
            <p id="foot-title" className="font-display foot__name">
              {PROJECT.name}
            </p>
            <p className="foot__tag">
              {t.footer.tag(PROJECT.location, t.data.delivery)}
            </p>
          </div>
          <nav aria-label={t.nav.label} className="foot__col">
            <p className="foot__h">{t.footer.explore}</p>
            <ul>
              {SECTIONS.map((s) => (
                <li key={s.id}>
                  <a
                    href={`#${s.id}`}
                    onClick={(e) => {
                      e.preventDefault();
                      scrollToSection(s.id);
                    }}
                  >
                    {t.nav.sections[s.id]}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <div className="foot__col">
            <p className="foot__h">{t.footer.visit}</p>
            <ul>
              {t.footer.visitLines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
          <div className="foot__col">
            <p className="foot__h">{t.footer.info}</p>
            <ul>
              <li>
                <Link href={`/${locale}/creditos`}>{t.footer.credits}</Link>
              </li>
              <li>
                <a
                  href="#inicio"
                  onClick={(e) => {
                    e.preventDefault();
                    scrollToSection('inicio');
                  }}
                >
                  {t.footer.top}
                </a>
              </li>
            </ul>
          </div>
        </div>
        <p className="foot__legal">{t.footer.legal(PROJECT.name)}</p>
      </div>
      <div className="foot__mark" aria-hidden>
        <SplitText as="p" className="font-display foot__word" lines={[{ text: PROJECT.name }]} stagger={0.05} />
      </div>
    </footer>
  );
}
