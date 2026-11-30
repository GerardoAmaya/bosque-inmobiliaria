'use client';
// Selector de idioma ES / EN. Son enlaces reales (/es ↔ /en, funcionan sin JS y los ven los
// buscadores); con JS, en la experiencia el cambio es en el cliente (useI18n().setLocale): no
// recarga ni vuelve a montar las escenas 3D, y el visor queda donde estaba. En páginas del
// servidor (/creditos) `navigate` deja que el enlace navegue.
import '@/styles/locale-switch.css';
import { usePathname } from 'next/navigation';
import { LOCALES, swapLocalePath } from '@/i18n/config';
import { rememberLocale, useI18n } from '@/i18n/client';

export function LocaleSwitch({ variant = 'bar', navigate = false, className = '' }: { variant?: 'bar' | 'sheet'; navigate?: boolean; className?: string }) {
  const { locale, t, setLocale } = useI18n();
  const pathname = usePathname() ?? `/${locale}`;
  return (
    <div role="group" aria-label={t.locale.label} className={`lswitch lswitch--${variant} ${className}`} data-locale={locale}>
      {variant === 'sheet' && <span className="lswitch__label">{t.locale.label}</span>}
      <span className="lswitch__track">
        <span className="lswitch__thumb" aria-hidden />
        {LOCALES.map((l) => {
          const on = l === locale;
          return (
            <a
              key={l}
              href={swapLocalePath(pathname, l)}
              hrefLang={l}
              lang={l}
              aria-current={on ? 'true' : undefined}
              className={`lswitch__opt ${on ? 'is-on' : ''}`}
              onClick={(e) => {
                if (navigate) {
                  rememberLocale(l);
                  return;
                }
                e.preventDefault();
                if (!on) setLocale(l);
              }}
            >
              {variant === 'sheet' ? (
                t.locale.names[l]
              ) : (
                <>
                  <span aria-hidden>{t.locale.short[l]}</span>
                  <span className="sr-only">{t.locale.names[l]}</span>
                </>
              )}
            </a>
          );
        })}
      </span>
    </div>
  );
}
