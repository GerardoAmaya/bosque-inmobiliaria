'use client';
// Recorrido por espacios: miniplano de la casa con el espacio actual resaltado (se puede tocar),
// nombre y medidas, una barra segmentada con el avance (cada segmento lleva a su espacio) y ‹ ›.
// También responde a las flechas del teclado (Esc vuelve a toda la casa).
import { AnimatePresence, motion } from 'motion/react';
import { useEffect } from 'react';
import { EXPLODE, effectiveView, visibleRooms } from '@/lib/levels';
import { type RoomTag, roomSize, SPACES } from '@/lib/spaces';
import { useI18n } from '@/i18n/client';
import { useViewerLayout } from '@/lib/layout';
import { roomLabel } from '@/i18n/dictionaries';
import { useExperience } from '@/lib/store';

const ease = [0.22, 1, 0.36, 1] as const;

const Chevron = ({ dir }: { dir: 'left' | 'right' }) => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={dir === 'left' ? 'M10 3.5 5.5 8l4.5 4.5' : 'M6 3.5 10.5 8 6 12.5'} />
  </svg>
);

const HouseIcon = (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden>
    <path d="M2.5 7.2 8 2.8l5.5 4.4V13a.5.5 0 0 1-.5.5H3a.5.5 0 0 1-.5-.5V7.2Z" />
    <path d="M6.3 13.5V9.8h3.4v3.7" />
  </svg>
);

/** Rectángulo del espacio en el miniplano (en el plano de dos plantas, la alta va al lado). */
const rectOf = (r: RoomTag, besides: boolean) => {
  const dx = besides && r.level === 'alta' ? EXPLODE.x : 0;
  return { x0: Math.min(r.rect[0], r.rect[2]) + dx, z0: Math.min(r.rect[1], r.rect[3]), x1: Math.max(r.rect[0], r.rect[2]) + dx, z1: Math.max(r.rect[1], r.rect[3]) };
};

function MiniPlan({ rooms, current, besides, onPick }: { rooms: RoomTag[]; current: string | null; besides: boolean; onPick: (name: string) => void }) {
  const rects = rooms.map((r) => ({ r, ...rectOf(r, besides) }));
  const minX = Math.min(...rects.map((q) => q.x0));
  const minZ = Math.min(...rects.map((q) => q.z0));
  const maxX = Math.max(...rects.map((q) => q.x1));
  const maxZ = Math.max(...rects.map((q) => q.z1));
  const pad = 0.4;
  return (
    <svg className="room-tour__map" viewBox={`${minX - pad} ${minZ - pad} ${maxX - minX + pad * 2} ${maxZ - minZ + pad * 2}`} preserveAspectRatio="xMidYMid meet" aria-hidden>
      {rects.map(({ r, x0, z0, x1, z1 }) => (
        <rect
          key={r.name}
          x={x0 + 0.06}
          y={z0 + 0.06}
          width={Math.max(0.1, x1 - x0 - 0.12)}
          height={Math.max(0.1, z1 - z0 - 0.12)}
          rx={0.18}
          className={r.name === current ? 'is-on' : undefined}
          onClick={() => onPick(r.name)}
        />
      ))}
    </svg>
  );
}

