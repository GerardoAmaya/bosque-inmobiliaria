'use client';
// Contenedor DOM de una escena 3D. La escena (los hijos) se monta solo cuando el contenedor
// se acerca a la pantalla (o en un momento ocioso tras la carga) y ya no se desmonta; mientras
// está fuera de pantalla no pide cuadros. Debe usarse sin elementos encima que capten el puntero si la escena los necesita.
import { View } from '@react-three/drei';
import { type CSSProperties, type ReactNode, type Ref, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { runtime, type SceneName } from './runtime';

export function Stage3D({
  name,
  className = '',
  style,
  children,
  ref,
  ...dom
}: {
  name: SceneName;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
  ref?: Ref<HTMLDivElement>;
} & Omit<React.HTMLAttributes<HTMLDivElement>, 'children'>) {
  const box = useRef<HTMLDivElement>(null);
  useImperativeHandle(ref, () => box.current as HTMLDivElement);
  const [near, setNear] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    // Montaje anticipado: al acercarse (una pantalla y media antes) o, antes, en un momento
    // ocioso tras la carga (así clonar los modelos y compilar shaders no coincide con el scroll).
    // Una vez montada, la escena se queda: reconstruirla al volver costaría un tirón.
    const mount = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: '150% 0px 150% 0px' });
    const idle = (cb: () => void) => (typeof window.requestIdleCallback === 'function' ? window.requestIdleCallback(cb, { timeout: 6000 }) : window.setTimeout(cb, 2500));
    // En teléfonos no se monta por adelantado: descargar las maquetas al cargar competía con el
    // video de la portada y con la casa que el usuario abre. Se monta al acercarse.
    const phone = window.matchMedia('(max-width: 767px)').matches;
    const delay = phone ? 0 : window.setTimeout(() => idle(() => setNear(true)), name === 'models' ? 2500 : 4500);
    const seen = new IntersectionObserver(
      ([e]) => {
        runtime.onScreen[name] = e.isIntersecting;
        if (e.isIntersecting) runtime.invalidate();
      },
      { rootMargin: '0px' },
    );
    mount.observe(el);
    seen.observe(el);
    return () => {
      mount.disconnect();
      window.clearTimeout(delay);
      seen.disconnect();
      runtime.onScreen[name] = false;
    };
  }, [name]);

  return (
    <div ref={box} className={`stage3d ${className}`} style={style} data-scene={name} {...dom}>
      {near && <View className="stage3d__view">{children}</View>}
    </div>
  );
}
