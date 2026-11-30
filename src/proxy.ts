// Proxy (antes "middleware" en Next ≤15): redirige las rutas sin idioma a /es o /en.
//   1. la elección explícita guardada en la cookie NEXT_LOCALE (la escribe el selector de idioma);
//   2. si no hay, Accept-Language del navegador;
//   3. si nada coincide, español (idioma por defecto).
// "/" → "/es"; "/creditos" → "/es/creditos". Las rutas que ya llevan idioma pasan sin cambios.
import { type NextRequest, NextResponse } from 'next/server';
import { hasLocale, LOCALE_COOKIE, localeFromPath, negotiateLocale } from '@/i18n/config';

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (localeFromPath(pathname)) return NextResponse.next();

  const saved = request.cookies.get(LOCALE_COOKIE)?.value;
  const locale = hasLocale(saved) ? saved : negotiateLocale(request.headers.get('accept-language'));
  const url = request.nextUrl.clone();
  url.pathname = `/${locale}${pathname === '/' ? '' : pathname}`;
  const res = NextResponse.redirect(url);
  // La redirección depende del idioma del navegador y de la cookie: ninguna caché debe compartirla.
  res.headers.set('Vary', 'Accept-Language, Cookie');
  res.headers.set('Cache-Control', 'private, no-store');
  return res;
}

export const config = {
  // Fuera: la API, los internos de Next y cualquier archivo con extensión (public/, iconos, modelos).
  matcher: ['/((?!api|_next|.*\\..*).*)'],
};
