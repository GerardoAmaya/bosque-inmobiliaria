'use client';
// Landing de Bosque Alto: portada + secciones con scroll. El 3D de la landing vive en un solo
// lienzo compartido (LandingCanvas) que solo existe mientras la landing está activa; mientras el
// visor 3D está abierto la página queda oculta (sin desmontarse) y con el scroll bloqueado; al
// volver, se restaura la posición exacta y se reactiva el scroll suave.
import '@/styles/landing.css';
import dynamic from 'next/dynamic';
import { MotionConfig } from 'motion/react';
import { useEffect, useRef } from 'react';
import type { Stage } from '@/lib/store';
import { Availability } from './Availability';
import { Contact } from './Contact';
import { Finance } from './Finance';
import { Footer } from './Footer';
import { ScrollTrigger } from './gsap';
import { Hero } from './Hero';
import { Location } from './Location';
import { Manifesto } from './Manifesto';
import { Marquee } from './Marquee';
import { Models } from './Models';
import { Process } from './Process';
import { startLenis, stopLenis } from './smooth-scroll';

// WebGL solo en el cliente, y solo cuando se necesita.
const LandingCanvas = dynamic(() => import('./three/LandingCanvas'), { ssr: false });

export function Landing({ stage }: { stage: Stage }) {
  const live = stage === 'showroom';
  const saved = useRef(0);

  useEffect(() => {
    if (!live) return;
    // De vuelta en la landing: misma posición de scroll, triggers recalculados y Lenis activo.
    // Se espera un cuadro: el desbloqueo del scroll (data-stage en <body>) lo aplica el efecto del
    // shell, que corre después de este; antes, el documento mide una sola pantalla.
    const raf = requestAnimationFrame(() => {
      if (saved.current) window.scrollTo(0, saved.current);
      ScrollTrigger.refresh();
      if (saved.current) window.scrollTo(0, saved.current);
      startLenis();
    });
    return () => {
      cancelAnimationFrame(raf);
      saved.current = window.scrollY;
      stopLenis();
    };
  }, [live]);

  // Señales para el encabezado (TopBar): si ya se desplazó la página y si debajo hay una
  // superficie clara. Se exponen en <body data-scrolled data-surface>.
  useEffect(() => {
    if (!live) return;
    const body = document.body;
    let raf = 0;
    const update = () => {
      raf = 0;
      body.dataset.scrolled = String(window.scrollY > 40);
      const under = document.elementsFromPoint(window.innerWidth / 2, 36);
      body.dataset.surface = under.some((el) => el.closest('.section--paper')) ? 'light' : 'dark';
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(raf);
      delete body.dataset.scrolled;
      delete body.dataset.surface;
    };
  }, [live]);

  useEffect(() => {
    const refresh = () => ScrollTrigger.refresh();
    window.addEventListener('load', refresh);
    document.fonts?.ready.then(refresh).catch(() => {});
    return () => window.removeEventListener('load', refresh);
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <div className="landing" data-hidden={!live} inert={!live} aria-hidden={!live}>
        {/* Lienzo 3D compartido: se desmonta al abrir el visor (que tiene el suyo). */}
        {live && <LandingCanvas />}
        <div className="hero-stack">
          <Hero live={live} />
          <Manifesto />
        </div>
        <Models />
        <Marquee />
        <Availability />
        <Location />
        <Finance />
        <Process />
        <Contact />
        <Footer />
      </div>
    </MotionConfig>
  );
}