export function RoomTour() {
  const space = useExperience((s) => s.space);
  const stage = useExperience((s) => s.stage);
  const level = useExperience((s) => s.level);
  const focusRoom = useExperience((s) => s.focusRoom);
  const setFocusRoom = useExperience((s) => s.setFocusRoom);
  const advisorOpen = useExperience((s) => s.advisorOpen);
  const { t, fmt } = useI18n();
  const pill = useViewerLayout() !== 'desktop';

  const def = space ? SPACES[space] : null;
  const view = effectiveView(stage, level);
  const rooms = space && def ? (def.storeys ? visibleRooms(space, view) : def.rooms) : [];
  const idx = rooms.findIndex((r) => r.name === focusRoom);
  const room = idx >= 0 ? rooms[idx] : null;

  const step = (d: 1 | -1) => {
    if (!rooms.length) return;
    const next = idx < 0 ? (d === 1 ? 0 : rooms.length - 1) : (idx + d + rooms.length) % rooms.length;
    setFocusRoom(rooms[next].name);
  };

  useEffect(() => {
    if (advisorOpen) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (e.key === 'ArrowRight') step(1);
      else if (e.key === 'ArrowLeft') step(-1);
      else if (e.key === 'Escape' && focusRoom) setFocusRoom(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!def || !rooms.length) return null;
  const size = room ? roomSize(room) : null;
  const levelName = def.storeys ? (room ? t.data.levels[room.level ?? 'baja'] : view === 'both' ? t.tour.both : t.data.levels[view]) : null;
  const pad = (n: number) => String(n).padStart(2, '0');

  // Teléfonos y tabletas: una píldora de una línea (‹ nombre · m² ›) sobre la hoja de la casa.
  if (pill) {
    return (
      <div className="room-tour-pos room-tour-pos--pill">
        <motion.nav
          aria-label={t.tour.label}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 12 }}
          transition={{ duration: 0.4, ease, delay: 0.15 }}
          className="room-tour room-tour--pill glass pointer-events-auto"
        >
          <button type="button" className="room-tour__btn" onClick={() => step(-1)} aria-label={t.tour.prev}>
            <Chevron dir="left" />
          </button>
          <p className="room-tour__line" aria-live="polite">
            {room && size ? (
              <>
                <span className="room-tour__line-name">{roomLabel(t, room.name)}</span>
                <span className="room-tour__line-area tabular-nums">
                  {' · '}
                  {fmt.dec(size.area, 1)} m²
                </span>
              </>
            ) : (
              <>
                <span className="room-tour__line-name">{t.tour.title}</span>
                <span className="room-tour__line-area tabular-nums"> · {t.tour.count(rooms.length)}</span>
              </>
            )}
          </p>
          <button type="button" className="room-tour__btn" onClick={() => step(1)} aria-label={t.tour.next}>
            <Chevron dir="right" />
          </button>
          {room && (
            <button type="button" className="room-tour__btn room-tour__home" onClick={() => setFocusRoom(null)} aria-label={t.tour.all} title={t.tour.allTitle}>
              {HouseIcon}
            </button>
          )}
        </motion.nav>
      </div>
    );
  }

  return (
    // El contenedor posiciona (con transform); la animación va en el hijo para no pisar el centrado.
    <div className="room-tour-pos">
      <motion.nav
        aria-label={t.tour.label}
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 16 }}
        transition={{ duration: 0.5, ease, delay: 0.2 }}
        className="room-tour glass pointer-events-auto"
      >
        <div className="room-tour__main">
          <MiniPlan rooms={rooms} current={room?.name ?? null} besides={view === 'both' && !!def.storeys} onPick={(n) => setFocusRoom(n)} />

          <div className="room-tour__body" aria-live="polite">
            <p className="room-tour__meta">
              <span className="tabular-nums">{room ? `${pad(idx + 1)} / ${pad(rooms.length)}` : t.tour.count(rooms.length)}</span>
              {levelName && <span> · {levelName}</span>}
            </p>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={room?.name ?? 'all'}
                initial={{ opacity: 0, y: 8, filter: 'blur(4px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                exit={{ opacity: 0, y: -8, filter: 'blur(4px)' }}
                transition={{ duration: 0.28, ease }}
              >
                <p className="room-tour__name font-display">{room ? roomLabel(t, room.name) : t.tour.title}</p>
                <p className="room-tour__dims">
                  {room && size ? (
                    <>
                      <span className="tabular-nums">
                        {fmt.dec(size.w, 2)} × {fmt.dec(size.d, 2)} m
                      </span>
                      <span className="room-tour__area tabular-nums">{fmt.dec(size.area, 1)} m²</span>
                    </>
                  ) : (
                    t.tour.hint
                  )}
                </p>
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="room-tour__nav">
            <button type="button" className="room-tour__btn" onClick={() => step(-1)} aria-label={t.tour.prev}>
              <Chevron dir="left" />
            </button>
            <button type="button" className="room-tour__btn" onClick={() => step(1)} aria-label={t.tour.next}>
              <Chevron dir="right" />
            </button>
            <button type="button" className="room-tour__btn room-tour__home" onClick={() => setFocusRoom(null)} aria-label={t.tour.all} aria-pressed={!room} title={t.tour.allTitle}>
              {HouseIcon}
            </button>
          </div>
        </div>

        <div className="room-tour__steps" role="group" aria-label={t.tour.steps}>
          {rooms.map((r, i) => (
            <button
              key={r.name}
              type="button"
              aria-label={roomLabel(t, r.name)}
              aria-current={i === idx ? 'step' : undefined}
              className={`room-tour__seg ${i === idx ? 'is-on' : idx >= 0 && i < idx ? 'is-past' : ''}`}
              onClick={() => setFocusRoom(r.name)}
            />
          ))}
        </div>
      </motion.nav>
    </div>
  );
}
