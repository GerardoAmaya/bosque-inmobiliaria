// Encuadre en el hueco libre (teléfonos y tabletas): dada una caja, una dirección de vista y el
// hueco que dejan los controles en pantalla, calcula la distancia mínima a la que la caja entra
// completa y el desplazamiento focal que la centra en ese hueco.
import type { Insets } from '@/lib/layout';

export type V3 = [number, number, number];
export interface Box {
  min: V3;
  max: V3;
}
export interface Pose {
  /** Posición de la cámara y punto mirado (sin desplazamiento focal). */
  pos: V3;
  target: V3;
  /** Desplazamiento focal de camera-controls (x: cámara a la derecha; y: imagen hacia arriba), en metros. */
  focal: [number, number];
  distance: number;
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/**
 * `dir`: desde el punto mirado hacia la cámara (no hace falta normalizar). `margin`: fracción del
 * hueco que se deja de aire. `fov`: vertical, en grados.
 */
export function fitPose(box: Box, dir: V3, ins: Insets, fov: number, margin = 0.08, points?: V3[]): Pose {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const tanV = Math.tan((fov * Math.PI) / 360);
  const tanH = tanV * (vw / vh);
  // Hueco libre en coordenadas normalizadas (-1…1, y hacia arriba).
  const fx0 = (ins.l / vw) * 2 - 1;
  const fx1 = 1 - (ins.r / vw) * 2;
  const fy0 = (ins.b / vh) * 2 - 1;
  const fy1 = 1 - (ins.t / vh) * 2;
  const freeW = Math.max(0.2, fx1 - fx0) * (1 - margin);
  const freeH = Math.max(0.2, fy1 - fy0) * (1 - margin);

  const target: V3 = [(box.min[0] + box.max[0]) / 2, (box.min[1] + box.max[1]) / 2, (box.min[2] + box.max[2]) / 2];
  const back = norm(dir);
  const fwd: V3 = [-back[0], -back[1], -back[2]];
  const right = norm(cross(fwd, [0, 1, 0]));
  const up = cross(right, fwd);
  // Puntos a encuadrar: los de la maqueta (si se dan) o las 8 esquinas de la caja.
  const src: V3[] = points?.length ? points : Array.from({ length: 8 }, (_, i) => [i & 1 ? box.max[0] : box.min[0], i & 2 ? box.max[1] : box.min[1], i & 4 ? box.max[2] : box.min[2]] as V3);
  const corners: V3[] = src.map((p) => {
    const rel = sub(p, target);
    return [dot(rel, right), dot(rel, up), dot(rel, fwd)];
  });
  // Proyección exacta con la cámara a distancia D y corrida (cx, cy) en su plano (así lo hace el
  // desplazamiento focal de camera-controls: traslada la cámara, con paralaje).
  const extents = (D: number, cx: number, cy: number) => {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [x, y, z] of corners) {
      const depth = Math.max(0.1, D + z);
      const nx = (x - cx) / (depth * tanH);
      const ny = (y - cy) / (depth * tanV);
      x0 = Math.min(x0, nx); x1 = Math.max(x1, nx); y0 = Math.min(y0, ny); y1 = Math.max(y1, ny);
    }
    return { x0, x1, y0, y1 };
  };
  // Para una distancia: corrimiento que centra la maqueta en el hueco (unas pocas iteraciones).
  const solve = (D: number) => {
    let cx = 0;
    let cy = 0;
    let e = extents(D, cx, cy);
    for (let k = 0; k < 4; k++) {
      cx -= ((fx0 + fx1) / 2 - (e.x0 + e.x1) / 2) * D * tanH;
      cy -= ((fy0 + fy1) / 2 - (e.y0 + e.y1) / 2) * D * tanV;
      e = extents(D, cx, cy);
    }
    return { cx, cy, e };
  };
  const fits = (D: number) => {
    const { e } = solve(D);
    return e.x1 - e.x0 <= freeW && e.y1 - e.y0 <= freeH && e.x0 >= fx0 - 0.002 && e.x1 <= fx1 + 0.002 && e.y0 >= fy0 - 0.002 && e.y1 <= fy1 + 0.002;
  };
  let lo = 0.5;
  let hi = 600;
  for (let i = 0; i < 26; i++) {
    const mid = (lo + hi) / 2;
    if (fits(mid)) hi = mid;
    else lo = mid;
  }
  const D = hi;
  const { cx, cy } = solve(D);
  return {
    pos: [target[0] + back[0] * D, target[1] + back[1] * D, target[2] + back[2] * D],
    target,
    // camera-controls: x corre la cámara a la derecha; y va invertido (positivo baja la cámara).
    focal: [cx, -cy],
    distance: D,
  };
}

/**
 * Mejor vista entre varias direcciones (la que deja la maqueta más grande). La primera es la
 * preferida: solo se cambia si otra gana por más de `bias` (así la vista no cambia por poco).
 */
export function bestPose(box: Box, dirs: V3[], ins: Insets, fov: number, margin?: number, bias = 0.1, points?: V3[]): Pose {
  let best = fitPose(box, dirs[0], ins, fov, margin, points);
  const ref = best.distance;
  for (const d of dirs.slice(1)) {
    const p = fitPose(box, d, ins, fov, margin, points);
    if (p.distance < Math.min(best.distance, ref * (1 - bias))) best = p;
  }
  return best;
}
