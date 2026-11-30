'use client';
// Un solo lienzo WebGL para todo el 3D de la landing. Queda fijo detrás de las secciones
// (z-index -1, sin eventos) y cada escena se dibuja con tijera en el rectángulo de su
// contenedor DOM (<View> de drei). Se renderiza bajo demanda: al hacer scroll, al
// redimensionar y mientras alguna escena en pantalla está animándose.
import { View } from '@react-three/drei';
import { Canvas, useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import * as THREE from 'three';
import { runtime } from './runtime';

function Invalidator() {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    runtime.invalidate = () => invalidate();
    const on = () => invalidate();
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    return () => {
      runtime.invalidate = () => {};
      window.removeEventListener('scroll', on);
      window.removeEventListener('resize', on);
    };
  }, [invalidate]);
  return null;
}

export default function LandingCanvas() {
  return (
    <Canvas
      className="landing-canvas"
      style={{ position: 'fixed', inset: 0, zIndex: -1, pointerEvents: 'none' }}
      frameloop="demand"
      shadows="percentage"
      dpr={[1, 2]}
      gl={{ alpha: true, antialias: true, powerPreference: 'high-performance', toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
      onCreated={({ gl }) => {
        gl.setClearColor('#000000', 0);
        gl.localClippingEnabled = true;
        // En producción no se consulta el log de cada shader: esa consulta obliga a esperar la
        // compilación en el hilo principal (congela la transición) y anula la compilación en paralelo.
        gl.debug.checkShaderErrors = process.env.NODE_ENV !== 'production';
        // Solo en desarrollo: los scripts de QA miden el renderizador.
        if (process.env.NODE_ENV !== 'production') (window as unknown as { __landingGL: THREE.WebGLRenderer }).__landingGL = gl;
      }}
    >
      <Invalidator />
      <View.Port />
    </Canvas>
  );
}
