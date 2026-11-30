'use client';
import { useProgress } from '@react-three/drei';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { useI18n } from '@/i18n/client';
import { useExperience } from '@/lib/store';
import { LogoMark } from './Logo';

/**
 * Pantalla de carga de las maquetas 3D. No tapa la portada (la calle y su intro no dependen de
 * las maquetas) ni las transiciones (el velo y el portal ya muestran su propio texto): solo
 * aparece si se abre el visor 3D mientras las maquetas aún cargan.
 */
export function Loader() {
  const { progress, active } = useProgress();
  const [done, setDone] = useState(false);
  const { t } = useI18n();
  const stage = useExperience((s) => s.stage);
  const transitioning = useExperience((s) => s.portal.phase !== 'idle' || s.cinema.phase !== 'idle');
  const blocking = stage !== 'showroom' && !transitioning;

  useEffect(() => {
    if (!active && progress >= 100) {
      const t = window.setTimeout(() => setDone(true), 500);
      return () => window.clearTimeout(t);
    }
  }, [active, progress]);

  return (
    <AnimatePresence>
      {!done && blocking && (
        <motion.div
          className="fixed inset-0 z-[80] flex flex-col items-center justify-center bg-ink-950"
          exit={{ opacity: 0 }}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
        >
          <LogoMark size={56} className="loader-mark text-mist-100" />
          <p className="font-display mt-8 text-3xl text-mist-100 sm:text-4xl">{t.loader.title}</p>
          <div className="loader-bar mt-6" style={{ ['--p' as string]: `${progress}` }} aria-hidden />
          <p className="mt-3 text-xs tabular-nums text-mist-300">{Math.round(progress)}%</p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
