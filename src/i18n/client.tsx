'use client';
// Idioma en el cliente: contexto con el diccionario, los formatos y `setLocale`.
//
// Cambiar de idioma NO navega: cambia el diccionario en el cliente y reescribe la URL con
// window.history.replaceState (Next 16 lo integra con el router: usePathname se actualiza). Así no
// se vuelve a montar nada: las escenas WebGL, el intro de la portada, el visor 3D (etapa, modelo,
// planta, espacio enfocado) y la conversación con el asesor siguen tal cual. Un router.replace a
// /en cambiaría el parámetro raíz [lang] y Next volvería a montar todo el árbol desde el layout.
// La elección queda en una cookie para que "/" redirija al idioma elegido (src/proxy.ts).
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { LOCALE_COOKIE, LOCALE_COOKIE_MAX_AGE, type Locale, localeFromPath, swapLocalePath } from './config';
import { DICTIONARIES, type Dictionary } from './dictionaries';
import { type Format, FORMATS } from './format';

interface I18n {
  locale: Locale;
  t: Dictionary;
  fmt: Format;
  setLocale: (next: Locale) => void;
}

const I18nContext = createContext<I18n | null>(null);

export function rememberLocale(locale: Locale) {
  const secure = typeof location !== 'undefined' && location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${LOCALE_COOKIE}=${locale}; Path=/; Max-Age=${LOCALE_COOKIE_MAX_AGE}; SameSite=Lax${secure}`;
}

export function I18nProvider({ locale: routeLocale, children }: { locale: Locale; children: ReactNode }) {
  // `route` recuerda el idioma con que el servidor renderizó; si cambia (navegación real a otra
  // ruta con otro [lang]), el estado se reinicia a ese idioma.
  const [state, setState] = useState({ locale: routeLocale, route: routeLocale });
  let locale = state.locale;
  if (state.route !== routeLocale) {
    locale = routeLocale;
    setState({ locale: routeLocale, route: routeLocale });
  }

  // Atrás/adelante puede restaurar un árbol renderizado en el otro idioma: manda la URL.
  useEffect(() => {
    const onPop = () => {
      const fromUrl = localeFromPath(window.location.pathname);
      if (fromUrl) setState((s) => (s.locale === fromUrl ? s : { ...s, locale: fromUrl }));
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
    const t = DICTIONARIES[locale];
    // El título y la descripción también cambian (el Metadata API solo corre al navegar).
    const onCredits = /^\/[a-z]{2}\/creditos\/?$/.test(window.location.pathname);
    document.title = onCredits ? t.meta.creditsTitle : t.meta.title;
    document.querySelector('meta[name="description"]')?.setAttribute('content', onCredits ? t.meta.creditsDescription : t.meta.description);
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    rememberLocale(next);
    setState((s) => (s.locale === next ? s : { ...s, locale: next }));
    const { pathname, search, hash } = window.location;
    const target = swapLocalePath(pathname, next);
    if (target !== pathname) window.history.replaceState(null, '', `${target}${search}${hash}`);
  }, []);

  const value = useMemo<I18n>(() => ({ locale, t: DICTIONARIES[locale], fmt: FORMATS[locale], setLocale }), [locale, setLocale]);
  return <I18nContext value={value}>{children}</I18nContext>;
}

export function useI18n(): I18n {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n() necesita <I18nProvider> (app/[lang]/layout.tsx).');
  return ctx;
}
