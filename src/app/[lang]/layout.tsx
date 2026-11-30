import type { Metadata, Viewport } from 'next';
import { Brygada_1918, Schibsted_Grotesk } from 'next/font/google';
import { notFound } from 'next/navigation';
import { hasLocale, LOCALES } from '@/i18n/config';
import { I18nProvider } from '@/i18n/client';
import { DICTIONARIES } from '@/i18n/dictionaries';
import '@/styles/globals.css';
import '@/styles/experience.css';
import '@/styles/mobile.css';

// Display: Brygada 1918 (serif de texto con carácter, cursiva real). Texto: Schibsted Grotesk.
const display = Brygada_1918({ subsets: ['latin', 'latin-ext'], style: ['normal', 'italic'], variable: '--font-brygada', display: 'swap' });
const sans = Schibsted_Grotesk({ subsets: ['latin', 'latin-ext'], variable: '--font-schibsted', display: 'swap' });

// /es y /en se generan en el build (con Cache Components cada parámetro raíz necesita al menos uno).
export function generateStaticParams() {
  return LOCALES.map((lang) => ({ lang }));
}

export async function generateMetadata({ params }: LayoutProps<'/[lang]'>): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  const t = DICTIONARIES[lang].meta;
  return {
    title: t.title,
    description: t.description,
    alternates: {
      canonical: `/${lang}`,
      languages: { es: '/es', en: '/en', 'x-default': '/es' },
    },
    openGraph: { locale: lang === 'es' ? 'es_SV' : 'en_US', alternateLocale: lang === 'es' ? ['en_US'] : ['es_SV'] },
  };
}

export const viewport: Viewport = {
  themeColor: '#0e1a14',
  width: 'device-width',
  initialScale: 1,
  // Pantalla completa bajo la muesca y el indicador de inicio: los elementos fijos usan
  // env(safe-area-inset-*) (globals.css, landing.css, experience.css, hero.css, Advisor.module.css).
  viewportFit: 'cover',
};

export default async function RootLayout({ children, params }: LayoutProps<'/[lang]'>) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return (
    <html lang={lang} className={`${display.variable} ${sans.variable}`}>
      <body>
        <I18nProvider locale={lang}>{children}</I18nProvider>
      </body>
    </html>
  );
}
