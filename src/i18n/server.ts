// Diccionario para Server Components (patrón de la guía de i18n de Next 16): el idioma sale del
// parámetro raíz [lang] con next/root-params, sin pasarlo por props.
import { notFound } from 'next/navigation';
import { lang } from 'next/root-params';
import { hasLocale, type Locale } from './config';
import { DICTIONARIES } from './dictionaries';

/** Idioma de la ruta actual ([lang]); 404 si no es uno de los soportados. */
export async function getLocale(): Promise<Locale> {
  const value = await lang();
  if (!hasLocale(value)) notFound();
  return value;
}

export async function getDictionary(locale?: Locale) {
  return DICTIONARIES[locale ?? (await getLocale())];
}
