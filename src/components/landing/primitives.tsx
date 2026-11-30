'use client';
// Piezas de movimiento compartidas por las secciones de la landing.
import { animate, motion, useInView, useMotionValueEvent, useReducedMotion, useSpring } from 'motion/react';
import { type CSSProperties, type ElementType, Fragment, type ReactNode, useEffect, useRef, useSyncExternalStore } from 'react';
import { formatUSD } from '@/lib/inventory';
import { gsap, MOTION_OK, useGSAP } from './gsap';

export const EASE = [0.22, 1, 0.36, 1] as const;

const RM = '(prefers-reduced-motion: reduce)';
const subscribeRM = (cb: () => void) => {
  const m = window.matchMedia(RM);
  m.addEventListener('change', cb);
  return () => m.removeEventListener('change', cb);
};
/**
 * "Reducir movimiento" sin desajustes de hidratación: en el servidor y durante la hidratación
 * vale false; justo después toma el valor real (useReducedMotion de motion lo lee antes).
 */
export function useReduce() {
  return useSyncExternalStore(subscribeRM, () => window.matchMedia(RM).matches, () => false);
}

export interface SplitLine {
  text: string;
  /** Línea en cursiva con el color de acento. */
  em?: boolean;
}

/**
 * Título que entra letra por letra: cada letra sube desde una máscara por palabra con un leve
 * giro. `play` lo controla desde fuera (portada); si no, se activa al entrar en pantalla.
 * Los lectores de pantalla leen el texto completo (aria-label), no las letras sueltas.
 */
export function SplitText({
  lines,
  as = 'h2',
  className = '',
  id,
  play,
  delay = 0,
  stagger = 0.016,
  lineGap = 0.08,
}: {
  lines: SplitLine[];
  as?: 'h1' | 'h2' | 'h3' | 'p';
  className?: string;
  id?: string;
  play?: boolean;
  delay?: number;
  stagger?: number;
  lineGap?: number;
}) {
  const ref = useRef<HTMLHeadingElement>(null);
  const inView = useInView(ref, { once: true, margin: '0px 0px -10% 0px' });
  const on = play ?? inView;
  const Tag = as;
  let i = 0;
  return (
    <Tag ref={ref} id={id} className={`split ${className}`} data-on={on} aria-label={lines.map((l) => l.text).join(' ')}>
      {lines.map((line, li) => {
        const words = line.text.split(' ');
        const content = words.map((w, wi) => (
          <Fragment key={wi}>
            <span className="split__word">
              {[...w].map((ch, ci) => {
                const d = delay + li * lineGap + i++ * stagger;
                return (
                  <span key={ci} className="split__ch" style={{ '--d': `${d.toFixed(3)}s` } as CSSProperties}>
                    {ch}
                  </span>
                );
              })}
            </span>
            {wi < words.length - 1 ? ' ' : null}
          </Fragment>
        ));
        return (
          <span key={li} className="split__line" aria-hidden>
            {line.em ? <em>{content}</em> : content}
          </span>
        );
      })}
    </Tag>
  );
}

/** Texto que se "enciende" palabra por palabra al hacer scroll (scrub), con un leve giro en X. */
export function ScrubText({ text, as = 'p', className = '', accent = [] }: { text: string; as?: ElementType; className?: string; accent?: string[] }) {
  const ref = useRef<HTMLElement>(null);
  const Tag = as;
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        const words = ref.current?.querySelectorAll('.scrub-w');
        if (!words?.length) return;
        gsap.fromTo(
          words,
          { opacity: 0.14, rotateX: -70, y: 10 },
          { opacity: 1, rotateX: 0, y: 0, stagger: 0.06, ease: 'none', scrollTrigger: { trigger: ref.current, start: 'top 85%', end: 'bottom 55%', scrub: 0.5 } },
        );
      });
      return () => mm.revert();
    },
    { scope: ref },
  );
  return (
    <Tag ref={ref} className={`scrub ${className}`}>
      {text.split(' ').map((w, i) => (
        <Fragment key={i}>
          <span className={`scrub-w ${accent.includes(w.replace(/[.,]/g, '')) ? 'is-accent' : ''}`}>{w}</span>{' '}
        </Fragment>
      ))}
    </Tag>
  );
}

/** Aparición suave al entrar en pantalla. */
export function Reveal({ children, delay = 0, y = 24, className = '', as = 'div' }: { children: ReactNode; delay?: number; y?: number; className?: string; as?: 'div' | 'li' | 'p' | 'span' | 'header' }) {
  const M = motion[as];
  return (
    <M
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '0px 0px -10% 0px' }}
      transition={{ duration: 0.9, delay, ease: EASE }}
    >
      {children}
    </M>
  );
}

