'use client';
// Raíz 3D: una sola escena persistente. Cambiar de etapa no recarga la página;
// la cámara viaja y el contenido se intercambia detrás del portal.
import { Canvas } from '@react-three/fiber';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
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
 * Modelos a preparar de antemano (descargar el glb, subir texturas, compilar shaders): el que se
 * toca o queda bajo el cursor, de inmediato; y en segundo plano, tras la intro y con la portada ya
 * andando, los demás UNO POR UNO (cada uno empieza cuando el anterior terminó). En una red lenta
 * pedirlos todos juntos competía con el video de la portada y con el vuelo a la casa.
 */
function useWarmList() {
  const hover = useExperience((s) => s.hoverModel);
  const introDone = useExperience((s) => s.heroIntro === 'done');
  const [list, setList] = useState<ModelId[]>([]);
  const background = useRef(false);
  useEffect(() => {
    if (!introDone) return;
    const t = window.setTimeout(() => {
      background.current = true;
      setList((l) => (l.length ? l : [MODEL_ORDER[0]]));
    }, 2500);
    return () => window.clearTimeout(t);
  }, [introDone]);
  // Terminó uno: sigue el próximo de la lista (solo una vez arrancado el segundo plano).
  const onReady = useCallback((done: ModelId) => {
    if (!background.current) return;
    setList((l) => {
      const base = l.includes(done) ? l : [...l, done];
      const next = MODEL_ORDER.find((m) => !base.includes(m));
      return next ? [...base, next] : base;
    });
  }, []);
  // El modelo bajo el cursor (o tocado) se prepara de inmediato (lo preparado queda guardado).
  return { list: hover && !list.includes(hover) ? [...list, hover] : list, onReady };
}

export default function Experience() {
  const stage = useExperience((s) => s.stage);
  const space = useExperience((s) => s.space);
  const inSpace = stage === 'space' || stage === 'plan';
  const { list: warm, onReady } = useWarmList();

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
            <SpaceWarmup id={id} onReady={onReady} />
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
