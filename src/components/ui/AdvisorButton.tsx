'use client';
// Botón del asesor en el encabezado, solo en teléfonos (vertical u horizontal): ahí reemplaza al
// lanzador flotante, que tapaba la lista de modelos de la portada y la hoja del visor. En
// tabletas y escritorio queda oculto (mobile.css) y sigue el lanzador flotante.
import { useI18n } from '@/i18n/client';
import { useExperience } from '@/lib/store';
import { LogoMark } from './Logo';

export function AdvisorButton() {
  const { t } = useI18n();
  const open = useExperience((s) => s.advisorOpen);
  const setOpen = useExperience((s) => s.setAdvisorOpen);
  return (
    <button
      type="button"
      className="topbar-advisor pointer-events-auto"
      onClick={() => setOpen(true)}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-label={t.advisor.launcher}
      title={t.advisor.launcher}
    >
      <LogoMark size={20} />
    </button>
  );
}
