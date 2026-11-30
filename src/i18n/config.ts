// Idiomas del sitio. Español es el idioma por defecto y principal; inglés es la traducción.
// Las rutas llevan el idioma como primer segmento (/es, /en, /es/creditos…): ver src/proxy.ts.

export const LOCALES = ['es', 'en'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'es';

/** Cookie con la elección explícita del usuario (la escribe el selector de idioma). */
export const LOCALE_COOKIE = 'NEXT_LOCALE';
export const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/** Locale de Intl para formatos (moneda, números). es-SV es el formato que el sitio ya usaba. */
export const INTL_LOCALE: Record<Locale, string> = { es: 'es-SV', en: 'en-US' };

export const hasLocale = (value: string | null | undefined): value is Locale => !!value && (LOCALES as readonly string[]).includes(value);

/** Idioma del primer segmento de una ruta ("/en/creditos" → "en"), o null si no tiene. */
export function localeFromPath(pathname: string): Locale | null {
  const first = pathname.split('/')[1];
  return hasLocale(first) ? first : null;
}

/** La misma ruta en otro idioma: "/es/creditos" → "/en/creditos"; "/" → "/en". */
export function swapLocalePath(pathname: string, locale: Locale): string {
  const parts = pathname.split('/');
  if (hasLocale(parts[1])) parts[1] = locale;
  else parts.splice(1, 0, locale);
  const out = parts.join('/').replace(/\/+$/, '');
  return out || `/${locale}`;
}

/**
 * Elige el idioma a partir de Accept-Language ("en-US,en;q=0.9,es;q=0.8"): el de mayor peso que
 * el sitio tenga (comparando solo el idioma base). Si no hay ninguno, el idioma por defecto.
 */
export function negotiateLocale(acceptLanguage: string | null | undefined): Locale {
  if (!acceptLanguage) return DEFAULT_LOCALE;
  const ranked = acceptLanguage
    .split(',')
    .slice(0, 20)
    .map((part, i) => {
      const [tag, ...params] = part.trim().split(';');
      const q = params.map((p) => p.trim()).find((p) => p.startsWith('q='));
      const weight = q ? Number(q.slice(2)) : 1;
      return { base: tag.trim().toLowerCase().split('-')[0], weight: Number.isFinite(weight) ? weight : 0, i };
    })
    .filter((x) => x.base && x.weight > 0)
    .sort((a, b) => b.weight - a.weight || a.i - b.i);
  for (const { base } of ranked) if (hasLocale(base)) return base;
  return DEFAULT_LOCALE;
}
