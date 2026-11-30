// Iconos de línea (SVG en línea, sin fuentes de iconos). Trazo = currentColor.
import { motion } from 'motion/react';

type P = { className?: string; draw?: boolean };

const paths: Record<string, string[]> = {
  access: ['M24 5 8 11v11c0 10 7 17.5 16 21 9-3.5 16-11 16-21V11L24 5Z', 'm17 24 5 5 9-10'],
  pool: ['M6 33c3 0 3-2 6-2s3 2 6 2 3-2 6-2 3 2 6 2 3-2 6-2 3 2 6 2', 'M6 40c3 0 3-2 6-2s3 2 6 2 3-2 6-2 3 2 6 2 3-2 6-2 3 2 6 2', 'M16 29V12a4 4 0 0 1 8 0', 'M30 29V12a4 4 0 0 1 8 0', 'M16 18h14', 'M16 24h14'],
  park: ['M24 43V26', 'M24 30l-6-5', 'M24 27l7-6', 'M24 6c-7 0-12 5.5-12 12 0 5 3.5 9 8 10.5h8C32.5 27 36 23 36 18c0-6.5-5-12-12-12Z', 'M10 43h28'],
  clubhouse: ['M6 22 24 8l18 14', 'M10 19v23h28V19', 'M20 42V31h8v11', 'M15 25h5v4h-5z', 'M28 25h5v4h-5z'],
  gym: ['M14 16v16', 'M34 16v16', 'M9 20v8', 'M39 20v8', 'M14 24h20', 'M5 24h4', 'M39 24h4'],
  pin: ['M24 43s13-12.2 13-23a13 13 0 1 0-26 0c0 10.8 13 23 13 23Z', 'M24 25a5 5 0 1 0 0-10 5 5 0 0 0 0 10Z'],
  clock: ['M24 42a18 18 0 1 0 0-36 18 18 0 0 0 0 36Z', 'M24 14v10l7 4'],
  check: ['m12 25 8 8 16-17'],
  car: ['M8 30v-6l4-9h24l4 9v6', 'M6 30h36v6H6z', 'M13 36v4', 'M35 36v4', 'M12 24h24'],
};

export function Icon({ name, className = '', draw = false }: P & { name: keyof typeof paths | string }) {
  const d = paths[name] ?? paths.pin;
  return (
    <svg viewBox="0 0 48 48" className={`icon ${className}`} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {d.map((p, i) =>
        draw ? (
          <motion.path
            key={i}
            d={p}
            initial={{ pathLength: 0 }}
            whileInView={{ pathLength: 1 }}
            viewport={{ once: true, margin: '0px 0px -10% 0px' }}
            transition={{ duration: 1.2, delay: 0.15 + i * 0.12, ease: [0.65, 0, 0.35, 1] }}
          />
        ) : (
          <path key={i} d={p} />
        ),
      )}
    </svg>
  );
}
