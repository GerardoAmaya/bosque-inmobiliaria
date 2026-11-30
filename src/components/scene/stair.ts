// Escalera recta procedimental de las casas de dos plantas (la misma se construye en Blender para
// el render de la calle). Coordenadas del modelo (glTF, metros).
import * as THREE from 'three';
import type { SpaceId } from '@/lib/spaces';

interface StairDef {
  /** x donde arranca (piso, y = 0) y x donde llega arriba (y = rise). */
  x0: number;
  x1: number;
  /** Ancho: de z0 a z1. */
  z0: number;
  z1: number;
  rise: number;
  steps: number;
  /** Largo del descanso (losa) en la llegada. */
  landing: number;
  /** Nodo de la planta a la que pertenece. */
  node: string;
}

/** Maquilishuat: en un volumen de vidrio por fuera del muro trasero, sube hacia -x. */
export const STAIRS: Partial<Record<SpaceId, StairDef>> = {
  maquilishuat: { x0: 8.84, x1: 4.44, z0: -4.45, z1: -3.3, rise: 3, steps: 18, landing: 1.0, node: 'planta_baja' },
};

export function buildStair(s: StairDef) {
  const g = new THREE.Group();
  g.name = 'escalera';
  const dir = Math.sign(s.x1 - s.x0); // hacia dónde sube
  const width = Math.abs(s.z1 - s.z0);
  const zc = (s.z0 + s.z1) / 2;
  const h = s.rise / s.steps;
  // Los últimos pasos llegan al descanso: steps-1 huellas + el descanso (paso final).
  const treads = s.steps - 1;
  const run = (Math.abs(s.x1 - s.x0) - s.landing) / treads;
  const wood = new THREE.MeshStandardMaterial({ name: 'escalera-huella', color: '#d9c3a0', roughness: 0.62, metalness: 0 });
  const slab = new THREE.MeshStandardMaterial({ name: 'escalera-losa', color: '#d4cfc6', roughness: 0.85, metalness: 0 });
  const glass = new THREE.MeshStandardMaterial({
    name: 'escalera-glass',
    color: '#a9c3cf',
    roughness: 0.04,
    metalness: 0.2,
    transparent: true,
    opacity: 0.25,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const T = 0.06; // espesor de huella
  for (let i = 0; i < treads; i++) {
    const top = (i + 1) * h;
    const xa = s.x0 + dir * i * run;
    const m = new THREE.Mesh(new THREE.BoxGeometry(run + 0.02, T, width - 0.04), wood);
    m.position.set(xa + (dir * run) / 2, top - T / 2, zc);
    g.add(m);
  }
  // Descanso: losa a la altura de llegada.
  const xl = s.x1 - (dir * s.landing) / 2;
  const land = new THREE.Mesh(new THREE.BoxGeometry(s.landing, 0.2, width), slab);
  land.position.set(xl, s.rise - 0.1, zc);
  g.add(land);
  // Zanca: losa inclinada bajo las huellas.
  const xs = s.x0 + dir * treads * run; // fin de la última huella
  const ys = treads * h;
  const len = Math.hypot(xs - s.x0, ys);
  const zanca = new THREE.Mesh(new THREE.BoxGeometry(len, 0.14, width - 0.1), slab);
  zanca.position.set((s.x0 + xs) / 2, ys / 2 - 0.12, zc);
  zanca.rotation.z = Math.atan2(ys, xs - s.x0);
  g.add(zanca);
  // Baranda de vidrio delgada por el lado exterior, siguiendo la pendiente y el descanso.
  const hb = 0.95;
  const shape = new THREE.Shape();
  shape.moveTo(s.x0, 0.08);
  shape.lineTo(xs, ys + 0.08);
  shape.lineTo(s.x1, s.rise + 0.02);
  shape.lineTo(s.x1, s.rise + hb);
  shape.lineTo(xs, ys + hb);
  shape.lineTo(s.x0, hb);
  shape.closePath();
  const rail = new THREE.Mesh(new THREE.ShapeGeometry(shape), glass);
  rail.position.z = s.z0 + 0.04 * Math.sign(s.z1 - s.z0);
  g.add(rail);
  // Pasamanos (canto superior), para que la baranda se lea.
  const cap = (a: THREE.Vector3, b: THREE.Vector3) => {
    const l = a.distanceTo(b);
    const m = new THREE.Mesh(new THREE.BoxGeometry(l, 0.03, 0.03), slab);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.rotation.z = Math.atan2(b.y - a.y, b.x - a.x);
    return m;
  };
  const zr = rail.position.z;
  g.add(cap(new THREE.Vector3(s.x0, hb, zr), new THREE.Vector3(xs, ys + hb, zr)));
  g.add(cap(new THREE.Vector3(xs, ys + hb, zr), new THREE.Vector3(s.x1, s.rise + hb, zr)));
  return g;
}
