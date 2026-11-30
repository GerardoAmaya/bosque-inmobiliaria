'use client';
// Sección Ubicación (superficie de cal). Mapa ilustrado (SVG propio, no a escala) cuyas vías se
// dibujan al entrar; al lado, los tiempos en auto como barras que crecen con el scroll. Pasar por
// un destino traza la ruta desde Bosque Alto en el mapa.
import { motion } from 'motion/react';
import { useRef, useState } from 'react';
import { gsap, MOTION_OK, useGSAP } from './gsap';
import { Icon } from './icons';
import { useI18n } from '@/i18n/client';
import { Eyebrow, Reveal, SplitText, useReduce } from './primitives';

const HOME = { x: 520, y: 330 };

const POIS = [
  { id: 'cafetalito', min: 4, x: 410, y: 292 },
  { id: 'colegios', min: 6, x: 430, y: 168 },
  { id: 'carmen', min: 7, x: 322, y: 232 },
  { id: 'salud', min: 9, x: 352, y: 168 },
  { id: 'merliot', min: 10, x: 610, y: 150 },
  { id: 'cuscatlan', min: 15, x: 712, y: 108 },
  { id: 'ss', min: 25, x: 772, y: 58 },
  { id: 'playa', min: 35, x: 470, y: 535 },
  { id: 'aeropuerto', min: 50, x: 770, y: 505 },
] as const;
const MAX_MIN = 50;

const ROADS = [
  { id: 'ca1', d: 'M-10 214 C 140 236 290 196 470 206 S 690 232 810 198', main: true, label: true, lx: 90, ly: 232 },
  { id: 'puerto', d: 'M470 206 C 462 290 505 380 478 470 S 468 540 470 570', main: true, label: true, lx: 488, ly: 452 },
  { id: 'merliot', d: 'M470 206 C 560 168 650 128 810 88', main: true, label: true, lx: 640, ly: 176 },
  { id: 'chiltiupan', d: 'M210 570 C 260 450 330 360 470 206', main: false, label: true, lx: 228, ly: 470 },
  { id: 'access', d: 'M486 322 L 520 330', main: false },
  { id: 'aero', d: 'M478 470 C 580 470 690 490 810 520', main: false },
  { id: 's1', d: 'M280 180 L 400 260', main: false },
  { id: 's2', d: 'M300 160 L 300 280', main: false },
  { id: 's3', d: 'M260 240 L 420 236', main: false },
  { id: 's4', d: 'M350 150 L 360 290', main: false },
];

const route = (p: { x: number; y: number }) => {
  const mx = (HOME.x + p.x) / 2 + (p.y - HOME.y) * 0.12;
  const my = (HOME.y + p.y) / 2 - (p.x - HOME.x) * 0.12;
  return `M${HOME.x} ${HOME.y} Q ${mx} ${my} ${p.x} ${p.y}`;
};