/**
 * Botón "magnético": con un puntero fino, el botón se inclina hacia el cursor y su texto lo
 * sigue un poco más (paralaje). Envuelve un único botón o enlace.
 */
export function Magnetic({ children, strength = 0.32, className = '' }: { children: ReactNode; strength?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduce = useReducedMotion();
  const x = useSpring(0, { stiffness: 260, damping: 18, mass: 0.6 });
  const y = useSpring(0, { stiffness: 260, damping: 18, mass: 0.6 });
  const move = (e: React.PointerEvent) => {
    if (reduce || e.pointerType !== 'mouse' || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    x.set((e.clientX - (r.left + r.width / 2)) * strength);
    y.set((e.clientY - (r.top + r.height / 2)) * strength * 1.2);
  };
  const leave = () => {
    x.set(0);
    y.set(0);
  };
  return (
    <motion.span ref={ref} className={`magnetic ${className}`} style={{ x, y }} onPointerMove={move} onPointerLeave={leave}>
      {children}
    </motion.span>
  );
}

/** Inclinación en perspectiva que sigue al cursor (máx. `max` grados). */
export function Tilt({ children, className = '', max = 5 }: { children: ReactNode; className?: string; max?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const rx = useSpring(0, { stiffness: 180, damping: 20 });
  const ry = useSpring(0, { stiffness: 180, damping: 20 });
  return (
    <motion.div
      ref={ref}
      className={`tilt ${className}`}
      style={{ rotateX: rx, rotateY: ry, transformPerspective: 900 }}
      onPointerMove={(e) => {
        if (reduce || e.pointerType !== 'mouse' || !ref.current) return;
        const r = ref.current.getBoundingClientRect();
        ry.set(((e.clientX - r.left) / r.width - 0.5) * 2 * max);
        rx.set(-((e.clientY - r.top) / r.height - 0.5) * 2 * max);
      }}
      onPointerLeave={() => {
        rx.set(0);
        ry.set(0);
      }}
    >
      {children}
    </motion.div>
  );
}

/** Monto en dólares que se desliza hasta el valor nuevo (resorte). */
export function AnimatedUSD({ value, className = '' }: { value: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduce = useReducedMotion();
  const spring = useSpring(value, { stiffness: 120, damping: 22 });
  useEffect(() => {
    if (reduce) spring.jump(value);
    else spring.set(value);
  }, [value, reduce, spring]);
  useMotionValueEvent(spring, 'change', (v) => {
    if (ref.current) ref.current.textContent = formatUSD(v);
  });
  return (
    <span ref={ref} className={`tabular-nums ${className}`}>
      {formatUSD(value)}
    </span>
  );
}

/**
 * Odómetro: cada dígito es un rodillo 0–9 que gira hasta su valor. Las columnas se alinean por
 * la derecha para que las unidades no salten al cambiar la cantidad de cifras.
 */
export function Odometer({ text, className = '' }: { text: string; className?: string }) {
  const chars = [...text];
  return (
    <span className={`odo ${className}`} aria-label={text} role="text">
      {chars.map((ch, i) => {
        const key = chars.length - i;
        if (!/\d/.test(ch))
          return (
            <span key={`s${key}-${ch}`} className="odo__sep" aria-hidden>
              {ch}
            </span>
          );
        const d = Number(ch);
        return (
          <span key={`d${key}`} className="odo__col" aria-hidden>
            <span className="odo__ghost">0</span>
            <span className="odo__reel" style={{ transform: `translateY(${-d * 10}%)` }}>
              {'0123456789'.split('').map((n) => (
                <span key={n}>{n}</span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
}

/** Número que cuenta hasta su valor al aparecer. */
const roundInt = (v: number) => String(Math.round(v));

export function Counter({ value, format = roundInt, duration = 1.8, from = 0 }: { value: number; format?: (v: number) => string; duration?: number; from?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: '0px 0px -12% 0px' });
  const reduce = useReducedMotion();
  const last = useRef(from);
  useEffect(() => {
    const el = ref.current;
    if (!el || !inView || reduce) return;
    const controls = animate(last.current, value, { duration, ease: EASE, onUpdate: (v) => (el.textContent = format(v)) });
    last.current = value;
    return () => controls.stop();
  }, [inView, reduce, value, duration, format]);
  return (
    <span ref={ref} className="tabular-nums">
      {format(value)}
    </span>
  );
}

/** Rótulo de sección: número + filete + nombre. */
export function Eyebrow({ n, children, tone = 'dark' }: { n: string; children: ReactNode; tone?: 'dark' | 'light' }) {
  return (
    <p className={`section-eyebrow ${tone === 'light' ? 'is-light' : ''}`}>
      <span className="section-eyebrow__n">{n}</span>
      <span className="section-eyebrow__rule" aria-hidden />
      <span className="section-eyebrow__t">{children}</span>
    </p>
  );
}
