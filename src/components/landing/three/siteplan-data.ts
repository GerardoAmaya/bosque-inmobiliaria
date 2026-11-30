// Trazado del conjunto en metros de escena (1 u ≈ 40 px del plano original de 1000 × 620):
// fila norte (lotes 1–14), manzana central espalda con espalda (15–40) y lotes grandes al sur
// (41–48). La calle rodea la manzana central y el parque queda al este, con piscina y casa club.
import { type ModelId, type Unit, UNITS } from '@/lib/inventory';

const S = 1 / 40;
const X = (px: number) => (px - 500) * S;
const Z = (py: number) => (py - 310) * S;

export interface LotGeo {
  unit: Unit;
  /** Centro de la parcela. */
  x: number;
  z: number;
  w: number;
  d: number;
  /** Casa: centro y tamaño en planta (con retiro hacia la calle). */
  hx: number;
  hz: number;
  hw: number;
  hd: number;
  /** 0..1 desde el acceso (oeste) hacia el fondo: orden de aparición. */
  order: number;
}

function rect(px: number, py: number, pw: number, ph: number) {
  return { x: X(px + pw / 2), z: Z(py + ph / 2), w: pw * S, d: ph * S };
}

/** Lado de la calle de cada fila: la casa se corre hacia él (retiro de jardín al fondo). */
const roadSide = (lot: number) => (lot <= 14 ? 1 : lot <= 27 ? -1 : lot <= 40 ? 1 : -1);

export const LOTS: LotGeo[] = UNITS.map((unit) => {
  const n = unit.lot;
  const r =
    n <= 14
      ? rect(80 + (n - 1) * 60, 30, 60, 92)
      : n <= 27
        ? rect(80 + (n - 15) * (580 / 13), 168, 580 / 13, 120)
        : n <= 40
          ? rect(80 + (n - 28) * (580 / 13), 300, 580 / 13, 120)
          : rect(80 + (n - 41) * 105, 468, 105, 124);
  const big = n > 40;
  const hw = r.w * (big ? 0.66 : 0.68);
  const hd = r.d * (big ? 0.5 : 0.5);
  const side = roadSide(n);
  return {
    unit,
    ...r,
    hx: r.x,
    hz: r.z + side * (r.d / 2 - hd / 2 - r.d * 0.1),
    hw,
    hd,
    order: (r.x + 11) / 22,
  };
});

/** Alto de la casa por modelo (m de escena). El Maquilishuat suma una planta alta. */
export const HEIGHT: Record<ModelId, number> = { olivo: 0.5, ceiba: 0.62, maquilishuat: 0.6 };
export const UPPER = 0.5;

export const ROAD = {
  outer: { x0: X(46), x1: X(954), z0: Z(128), z1: Z(452), r: 1.0 },
  inner: { x0: X(76), x1: X(924), z0: Z(160), z1: Z(424), r: 0.5 },
  gate: { x0: X(-40), x1: X(52), z0: Z(276), z1: Z(312) },
};

export const PARK = { x0: X(680), x1: X(918), z0: Z(168), z1: Z(420) };
export const POOL = { x: X(760), z: Z(250), r: 0.85 };
export const CLUB = { x: X(860), z: Z(357), w: 76 * S, d: 70 * S, h: 0.5 };
export const GYM = { x: X(726), z: Z(372) };
export const GATE = { x: X(22), z: Z(294) };

/** Puntos de las amenidades (para las etiquetas del DOM). */
export const AMENITY_POINTS: { id: string; x: number; y: number; z: number }[] = [
  { id: 'pool', x: POOL.x, y: 0.15, z: POOL.z },
  { id: 'clubhouse', x: CLUB.x, y: CLUB.h + 0.1, z: CLUB.z },
  { id: 'park', x: X(892), y: 0.5, z: Z(196) },
  { id: 'gym', x: GYM.x, y: 0.2, z: GYM.z },
  { id: 'access', x: GATE.x, y: 0.5, z: GATE.z },
];

/** Pseudoaleatorio determinista. */
export function rng(seed: number) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), t | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Tree {
  x: number;
  z: number;
  s: number;
  pink: boolean;
  tone: number;
}

/** Árboles: el bosque que rodea el conjunto, el parque y una hilera en la calle sur. */
export const TREES: Tree[] = (() => {
  const r = rng(7);
  const out: Tree[] = [];
  const add = (x: number, z: number, s: number) => out.push({ x, z, s, pink: r() < 0.12, tone: r() });
  // Parque (evita piscina y casa club).
  for (let i = 0; i < 26; i++) {
    const x = PARK.x0 + 0.3 + r() * (PARK.x1 - PARK.x0 - 0.6);
    const z = PARK.z0 + 0.3 + r() * (PARK.z1 - PARK.z0 - 0.6);
    if (Math.hypot(x - POOL.x, z - POOL.z) < POOL.r + 0.55) continue;
    if (Math.abs(x - CLUB.x) < CLUB.w / 2 + 0.35 && Math.abs(z - CLUB.z) < CLUB.d / 2 + 0.35) continue;
    if (Math.hypot(x - GYM.x, z - GYM.z) < 0.5) continue;
    add(x, z, 0.32 + r() * 0.22);
  }
  // Bosque perimetral: anillo irregular alrededor del conjunto.
  for (let i = 0; i < 150; i++) {
    const a = r() * Math.PI * 2;
    const rx = 13.4 + r() * 3.2;
    const rz = 9.6 + r() * 2.8;
    const x = Math.cos(a) * rx;
    const z = Math.sin(a) * rz;
    if (Math.abs(z - GATE.z) < 0.9 && x < -10) continue; // el acceso queda libre
    add(x, z, 0.38 + r() * 0.34);
  }
  return out;
})();
