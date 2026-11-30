'use client';
import { useI18n } from '@/i18n/client';

// Respaldo si algo falla fuera de la escena 3D.
export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { t } = useI18n();
  return (
    <main className="flex h-dvh flex-col items-center justify-center gap-4 bg-ink-950 px-6 text-center">
      <p className="eyebrow">Bosque Alto</p>
      <h1 className="font-display text-4xl">{t.error.title}</h1>
      <p className="max-w-sm text-sm text-mist-300">{t.error.body}</p>
      <button type="button" className="btn btn-primary" onClick={reset}>
        {t.error.retry}
      </button>
    </main>
  );
}
