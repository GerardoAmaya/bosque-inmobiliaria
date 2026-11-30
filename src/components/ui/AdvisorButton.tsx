'use client';
// Botón del asesor en el encabezado, solo en teléfonos (vertical u horizontal): ahí reemplaza al
// lanzador flotante, que tapaba la lista de modelos de la portada y la hoja del visor. En
// tabletas y escritorio queda oculto (mobile.css) y sigue el lanzador flotante. Dice "IA" / "AI"
// junto a la marca del asesor (globo con destello).
import { useI18n } from '@/i18n/client';
import { useExperience } from '@/lib/store';
import { AiMark } from './AiMark';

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
      <AiMark size={20} />
      <span className="topbar-advisor__label" aria-hidden>
        {t.advisor.short}
      </span>
    </button>
  );
}
