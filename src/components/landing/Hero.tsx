'use client';
// Sección 0: portada a pantalla completa. La calle (StreetHero) queda fija mientras la sección
// siguiente sube por encima como un telón; el texto se despide con un leve paralaje.
import { motion, useScroll, useTransform } from 'motion/react';
import { useReduce } from './primitives';
import { ShowroomPanel } from '@/components/ui/ShowroomPanel';
import { StreetHero } from '@/components/ui/StreetHero';

const vh = () => (typeof window === 'undefined' ? 900 : window.innerHeight);

export function Hero({ live }: { live: boolean }) {
  const reduce = useReduce();
  const { scrollY } = useScroll();
  const p = useTransform(scrollY, (v) => Math.min(1, Math.max(0, v / vh())));
  const mediaScale = useTransform(p, [0, 1], [1, 1.06]);
  const shade = useTransform(p, [0, 1], [0, 0.75]);
  const contentY = useTransform(p, [0, 0.7], [0, -80]);
  const contentO = useTransform(p, [0, 0.5], [1, 0]);

  return (
    <section id="inicio" className="hero" aria-labelledby="hero-title">
      <motion.div className="hero__media" style={reduce ? undefined : { scale: mediaScale }}>
        {/* La calle solo se monta en la landing: al volver del visor se recarga y abre el portal. */}
        {live && <StreetHero />}
      </motion.div>
      <div className="hero__scrim" aria-hidden />
      <motion.div className="hero__shade" aria-hidden style={{ opacity: reduce ? 0 : shade }} />
      <motion.div className="hero__content" style={reduce ? undefined : { y: contentY, opacity: contentO }}>
        <ShowroomPanel />
      </motion.div>
    </section>
  );
}
