import type { Metadata } from 'next';
import Link from 'next/link';
import { Logo } from '@/components/ui/Logo';
import { LocaleSwitch } from '@/components/ui/LocaleSwitch';
import { getDictionary, getLocale } from '@/i18n/server';
import credits from '@/lib/credits.json';

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = await getDictionary(locale);
  return {
    title: t.meta.creditsTitle,
    description: t.meta.creditsDescription,
    alternates: {
      canonical: `/${locale}/creditos`,
      languages: { es: '/es/creditos', en: '/en/creditos', 'x-default': '/es/creditos' },
    },
  };
}

const PANORAMAS = [
  'homecoming_center_rooftop',
  'kloofendal_48d_partly_cloudy_puresky',
  'belfast_sunset_puresky',
  'kloppenheim_02_puresky',
  'island_tree_02',
  'tree_small_02',
  'shrub_01',
  'shrub_02',
  'grass_medium_01',
  'leafy_grass',
  'asphalt_02',
  'concrete_floor_02',
  'large_floor_tiles_02',
  'brown_planks_05',
] as const;

/** Enlaces externos de credits.json: solo https (los http se suben a https; otro esquema se descarta). */
function safeHref(url: string): string | undefined {
  const u = url.replace(/^http:\/\//i, 'https://');
  return /^https:\/\//i.test(u) ? u : undefined;
}

export default async function CreditsPage() {
  const locale = await getLocale();
  const t = (await getDictionary(locale)).credits;
  const home = `/${locale}`;
  return (
    <main className="h-dvh overflow-y-auto bg-ink-950">
      <div className="mx-auto max-w-3xl px-5 py-10 sm:px-8 sm:py-16">
        <div className="flex items-center justify-between gap-4">
          <Link href={home} className="inline-block" aria-label={t.home}>
            <Logo />
          </Link>
          {/* Página del servidor: el cambio de idioma navega a /es/creditos o /en/creditos. */}
          <LocaleSwitch navigate />
        </div>
        <p className="eyebrow mt-14">{t.eyebrow}</p>
        <h1 className="font-display mt-3 text-5xl sm:text-6xl">{t.title}</h1>
        <p className="mt-4 max-w-xl text-sm leading-relaxed text-mist-300">{t.intro}</p>
        <ul className="mt-10 divide-y divide-white/10 border-y border-white/10">
          {credits.map((c) => (
            <li key={c.slug} className="flex flex-col gap-1 py-5 sm:flex-row sm:items-baseline sm:justify-between">
              <div>
                <p className="text-xs uppercase tracking-[0.18em] text-portal">{t.uses[c.slug as keyof typeof t.uses] ?? c.use}</p>
                <a href={safeHref(c.url)} target="_blank" rel="noopener noreferrer" className="mt-1 block text-lg text-mist-100 underline-offset-4 hover:underline">
                  “{c.title}”
                </a>
                <p className="text-sm text-mist-300">
                  {t.by}{' '}
                  <a href={safeHref(c.authorUrl)} target="_blank" rel="noopener noreferrer" className="text-mist-100 underline-offset-4 hover:underline">
                    {c.author}
                  </a>
                </p>
              </div>
              <a href={safeHref(c.license.url)} target="_blank" rel="noopener noreferrer" className="text-xs text-mist-300 underline-offset-4 hover:text-portal hover:underline">
                {c.license.name}
              </a>
            </li>
          ))}
        </ul>
        <h2 className="font-display mt-14 text-3xl">{t.renderTitle}</h2>
        <p className="mt-2 text-sm text-mist-300">{t.renderIntro}</p>
        <ul className="mt-6 divide-y divide-white/10 border-y border-white/10 text-sm">
          {PANORAMAS.map((id) => (
            <li key={id} className="flex items-baseline justify-between py-3">
              <a href={`https://polyhaven.com/a/${id}`} target="_blank" rel="noopener noreferrer" className="text-mist-100 underline-offset-4 hover:underline">
                {id}
              </a>
              <span className="text-xs text-mist-300">{t.panoramas[id]}</span>
            </li>
          ))}
        </ul>
        <Link href={home} className="btn btn-ghost mt-10">
          {t.back}
        </Link>
      </div>
    </main>
  );
}
