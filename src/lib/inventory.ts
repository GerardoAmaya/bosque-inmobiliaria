// Inventario de Residencial Portal: 3 modelos de casa y los lotes donde se construyen.
// Fuente única de verdad para la sala de maquetas, los paneles y el asesor IA.
// Los estados son datos de demostración generados de forma determinista.

export type ModelId = 'olivo' | 'ceiba' | 'maquilishuat';
export type UnitStatus = 'available' | 'reserved' | 'sold';
export type Orientation = 'N' | 'E' | 'S' | 'O';

export interface Unit {
  /** Casa C-01 … C-48 */
  id: string;
  lot: number;
  model: ModelId;
  orientation: Orientation;
  /** m² construidos */
  area: number;
  /** m² de terreno */
  land: number;
  bedrooms: number;
  baths: number;
  parking: number;
  price: number;
  hoaMonthly: number;
  status: UnitStatus;
  feature: string;
}

export const PROJECT = {
  name: 'Bosque Alto',
  location: 'Santa Tecla, La Libertad',
  homes: 48,
  delivery: 'Diciembre 2027',
  currency: 'USD',
} as const;

export const MODELS: Record<ModelId, {
  name: string;
  tagline: string;
  area: number;
  land: number;
  bedrooms: number;
  baths: number;
  parking: number;
  basePrice: number;
  description: string;
}> = {
  olivo: {
    name: 'Olivo',
    tagline: 'Primera casa, cero complicaciones',
    area: 68,
    land: 110,
    bedrooms: 1,
    baths: 1,
    parking: 1,
    basePrice: 98000,
    description: '1 habitación con vestidor, baño completo, sala-comedor de planta abierta, cocina en L, lavandería y patio de servicio.',
  },
  ceiba: {
    name: 'Ceiba',
    tagline: 'Para la familia que crece',
    area: 98,
    land: 160,
    bedrooms: 3,
    baths: 2,
    parking: 2,
    basePrice: 168000,
    description: '3 habitaciones, 2 baños, cocina abierta con isla, sala-comedor, lavandería y terraza con jardín vertical.',
  },
  maquilishuat: {
    name: 'Maquilishuat',
    tagline: 'Espacio para vivir y recibir',
    area: 285,
    land: 420,
    bedrooms: 4,
    baths: 4.5,
    parking: 3,
    basePrice: 595000,
    description: 'Casa de dos plantas. Abajo: sala, comedor para 10, cocina gourmet, servicios y suite de visitas. Arriba: 3 suites, family room, vestidor y balcón.',
  },
};

export const MODEL_ORDER: ModelId[] = ['olivo', 'ceiba', 'maquilishuat'];

const FEATURES: Record<Orientation, { premium: number; feature: string }> = {
  N: { premium: 0, feature: 'Vista al volcán' },
  E: { premium: 0.015, feature: 'Sol de mañana' },
  S: { premium: 0.01, feature: 'Frente a área verde' },
  O: { premium: 0.03, feature: 'Atardeceres y lote esquinero' },
};

/** Pseudoaleatorio determinista (mulberry32) para que el inventario no cambie entre renders. */
function seeded(seed: number) {
  let t = seed + 0x6d2b79f5;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const round = (value: number, step: number) => Math.round(value / step) * step;

/** Reparto de lotes: 20 Olivo, 20 Ceiba y 8 Maquilishuat. */
function modelForLot(lot: number): ModelId {
  if (lot > 40) return 'maquilishuat';
  return lot % 2 === 1 ? 'olivo' : 'ceiba';
}

function buildUnits(): Unit[] {
  const orientations: Orientation[] = ['N', 'E', 'S', 'O'];
  return Array.from({ length: PROJECT.homes }, (_, i) => {
    const lot = i + 1;
    const model = modelForLot(lot);
    const m = MODELS[model];
    const orientation = orientations[(lot * 7) % 4];
    const f = FEATURES[orientation];
    const landBonus = Math.round(seeded(lot * 13) * 3) * 10;
    const r = seeded(lot * 31);
    const status: UnitStatus = r < 0.3 ? 'sold' : r < 0.42 ? 'reserved' : 'available';
    return {
      id: `C-${String(lot).padStart(2, '0')}`,
      lot,
      model,
      orientation,
      area: m.area,
      land: m.land + landBonus,
      bedrooms: m.bedrooms,
      baths: m.baths,
      parking: m.parking,
      price: round(m.basePrice * (1 + f.premium) + landBonus * 420, 500),
      hoaMonthly: round(35 + m.area * 0.35, 5),
      status,
      feature: f.feature,
    };
  });
}

export const UNITS: Unit[] = buildUnits();
export const UNIT_BY_ID = new Map(UNITS.map((u) => [u.id, u]));
export const unitsOfModel = (model: ModelId) => UNITS.filter((u) => u.model === model);

export const STATUS_LABEL: Record<UnitStatus, string> = {
  available: 'Disponible',
  reserved: 'Reservada',
  sold: 'Vendida',
};

export const ORIENTATION_LABEL: Record<Orientation, string> = { N: 'Norte', E: 'Este', S: 'Sur', O: 'Oeste' };

export const formatUSD = (value: number) =>
  new Intl.NumberFormat('es-SV', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(value);

/** Amenidades del residencial (información para el panel y el asesor). */
export interface Amenity {
  id: string;
  name: string;
  description: string;
  hours: string;
}

export const AMENITIES: Amenity[] = [
  { id: 'access', name: 'Acceso controlado 24/7', description: 'Garita con seguridad privada, cámaras y control vehicular.', hours: '24 horas' },
  { id: 'pool', name: 'Piscina y ranchos', description: 'Piscina para adultos y niños, ranchos con asador para reuniones.', hours: '8:00 – 20:00' },
  { id: 'park', name: 'Parque central', description: 'Áreas verdes, juegos infantiles y sendero para caminar.', hours: 'Todo el día' },
  { id: 'clubhouse', name: 'Casa club', description: 'Salón social para eventos y sala de reuniones con wifi.', hours: '7:00 – 22:00' },
  { id: 'gym', name: 'Gimnasio al aire libre', description: 'Estaciones de ejercicio junto al parque.', hours: '5:00 – 21:00' },
];
