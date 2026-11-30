import type { Metadata } from 'next';
import Link from 'next/link';
import { Logo } from '@/components/ui/Logo';
import { getDictionary, getLocale } from '@/i18n/server';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getDictionary();
  return { title: t.meta.notFoundTitle };
}

// 404 dentro del idioma (/es/… o /en/…): el proxy antepone el idioma a toda ruta sin él, y
// [...rest] manda aquí cualquier ruta que no exista.
export default async function NotFound() {
  const locale = await getLocale();
  const t = await getDictionary(locale);
  return (
    <main className="flex h-dvh flex-col items-center justify-center gap-4 bg-ink-950 px-6 text-center">
      <Link href={`/${locale}`} aria-label={t.credits.home}>
        <Logo />
      </Link>
      <p className="eyebrow mt-8">{t.notFound.eyebrow}</p>
      <h1 className="font-display text-4xl sm:text-5xl">{t.notFound.title}</h1>
      <p className="max-w-sm text-sm text-mist-300">{t.notFound.body}</p>
      <Link href={`/${locale}`} className="btn btn-ghost mt-4">
        {t.notFound.back}
      </Link>
    </main>
  );
}
