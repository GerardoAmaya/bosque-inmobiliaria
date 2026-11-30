// Casas de dos plantas (SPACES[id].storeys): cómo se muestran las plantas.
//
// Maqueta 3D ("pelar la planta", como los visores inmobiliarios):
//   alta → la casa armada de verdad: la planta alta sobre la baja, sin techo (por defecto)
//   baja → la planta alta sube y se desvanece y deja ver la planta baja (la escalera queda)
// Plano 2D:
//   both → las dos plantas lado a lado (la alta baja al piso y se corre a +x), con sus cotas
//
// Las casas de una planta ignoran todo esto (sus cuartos no tienen `level`).
import { type LevelId, type RoomTag, roomSize, SPACES, type SpaceId } from './spaces';

/** Vista de las plantas: la planta elegida en 3D, o 'both' en el plano 2D. */
export type FloorView = LevelId | 'both';

/** Plantas del navegador (de arriba hacia abajo, como un ascensor). `label` es la referencia en
 * español; en pantalla se usa t.data.levels[id]. */
export const FLOORS: { id: LevelId; label: string; n: number }[] = [
  { id: 'alta', label: 'Planta alta', n: 2 },
  { id: 'baja', label: 'Planta baja', n: 1 },
];

/**
 * Plano 2D: desplazamiento de la planta alta (m, coordenadas del modelo): +x al lado de la
 * planta baja y -y hasta el piso.
 */
export const EXPLODE = { x: 17.5, y: -3 } as const;
/** 3D, "Planta baja": cuánto sube la planta alta mientras se desvanece (m). */
export const PEEL_RISE = 6;
/** Duración de la separación de plantas del plano 2D (s). */
export const EXPLODE_SECONDS = 0.7;
/** Duración del cambio de planta en 3D (la alta sube y se desvanece, o vuelve) (s). */
export const PEEL_SECONDS = 0.65;

export const hasStoreys = (id: SpaceId | null | undefined) => !!(id && SPACES[id].storeys);

/** Vista efectiva: el plano 2D muestra las plantas lado a lado; en 3D, la planta elegida. */
export const effectiveView = (stage: string, level: LevelId): FloorView => (stage === 'plan' ? 'both' : level);

/** ¿Se ofrecen los cuartos de esa planta en esta vista? (Los cuartos sin planta, siempre.) */
export const levelVisible = (level: LevelId | undefined, view: FloorView) => !level || view === 'both' || level === view;

/** ¿Se ve la geometría de esa planta? En "Planta alta" la baja sigue debajo; en "Planta baja" la alta se va. */
export const pieceShown = (level: LevelId, view: FloorView) => level === 'baja' || view !== 'baja';

/** Posición de una planta en la escena para una vista: desplazamiento en x y altura del piso. */
export function levelPlacement(id: SpaceId, level: LevelId | undefined, view: FloorView): { dx: number; y: number } {
  const st = SPACES[id].storeys;
  if (!st || level !== 'alta') return { dx: 0, y: 0 };
  if (view === 'both') return { dx: EXPLODE.x, y: st.floorHeight + EXPLODE.y };
  return { dx: 0, y: st.floorHeight + (view === 'baja' ? PEEL_RISE : 0) };
}

/** Cuartos de una planta (o todos, si no se indica). */
export const roomsOf = (id: SpaceId, level?: LevelId): RoomTag[] => SPACES[id].rooms.filter((r) => !level || (r.level ?? 'baja') === level);

/** Cuartos que se ofrecen en la vista: en 3D los de la planta elegida; en el plano, todos. */
export const visibleRooms = (id: SpaceId, view: FloorView): RoomTag[] => SPACES[id].rooms.filter((r) => levelVisible(r.level, view));

/** Centro de un cuarto en la escena (x, z) y la altura de su piso, según la vista. */
export function roomInScene(id: SpaceId, room: RoomTag, view: FloorView) {
  const s = roomSize(room);
  const [ox, oz] = SPACES[id].origin ?? [0, 0];
  const p = levelPlacement(id, room.level, view);
  return { ...s, x: s.cx - ox + p.dx, z: s.cz - oz, y: p.y };
}

/** Rectángulo en planta (escena). */
export interface Rect2 {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** Rectángulo de una planta según sus cuartos (en posición armada), por si el modelo no cargó aún. */
function roomsRect(id: SpaceId, level: LevelId): Rect2 {
  const [ox, oz] = SPACES[id].origin ?? [0, 0];
  const rs = roomsOf(id, level).map((r) => r.rect);
  const m = 0.4;
  return {
    minX: Math.min(...rs.map((r) => Math.min(r[0], r[2]))) - ox - m,
    maxX: Math.max(...rs.map((r) => Math.max(r[0], r[2]))) - ox + m,
    minZ: Math.min(...rs.map((r) => Math.min(r[1], r[3]))) - oz - m,
    maxZ: Math.max(...rs.map((r) => Math.max(r[1], r[3]))) - oz + m,
  };
}

/**
 * Encuadre de la maqueta en una vista: centro (escena), altura del piso que se mira, lado mayor y
 * distancia de cámara. "Planta alta" encuadra la casa armada completa; "Planta baja", solo la
 * planta baja; el plano, el par lado a lado. `boxes`: cajas reales de cada planta en posición
 * armada (las reporta SpaceWorld); sin ellas se estiman con los cuartos.
 * Devuelve null para las casas de una planta (usan su `viewDistance`, centradas en el origen).
 */
export function framing(id: SpaceId, view: FloorView, boxes?: Partial<Record<LevelId, Rect2>> | null) {
  const st = SPACES[id].storeys;
  if (!st) return null;
  const levels: LevelId[] = view === 'baja' ? ['baja'] : ['baja', 'alta'];
  let r: Rect2 | null = null;
  for (const level of levels) {
    const b = boxes?.[level] ?? roomsRect(id, level);
    const dx = view === 'both' && level === 'alta' ? EXPLODE.x : 0;
    const s = { minX: b.minX + dx, maxX: b.maxX + dx, minZ: b.minZ, maxZ: b.maxZ };
    r = r ? { minX: Math.min(r.minX, s.minX), maxX: Math.max(r.maxX, s.maxX), minZ: Math.min(r.minZ, s.minZ), maxZ: Math.max(r.maxZ, s.maxZ) } : s;
  }
  const rect = r!;
  const span = Math.max(rect.maxX - rect.minX, rect.maxZ - rect.minZ);
  return {
    cx: (rect.minX + rect.maxX) / 2,
    cz: (rect.minZ + rect.maxZ) / 2,
    /** Altura del piso de la planta que se mira (la alta, en la casa armada). */
    y: view === 'alta' ? st.floorHeight : 0,
    w: rect.maxX - rect.minX,
    d: rect.maxZ - rect.minZ,
    span,
    /** El par lado a lado es largo y bajo; una planta (o la casa armada, de 6 m de alto) necesita más aire. */
    distance: span * (view === 'both' ? 0.95 : 1.4),
    rect,
  };
}
