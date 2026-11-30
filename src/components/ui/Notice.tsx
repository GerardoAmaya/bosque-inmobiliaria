'use client';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect } from 'react';
import { useI18n } from '@/i18n/client';
import { useExperience } from '@/lib/store';

/** Aviso breve (p. ej. un modelo que no cargó). Se cierra solo. */
export function Notice() {
  const notice = useExperience((s) => s.notice);
  const setNotice = useExperience((s) => s.setNotice);
  const { t } = useI18n();

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 6000);
    return () => window.clearTimeout(t);
  }, [notice, setNotice]);

  return (
    <AnimatePresence>
      {notice && (
        <motion.div
          role="status"
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -12 }}
          className="notice-pos glass fixed top-20 left-1/2 z-[75] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 px-5 py-3 text-sm text-mist-100"
        >
          <button type="button" onClick={() => setNotice(null)} className="float-right ml-3 text-mist-300 hover:text-mist-100" aria-label={t.notice.close}>
            ✕
          </button>
          {t.notice[notice]}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
