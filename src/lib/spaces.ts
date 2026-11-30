// Espacios recorribles: tipologías de apartamento y amenidades.
// Las coordenadas de cuartos están en el sistema nativo del modelo (metros,
// ya escalado); `origin` es el punto que queda en (0,0) de la escena.
import type { RoomName } from '@/i18n/dictionaries/es';
import type { ModelId } from './inventory';

export type SpaceId = ModelId;

export type LevelId = 'baja' | 'alta';

export interface RoomTag {
  /** ID estable del espacio (su nombre en español); la traducción va en t.data.rooms. */
  name: RoomName;
  /** x0, z0, x1, z1 (en la posición armada de la casa: la planta alta ya desplazada) */
  rect: [number, number, number, number];
  /** Planta del espacio (solo en casas de dos plantas). */
  level?: LevelId;
}

/**
 * Casa de dos plantas: el glb trae nodos raíz por pieza, ya armados (la planta alta encima).
 * La planta alta se puede levantar/separar para ver ambas plantas a la vez.
 */
export interface Storeys {
  /** Altura de entrepiso (m): la planta alta está a esta altura en el glb. */
  floorHeight: number;
  /** `name`: nombre en español (referencia); en pantalla se usa t.data.levels[id]. */
  levels: { id: LevelId; name: string; nodes: string[] }[];
}

export interface SpaceDef {
  id: SpaceId;
  url: string;
  scale: number;
  /** Centro nativo (ya escalado) que se lleva al origen. Si falta, se calcula. */
  origin?: [number, number];
  /** Iluminación horneada en las texturas: se renderiza sin luces (MeshBasic). */
  baked: boolean;
  /** Altura del techo que se agrega al caminar (los modelos tipo maqueta no traen techo). */
  ceiling?: number;
  /** Nodos que se ocultan en vista maqueta (techos, cubiertas). */
  roofHint?: number;
  rooms: RoomTag[];
  storeys?: Storeys;
  /** Distancia de cámara para la vista maqueta. */
  viewDistance: number;
}

const room = (name: RoomName, x0: number, z0: number, x1: number, z1: number, level?: LevelId): RoomTag => ({ name, rect: [x0, z0, x1, z1], ...(level ? { level } : {}) });

// Maquilishuat en dos plantas (ver scripts/models/split-maquilishuat.py): las alas oeste y este de la
// planta original suben sobre el centro con estos desplazamientos en x.
const W = 6.338; // ala oeste
const E = -7.812; // ala este
const up = (name: RoomName, x0: number, z0: number, x1: number, z1: number, dx: number) => room(name, x0 + dx, z0, x1 + dx, z1, 'alta');

export const SPACES: Record<SpaceId, SpaceDef> = {
  olivo: {
    id: 'olivo',
    url: '/models/apt-open.glb',
    scale: 1,
    origin: [-0.195, -4.215],
    baked: true,
    ceiling: 2.9,
    viewDistance: 15,
    rooms: [
      room('Sala', -3.04, -7.7, 0.65, -3.7),
      room('Cocina y comedor', -3.04, -3.7, 1.23, 1.19),
      room('Habitación', 0.78, -7.7, 4.6, -3.7),
      room('Vestidor', 0.69, -3.52, 3.98, -1.21),
      room('Baño', 2.47, -1.21, 4.6, 1.19),
      room('Lavandería', 1.4, -0.1, 2.47, 1.19),
      room('Patio de servicio', -3.0, -9.96, 1.14, -7.87),
    ],
  },
  ceiba: {
    id: 'ceiba',
    url: '/models/dollhouse-a.glb',
    scale: 1,
    origin: [19.665, -16.86],
    baked: true,
    ceiling: 2.29,
    viewDistance: 17,
    rooms: [
      room('Sala', 14.5, -15.2, 19.3, -11.8),
      room('Comedor', 19.3, -14.6, 22.6, -11.8),
      room('Cocina', 19.27, -16.97, 22.69, -14.63),
      room('Terraza', 22.7, -14.63, 24.8, -11.8),
      room('Lavandería', 22.83, -18.34, 24.93, -15.46),
      room('Baño social', 19.96, -18.34, 22.64, -17.07),
      room('Habitación 3', 14.5, -18.34, 17.7, -15.46),
      room('Pasillo', 18.8, -20.0, 19.9, -17.4),
      room('Habitación 2', 16.2, -21.95, 18.7, -19.12),
      room('Baño', 18.93, -21.95, 20.83, -20.2),
      room('Habitación principal', 20.0, -21.95, 23.66, -19.12),
    ],
  },
  maquilishuat: {
    id: 'maquilishuat',
    url: '/models/maquilishuat-2p.glb',
    scale: 1,
    origin: [5.15, 1.675],
    baked: true,
    ceiling: 2.67,
    viewDistance: 24,
    storeys: {
      floorHeight: 3,
      levels: [
        { id: 'baja', name: 'Planta baja', nodes: ['planta_baja'] },
        { id: 'alta', name: 'Planta alta', nodes: ['alta_oeste', 'alta_este'] },
      ],
    },
    rooms: [
      room('Sala', -1.15, 0.54, 3.2, 4.6, 'baja'),
      room('Comedor', -0.33, -2.85, 3.74, -0.55, 'baja'),
      room('Cocina', 5.1, 0.8, 8.9, 4.6, 'baja'),
      room('Suite de visitas', 9.16, 0.95, 12.15, 4.6, 'baja'),
      room('Servicios', 5.6, -2.85, 10.2, -0.27, 'baja'),
      room('Terraza social', -1.2, 4.75, 3.5, 6.5, 'baja'),
      up('Suite 1', -10.5, 0.27, -6.85, 4.6, W),
      up('Baño suite 1', -10.5, -3.0, -8.7, -0.4, W),
      up('Suite 2', -6.7, 0.54, -3.3, 4.6, W),
      up('Baño suite 2', -4.4, -2.85, -2.6, -0.68, W),
      up('Balcón', -10.5, 4.75, -6.5, 6.5, W),
      up('Family room', 12.4, 1.1, 15.1, 4.3, E),
      up('Suite principal', 16.5, -1.1, 19.9, 4.07, E),
      up('Vestidor y baño principal', 12.3, -3.0, 19.9, -0.3, E),
    ],
  },
};


export const roomSize = (r: RoomTag) => {
  const w = Math.abs(r.rect[2] - r.rect[0]);
  const d = Math.abs(r.rect[3] - r.rect[1]);
  return { w, d, area: w * d, cx: (r.rect[0] + r.rect[2]) / 2, cz: (r.rect[1] + r.rect[3]) / 2 };
};