export function Location() {
  const reduce = useReduce();
  const root = useRef<HTMLElement>(null);
  const [active, setActive] = useState<string | null>(null);
  const { t } = useI18n();
  const tl = t.location;
  const draw = (delay: number, duration = 1.8) =>
    reduce
      ? {}
      : { initial: { pathLength: 0 }, whileInView: { pathLength: 1 }, viewport: { once: true, margin: '0px 0px -15% 0px' }, transition: { duration, delay, ease: [0.65, 0, 0.35, 1] as const } };

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_OK, () => {
        gsap.from('.trip__bar i', {
          scaleX: 0,
          ease: 'none',
          stagger: 0.05,
          scrollTrigger: { trigger: '.trips', start: 'top 85%', end: 'bottom 60%', scrub: 0.6 },
        });
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  return (
    <section ref={root} id="ubicacion" className="loc section section--paper" aria-labelledby="loc-title">
      <div className="wrap">
        <div className="loc__head">
          <div>
            <Eyebrow n="04" tone="light">
              {tl.eyebrow}
            </Eyebrow>
            <SplitText id="loc-title" className="font-display loc__title" lines={[{ text: tl.title[0] }, { text: tl.title[1], em: true }]} />
          </div>
          <Reveal delay={0.1}>
            <p className="loc__lead">{tl.lead}</p>
          </Reveal>
        </div>

        <div className="loc__grid">
          <div className="loc__map" onMouseLeave={() => setActive(null)}>
            <svg viewBox="0 0 800 560" role="img" aria-labelledby="loc-map-title">
              <title id="loc-map-title">{tl.mapTitle}</title>
              <defs>
                <pattern id="loc-dots" width="10" height="10" patternUnits="userSpaceOnUse">
                  <circle cx="2" cy="2" r="1.3" className="loc-dot" />
                </pattern>
              </defs>
              <g className="loc-contours">
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <motion.ellipse key={i} cx={150} cy={96} rx={44 + i * 30} ry={30 + i * 21} transform="rotate(-14 150 96)" {...draw(0.1 + i * 0.08, 2.2)} />
                ))}
                <text x="150" y="100" textAnchor="middle" className="loc-label loc-label--muted">
                  {tl.volcano}
                </text>
              </g>
              <path d="M560 380 C 610 350 690 360 720 410 C 700 455 620 470 575 440 Z" fill="url(#loc-dots)" className="loc-green" />
              <path d="M180 330 C 240 300 300 330 300 380 C 270 430 200 430 170 390 Z" fill="url(#loc-dots)" className="loc-green" />
              <circle cx="410" cy="292" r="26" className="loc-park" />
              <text x="640" y="420" textAnchor="middle" className="loc-label loc-label--muted">
                {tl.coffee}
              </text>
              {ROADS.map((r, i) => (
                <motion.path key={r.id} d={r.d} className={r.main ? 'loc-road loc-road--main' : 'loc-road'} fill="none" {...draw(0.2 + i * 0.07)} />
              ))}
              {ROADS.filter((r) => r.label).map((r) => (
                <text key={`l-${r.id}`} x={r.lx} y={r.ly} className="loc-label loc-label--road">
                  {tl.roads[r.id as keyof typeof tl.roads]}
                </text>
              ))}
              <text x="300" y="300" textAnchor="middle" className="loc-label loc-label--town">
                {tl.town}
              </text>
              {POIS.map((p) => (
                <path key={`r-${p.id}`} d={route(p)} className={`loc-route ${active === p.id ? 'is-on' : ''}`} fill="none" pathLength={1} />
              ))}
              {POIS.map((p, i) => (
                <motion.g
                  key={p.id}
                  className={`loc-poi ${active === p.id ? 'is-on' : ''}`}
                  initial={reduce ? false : { opacity: 0, scale: 0.4 }}
                  whileInView={{ opacity: 1, scale: 1 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.5, delay: 0.9 + i * 0.06, ease: [0.22, 1, 0.36, 1] }}
                  style={{ transformOrigin: `${p.x}px ${p.y}px` }}
                  onMouseEnter={() => setActive(p.id)}
                >
                  <circle cx={p.x} cy={p.y} r="13" />
                  <text x={p.x} y={p.y} textAnchor="middle" dominantBaseline="central">
                    {i + 1}
                  </text>
                </motion.g>
              ))}
              <g className="loc-home">
                <circle cx={HOME.x} cy={HOME.y} r="34" className="loc-home__pulse" />
                <circle cx={HOME.x} cy={HOME.y} r="17" className="loc-home__dot" />
                <path d={`M${HOME.x - 7} ${HOME.y + 3} l7 -7 l7 7 v6 h-14z`} className="loc-home__icon" />
                <text x={HOME.x + 26} y={HOME.y + 5} className="loc-label loc-label--home font-display">
                  Bosque Alto
                </text>
              </g>
            </svg>
            <p className="loc__note">{tl.mapNote}</p>
          </div>

          <div className="loc__side">
            <p className="trips__head">
              <span>{tl.from}</span>
              <span>{tl.unit}</span>
            </p>
            <ol className="trips">
              {POIS.map((p, i) => (
                <li key={p.id}>
                  <button
                    type="button"
                    className={`trip ${active === p.id ? 'is-on' : ''}`}
                    onMouseEnter={() => setActive(p.id)}
                    onFocus={() => setActive(p.id)}
                    onClick={() => setActive((a) => (a === p.id ? null : p.id))}
                    aria-pressed={active === p.id}
                  >
                    <span className="trip__n">{i + 1}</span>
                    <span className="trip__txt">
                      <strong>{tl.pois[p.id].name}</strong>
                      <span>{tl.pois[p.id].kind}</span>
                    </span>
                    <span className="trip__min">
                      <b className="font-display">{p.min}</b> {tl.min}
                    </span>
                    <span className="trip__bar" aria-hidden>
                      <i style={{ width: `${(p.min / MAX_MIN) * 100}%` }} />
                    </span>
                  </button>
                </li>
              ))}
            </ol>
            <p className="loc__disclaimer">
              <Icon name="car" /> {tl.disclaimer}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
