'use client';
// Atmósfera por etapa:
// - Portada: render fotorrealista (HTML, fuera del canvas).
// - Maqueta y plano: estudio oscuro (el degradado del fondo vive en CSS, detrás del canvas).
import { Environment, Lightformer } from '@react-three/drei';
import { type TimeOfDay, useExperience } from '@/lib/store';

/** Luces del estudio (las maquetas tienen la luz horneada; esto da reflejos y relleno). */
const STUDIO: Record<TimeOfDay, { key: string; keyIntensity: number; fill: string; ambient: number }> = {
  day: { key: '#fff8ee', keyIntensity: 2.4, fill: '#a9c2e6', ambient: 0.6 },
  sunset: { key: '#ffb37a', keyIntensity: 2.6, fill: '#8796cc', ambient: 0.45 },
  night: { key: '#9db1ff', keyIntensity: 0.9, fill: '#3a4a78', ambient: 0.32 },
};

export function Atmosphere() {
  const timeOfDay = useExperience((s) => s.timeOfDay);
  const st = STUDIO[timeOfDay];

  return (
    <>
      <ambientLight intensity={st.ambient} />
      <directionalLight position={[60, 120, 40]} intensity={st.keyIntensity} color={st.key} />
      <directionalLight position={[-60, 60, -40]} intensity={0.9} color={st.fill} />
      <Environment resolution={128} frames={1}>
        <Lightformer form="rect" intensity={timeOfDay === 'night' ? 0.4 : 1.8} color={st.key} position={[0, 6, -10]} scale={[20, 6, 1]} />
        <Lightformer form="ring" intensity={0.6} color="#ffffff" position={[8, 8, 8]} scale={4} />
      </Environment>
    </>
  );
}

