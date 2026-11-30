'use client';
// Raíz 3D: una sola escena persistente. Cambiar de etapa no recarga la página;
// la cámara viaja y el contenido se intercambia detrás del portal.
import { Canvas } from '@react-three/fiber';
import { Suspense, useEffect, useState } from 'react';
import * as THREE from 'three';
import { useExperience } from '@/lib/store';
import { Atmosphere } from './Atmosphere';
import { FloorSwitch } from '@/components/ui/FloorSwitch';
import { CinematicVeil } from './CinematicVeil';
import { ViewerInsets } from './ViewerInsets';
import { Director } from './Director';
import { ModelBoundary } from './ModelBoundary';
import { MODEL_ORDER, type ModelId } from '@/lib/inventory';
import { SpaceWarmup, SpaceWorld } from './SpaceWorld';

/**
 * Modelos a preparar de antemano: el que está bajo el cursor (de inmediato) y, cuando el navegador
 * queda libre tras cargar, todos. Así el click no paga la preparación en medio del video.
 */
function useWarmList() {
  const hover = useExperience((s) => s.hoverModel);
  const introDone = useExperience((s) => s.heroIntro === 'done');
  const [list, setList] = useState<ModelId[]>([]);
  useEffect(() => {
    // Después de la intro (para no robarle cuadros), los tres modelos, uno tras otro con poca espera.
    if (!introDone) return;
    const idle = (fn: () => void, timeout: number): number =>
      'requestIdleCallback' in window ? window.requestIdleCallback(fn, { timeout }) : Number(globalThis.setTimeout(fn, 200));
    let i = 0;
    let handle = 0;
    // Uno por vez, cada uno en un momento libre distinto (para no bloquear de una sola vez).
    const next = () => {
      const id = MODEL_ORDER[i++];
      if (!id) return;
      setList((l) => (l.includes(id) ? l : [...l, id]));
      handle = idle(next, 700);
    };
    const start = window.setTimeout(() => {
      handle = idle(next, 700);
    }, 400);
    return () => {
      window.clearTimeout(start);
      if ('cancelIdleCallback' in window) window.cancelIdleCallback(handle);
      globalThis.clearTimeout(handle);
    };
  }, [introDone]);
  // El modelo bajo el cursor se prepara de inmediato (lo preparado queda guardado aunque se vaya).
  return hover && !list.includes(hover) ? [...list, hover] : list;
}

export default function Experience() {
  const stage = useExperience((s) => s.stage);
  const space = useExperience((s) => s.space);
  const inSpace = stage === 'space' || stage === 'plan';
  const warm = useWarmList();

  return (
    <>
      <Canvas
        // En la landing (showroom) el lienzo 3D queda oculto: la página se desplaza por encima.
        className={`!fixed inset-0 ${stage === 'showroom' ? 'invisible' : ''}`}
        dpr={[1, 1.75]}
        camera={{ fov: 40, near: 0.05, far: 2000, position: [0, 60, 90] }}
        gl={{ alpha: true, antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05, powerPreference: 'high-performance' }}
        onCreated={({ gl }) => {
          // Fondo transparente: el degradado del estudio vive en CSS detrás del canvas.
          gl.setClearColor('#000000', 0);
          gl.localClippingEnabled = true;
        // En producción no se consulta el log de cada shader: esa consulta obliga a esperar la
        // compilación en el hilo principal (congela la transición) y anula la compilación en paralelo.
        gl.debug.checkShaderErrors = process.env.NODE_ENV !== 'production';
        // Solo en desarrollo: los scripts de QA inspeccionan el renderizador (programas compilados).
        if (process.env.NODE_ENV !== 'production') (window as unknown as { __expGL: THREE.WebGLRenderer }).__expGL = gl;
        }}
      >
        <Atmosphere />
        {/* La clave reinicia el límite de errores en cada escena: un fallo no bloquea la siguiente. */}
        <ModelBoundary key={inSpace ? `space-${space}` : 'showroom'}>
          <Suspense fallback={null}>
            {inSpace && space && <SpaceWorld key={space} id={space} />}
          </Suspense>
        </ModelBoundary>
        {warm.map((id) => (
          <Suspense key={`warm-${id}`} fallback={null}>
            <SpaceWarmup id={id} />
          </Suspense>
        ))}
        <Director />
      </Canvas>
      {/* Entrada cinematográfica desde la calle: sigue en pantalla mientras cambia la escena. */}
      {/* Casas de dos plantas: navegador de plantas sobre la maqueta. */}
      <FloorSwitch />
      <ViewerInsets />
      <CinematicVeil />
    </>
  );
}
