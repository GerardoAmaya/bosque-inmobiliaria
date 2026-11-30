'use client';
import { MODELS, PROJECT } from '@/lib/inventory';
import { LandingNav } from '@/components/landing/LandingNav';
import { getLenis } from '@/components/landing/smooth-scroll';

/** En la landing, el logo sube al inicio (suave con Lenis; directo si hay movimiento reducido). */
const toTop = () => {
  const lenis = getLenis();
  if (lenis) lenis.scrollTo(0, { duration: 1.2 });
  else window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
};
import { useI18n } from '@/i18n/client';
import { useExperience } from '@/lib/store';
import { AdvisorButton } from './AdvisorButton';
import { LocaleSwitch } from './LocaleSwitch';
import { Logo } from './Logo';

// Se re-exporta para quien ya lo importaba desde aquí (p. ej. /creditos).
export { Logo, LogoMark } from './Logo';

export function TopBar() {
  const stage = useExperience((s) => s.stage);
  const space = useExperience((s) => s.space);
  const goShowroom = useExperience((s) => s.goShowroom);
  const setStage = useExperience((s) => s.setStage);
  const { t } = useI18n();

  const crumbs: { label: string; onClick?: () => void }[] = [{ label: t.topbar.models, onClick: stage === 'showroom' ? undefined : goShowroom }];
  if (space) crumbs.push({ label: t.topbar.model(MODELS[space].name), onClick: stage === 'space' ? undefined : () => setStage('space') });
  if (stage === 'plan') crumbs.push({ label: t.topbar.plan });

  return (
    <header className="topbar pointer-events-none fixed inset-x-0 top-0 z-40 flex items-center justify-between gap-4 px-4 py-4 sm:px-8 sm:py-6">
      <button
        type="button"
        className="topbar__brand pointer-events-auto cursor-pointer"
        onClick={stage === 'showroom' ? toTop : goShowroom}
        aria-label={stage === 'showroom' ? t.topbar.brandTop(PROJECT.name) : t.topbar.brandBack(PROJECT.name)}
      >
        <Logo size={30} />
      </button>

      {stage !== 'showroom' && (
      <nav aria-label={t.topbar.crumbsLabel} className="glass pointer-events-auto hidden items-center gap-0.5 !rounded-[12px] px-1.5 py-1 text-sm md:flex">
        {crumbs.map((c, i) => (
          <span key={`${c.label}-${i}`} className="flex items-center">
            {i > 0 && (
              <span className="px-0.5 text-mist-300/40" aria-hidden>
                /
              </span>
            )}
            {c.onClick ? (
              <button type="button" onClick={c.onClick} className="rounded-[8px] px-2.5 py-1 text-mist-300 transition hover:bg-white/[0.06] hover:text-mist-100">
                {c.label}
              </button>
            ) : (
              <span className="px-2.5 py-1 font-semibold text-mist-100" aria-current="page">
                {c.label}
              </span>
            )}
          </span>
        ))}
      </nav>
      )}

      {/* En la landing: navegación por secciones (con el selector de idioma). En la maqueta, el
          panel ya tiene las acciones: solo el idioma, que cambia sin salir del visor. */}
      {stage === 'showroom' ? (
        <LandingNav />
      ) : (
        <div className="topbar__end">
          <LocaleSwitch />
          <AdvisorButton />
        </div>
      )}
    </header>
  );
}
