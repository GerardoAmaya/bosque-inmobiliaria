'use client';
import dynamic from 'next/dynamic';
import { AnimatePresence } from 'motion/react';
import { Advisor } from '@/components/advisor/Advisor';
import { Landing } from '@/components/landing/Landing';
import { Loader } from '@/components/ui/Loader';
import { PortalOverlay } from '@/components/ui/PortalOverlay';
import { SpacePanel } from '@/components/ui/SpacePanel';
import { TopBar } from '@/components/ui/TopBar';
import { ViewportVars } from '@/components/ui/ViewportVars';
import { Notice } from '@/components/ui/Notice';
import { useEffect } from 'react';
import { useExperience } from '@/lib/store';

// WebGL solo en el cliente.
const Experience = dynamic(() => import('@/components/scene/Experience'), { ssr: false });

export function ExperienceShell() {
  const stage = useExperience((s) => s.stage);
  const space = useExperience((s) => s.space);
  const timeOfDay = useExperience((s) => s.timeOfDay);

  // La etapa queda en <body> para ajustes de CSS (scroll de la landing, lanzador del asesor, etc.).
  useEffect(() => {
    document.body.dataset.stage = stage;
    document.body.dataset.time = timeOfDay;
  }, [stage, timeOfDay]);

  return (
    <>
      <ViewportVars />
      <Experience />
      {stage !== 'showroom' && <div className="vignette" aria-hidden />}
      <TopBar />
      {/* Landing con scroll (portada + secciones); queda oculta mientras el visor 3D está abierto. */}
      <Landing stage={stage} />
      <AnimatePresence mode="wait">{(stage === 'space' || stage === 'plan') && <SpacePanel key={`space-${space}`} />}</AnimatePresence>
      <Advisor />
      <Notice />
      <PortalOverlay />
      <Loader />
    </>
  );
}
