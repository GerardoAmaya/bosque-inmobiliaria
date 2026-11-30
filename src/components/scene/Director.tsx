'use client';
// Director de cámara: cada etapa tiene su encuadre y la cámara viaja entre
// ellos con transiciones suaves (camera-controls), nunca con cortes.
import { CameraControls } from '@react-three/drei';
import { useEffect, useRef } from 'react';
import type { ModelId } from '@/lib/inventory';
import { effectiveView, framing, hasStoreys, roomInScene } from '@/lib/levels';
import { type LevelId, SPACES } from '@/lib/spaces';
import { useExperience } from '@/lib/store';
import { fitsToFreeArea, type Insets, viewerLayout } from '@/lib/layout';
import * as THREE from 'three';
import { EXPLODE } from '@/lib/levels';
import { bestPose, type Box, type Pose, type V3 } from './fit';
import { clipAspect } from './clips';
import { sceneRegistry } from './registry';

/** Espacio ya presentado (vive fuera del componente: el director se desmonta al caminar). */
const placed = { key: null as string | null };

// ── Relevo del video de entrada (scripts/render/street.py --anim house) ──────────────────────
// El video termina con la cámara de Blender cenital sobre el centro de la casa, a
// `size * 1.15 + 2` m del piso (size = lado mayor de la caja de la casa; en la de dos plantas, la
// casa armada), con el "arriba" de la imagen hacia el fondo del lote (+Y de Blender). Lente de 26 mm en sensor de 36 mm (ancho), 16:9.
// Teléfonos en vertical: clip vertical 9:16 (--portrait), mismo lente con ajuste horizontal; su
// cámara final queda a mz + max((sx/2)/tan_hv, (sy/2)/tan(½fov v)) · 1.06 sobre el piso, con sx, sy
// las medidas de la caja en x y en y de Blender (z de la maqueta), mz el alto de la caja (lo de
// arriba está más cerca de la cámara) y tan_hv el medio ancho útil en un teléfono ~9:19.5 tras el
// recorte cover (así la casa entra completa también en teléfonos altos).
const CLIP_TAN_HALF_H = 18 / 26;
const PHONE_TAN_HALF_H = (CLIP_TAN_HALF_H * (16 / 9)) / (19.5 / 9);
/** Casas giradas 180° en la calle (su fachada con ventanas mira a la calle). */
const STREET_ROT_180: Partial<Record<ModelId, boolean>> = { ceiba: true };
/** Lado mayor aproximado de la planta (según sus cuartos), por si la maqueta aún no reporta su tamaño. */
const roomsSize = (space: ModelId) => {
  const r = SPACES[space].rooms.map((x) => x.rect);
  const w = Math.max(...r.map((q) => Math.max(q[0], q[2]))) - Math.min(...r.map((q) => Math.min(q[0], q[2])));
  const d = Math.max(...r.map((q) => Math.max(q[1], q[3]))) - Math.min(...r.map((q) => Math.min(q[1], q[3])));
  return Math.max(w, d) + 0.4;
};

/**
 * Vista cenital que reproduce el último cuadro del video sobre esta pantalla: misma altura
 * aparente (corrige la diferencia de lente y el recorte object-fit: cover), el mismo norte y el
 * mismo corrimiento horizontal que usa la portada en móvil (foco 0.72).
 */
function clipEndPose(space: ModelId, fov: number, aspect: number) {
  // Misma caja que Blender: todas las mallas del modelo (centro, lado mayor y piso).
  const b = sceneRegistry.clipBox;
  const size = b ? b.size : roomsSize(space);
  const CLIP_ASPECT = aspect;
  const CLIP_TAN_HALF_V = CLIP_TAN_HALF_H / aspect;
  const blenderH =
    aspect < 1
      ? (b?.top ?? 3) + Math.max((b ? b.w : size) / 2 / PHONE_TAN_HALF_H, (b ? b.d : size) / 2 / CLIP_TAN_HALF_V) * 1.06
      : size * 1.15 + 2;
  const cx = b?.cx ?? 0;
  const cz = b?.cz ?? 0;
  const floorY = b?.floorY ?? 0;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const coverW = Math.max(vw, vh * CLIP_ASPECT);
  const coverH = coverW / CLIP_ASPECT;
  const tanVisible = CLIP_TAN_HALF_V * (vh / coverH);
  // Clip vertical: su campo de visión vertical (~100°) está muy lejos del de la maqueta (40°). Para
  // que coincidan también los muros (no solo el piso) la cámara toma ese mismo campo de visión
  // mientras el video tapa y vuelve a 40° al revelar. Con el horizontal (42.6° vs 40°) basta con
  // corregir la altura.
  const matchFov = aspect < 1 ? (2 * Math.atan(tanVisible) * 180) / Math.PI : null;
  const tanCam = Math.tan((((matchFov ?? fov) / 2) * Math.PI) / 180);
  const h = (blenderH * tanVisible) / tanCam;
  // Pequeño desfase hacia la calle, como en Blender: fija el "arriba" de la imagen.
  // Calle = +Z en la maqueta (o -Z si la casa está girada en la calle).
  const toStreet = STREET_ROT_180[space] ? -1 : 1;
  const tilt = 0.6 * (h / blenderH);
  // (En móvil el video se recentra mientras vuela: su último cuadro queda centrado, sin desfase.)
  return { h, z: tilt * toStreet, focalX: 0, cx, cz, floorY, fov: matchFov };
}

/**
 * Encuadre de la maqueta para la vista de plantas actual: distancia de cámara y centro (las casas
 * de una planta: centradas en el origen, a `viewDistance`).
 */
function frameFor(space: ModelId, stage: string, level: LevelId) {
  const f = framing(space, effectiveView(stage, level), sceneRegistry.levelBoxes);
  // Dos plantas: encuadre de la planta que se mira (la casa armada, solo la baja o el par del plano).
  const base = f ? f.distance : SPACES[space].viewDistance;
  // En pantallas angostas la maqueta necesita más distancia para entrar completa.
  const d = base * (window.innerWidth < 640 ? 1.75 : 1);
  return { d, cx: f?.cx ?? 0, cz: f?.cz ?? 0, y: f?.y ?? 0 };
}

/** Campo de visión de la maqueta (Experience); el relevo del clip vertical lo cambia un momento. */
const BASE_FOV = 40;
const fovOf = () => BASE_FOV;
let fovAnim = 0;
function setFov(c: CameraControls, fov: number) {
  cancelAnimationFrame(fovAnim);
  fovAnim = 0;
  const cam = c.camera as THREE.PerspectiveCamera;
  if (Math.abs(cam.fov - fov) < 0.01) return;
  cam.fov = fov;
  cam.updateProjectionMatrix();
}
/** Vuelve al campo de visión de la maqueta con la misma curva que el movimiento de cámara. */
function easeFov(c: CameraControls, ms: number) {
  cancelAnimationFrame(fovAnim);
  const cam = c.camera as THREE.PerspectiveCamera;
  const from = cam.fov;
  if (Math.abs(from - BASE_FOV) < 0.01) return;
  const t0 = performance.now();
  const step = () => {
    const p = Math.min(1, (performance.now() - t0) / ms);
    const e = 1 - (1 - p) ** 3;
    cam.fov = from + (BASE_FOV - from) * e;
    cam.updateProjectionMatrix();
    fovAnim = p < 1 ? requestAnimationFrame(step) : 0;
  };
  fovAnim = requestAnimationFrame(step);
}

/**
 * Corrimiento lateral de la maqueta (× distancia): el panel ocupa la derecha. En las casas de dos
 * plantas, en escritorio, el navegador de plantas ocupa la izquierda: se centra entre ambos.
 */
const panelShift = (space: ModelId, stage: string) => (hasStoreys(space) && stage === 'space' && window.innerWidth >= 1024 ? 0.1 : 0.22);

// ── Teléfonos y tabletas: encuadre en el hueco libre ───────────────────────────────────────────
// En escritorio se usa el encuadre clásico de arriba. En compact / phone-land (ver lib/layout) la
// maqueta se encuadra centrada y lo más grande posible entre el encabezado, los controles y la
// hoja de la casa (viewInsets), y se elige el giro de la vista que la deja más grande (en vertical,
// la casa queda a lo largo).

/** Caja a encuadrar en la vista actual (planta visible, casa armada o el par del plano). */
function viewBox(space: ModelId, stage: string, level: LevelId): Box {
  const view = effectiveView(stage, level);
  const f = framing(space, view, sceneRegistry.levelBoxes);
  const cb = sceneRegistry.exactBox;
  const st = SPACES[space].storeys;
  const plan = stage === 'plan';
  // Alto: en el plano, hasta las etiquetas (a la altura del cielo); en 3D, lo que se ve.
  const top = plan ? (SPACES[space].ceiling ?? 2.6) : st ? (view === 'baja' ? st.floorHeight : Math.min(cb?.h ?? 6, 6.2)) : Math.min(cb?.h ?? 3, 3.4);
  // En el plano, aire para las cotas generales (a 1 m del dibujo).
  const pad = plan ? 2.1 : 0; // la cota y su etiqueta quedan ~1 m fuera del dibujo
  if (f?.rect) return { min: [f.rect.minX - pad, 0, f.rect.minZ - pad], max: [f.rect.maxX + pad, top, f.rect.maxZ + pad] };
  const cx = cb?.cx ?? 0;
  const cz = cb?.cz ?? 0;
  const w = cb?.w ?? 10;
  const d = cb?.d ?? 10;
  return { min: [cx - w / 2 - pad, 0, cz - d / 2 - pad], max: [cx + w / 2 + pad, top, cz + d / 2 + pad] };
}

const dirAt = (azimuth: number, polar: number): [number, number, number] => [Math.sin(polar) * Math.sin(azimuth), Math.cos(polar), Math.sin(polar) * Math.cos(azimuth)];
/** Vista 3/4 habitual (la de escritorio) y sus giros; la primera es la preferida. */
const ISO_AZ = Math.atan2(0.62, 0.74);
const ISO_POLAR = Math.acos(0.8 / Math.hypot(0.62, 0.8, 0.74));
// (Más cenital entre las alternativas: en vertical la casa a lo largo entra más grande.)
// También vistas casi a lo largo de un eje (±9° y ±20°): en una pantalla angosta la casa entra a lo
// largo y se ve más grande que en diagonal.
const QUARTERS = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
const ISO_AZIMUTHS = [ISO_AZ, ...QUARTERS.slice(1).map((q) => ISO_AZ + q), ...QUARTERS.flatMap((q) => [q + 0.35, q - 0.35, q + 0.15, q - 0.15])];
const ISO_DIRS = ISO_AZIMUTHS.flatMap((a) => [1, 0.8, 0.62].map((k) => dirAt(a, ISO_POLAR * k)));
/** Plano: cenital, al derecho o girado 90° (en vertical, la casa a lo largo). */
const PLAN_DIRS: [number, number, number][] = [
  [0, 1, 0.002],
  [0.002, 1, 0],
];

/**
 * Puntos de la maqueta (muestreados) en reposo: planta baja y planta alta por separado, sin los
 * desplazamientos animados del momento. Se encuadran los puntos reales y no la caja, que en una
 * vista 3/4 sobra mucho (esquinas vacías).
 */
const restCache = new WeakMap<THREE.Object3D, { ground: V3[]; upper: V3[] }>();
function restPoints() {
  const root = sceneRegistry.space;
  if (!root) return null;
  const hit = restCache.get(root);
  if (hit) return hit;
  // Desplazamiento actual de cada nodo de la planta alta respecto de su posición armada.
  const shift = new Map(sceneRegistry.upperNodes.map(({ node, base }) => [node, node.position.clone().sub(base)]));
  const out = { ground: [] as V3[], upper: [] as V3[] };
  const extremes = { ground: [] as V3[], upper: [] as V3[] };
  const v = new THREE.Vector3();
  root.updateWorldMatrix(true, true);
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.visible || !m.geometry?.attributes.position) return;
    let d: THREE.Vector3 | undefined;
    for (let q: THREE.Object3D | null = m; q && q !== root && !d; q = q.parent) d = shift.get(q);
    // Todos los vértices pasan por la cuenta de extremos (lo que sobresale de cada malla) y una
    // muestra de ~300 por malla describe la forma.
    const pos = m.geometry.attributes.position;
    const step = Math.max(1, Math.floor(pos.count / 400));
    const list = d ? out.upper : out.ground;
    const ext: V3[] = [];
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
      const pt: V3 = d ? [v.x - d.x, v.y - d.y, v.z - d.z] : [v.x, v.y, v.z];
      if (i % step === 0) list.push(pt);
      for (let k = 0; k < 3; k++) {
        if (!ext[k * 2] || pt[k] < ext[k * 2][k]) ext[k * 2] = pt;
        if (!ext[k * 2 + 1] || pt[k] > ext[k * 2 + 1][k]) ext[k * 2 + 1] = pt;
      }
    }
    (d ? extremes.upper : extremes.ground).push(...ext.filter(Boolean));
  });
  // Presupuesto: los extremos de cada malla y una muestra de la forma (el encuadre prueba varias
  // vistas y debe ser instantáneo).
  // Presupuesto (el encuadre prueba varias vistas y debe ser instantáneo): un punto por celda de
  // 0.6 m; así se conserva el contorno completo con pocos miles de puntos.
  const grid = (a: V3[]) => {
    const seen = new Map<string, V3>();
    for (const p of a) seen.set(`${Math.round(p[0] / 0.6)},${Math.round(p[1] / 0.6)},${Math.round(p[2] / 0.6)}`, p);
    return [...seen.values()];
  };
  out.ground = grid([...out.ground, ...extremes.ground]);
  out.upper = grid([...out.upper, ...extremes.upper]);
  restCache.set(root, out);
  return out;
}

function viewPoints(stage: string, level: LevelId): V3[] | undefined {
  const rest = restPoints();
  if (!rest) return undefined;
  const view = effectiveView(stage, level);
  if (view === 'baja') return rest.ground;
  if (view === 'both') return [...rest.ground, ...rest.upper.map(([x, y, z]) => [x + EXPLODE.x, y + EXPLODE.y, z] as V3)];
  return [...rest.ground, ...rest.upper];
}

function compactPose(space: ModelId, stage: string, level: LevelId, ins: Insets, fov: number, room?: string | null): Pose {
  if (stage === 'space' && room) {
    const r = SPACES[space].rooms.find((x) => x.name === room);
    if (r) {
      const z = roomInScene(space, r, effectiveView(stage, level));
      const box: Box = { min: [z.x - z.w / 2, z.y, z.z - z.d / 2], max: [z.x + z.w / 2, z.y + 2.4, z.z + z.d / 2] };
      return bestPose(box, [[0.45, 0.95, 0.6]], ins, fov, 0.25);
    }
  }
  const box = viewBox(space, stage, level);
  // En escritorio chico se mantiene la vista de siempre (solo se ajusta distancia y centrado).
  const classic = viewerLayout() === 'desktop';
  return stage === 'plan'
    ? bestPose(box, classic ? PLAN_DIRS.slice(0, 1) : PLAN_DIRS, ins, fov, 0.04)
    : bestPose(box, classic ? ISO_DIRS.slice(0, 1) : ISO_DIRS, ins, fov, 0.05, 0.06, viewPoints(stage, level));
}

function applyPose(c: CameraControls, p: Pose, smooth: boolean) {
  // Si venía del relevo del clip vertical (campo de visión amplio), vuelve a 40° con el movimiento.
  if (Math.abs((c.camera as THREE.PerspectiveCamera).fov - BASE_FOV) > 0.01 && !fovAnim) easeFov(c, 900);
  void c.setFocalOffset(p.focal[0], p.focal[1], 0, smooth);
  void c.setLookAt(p.pos[0], p.pos[1], p.pos[2], p.target[0], p.target[1], p.target[2], smooth);
}

export function Director() {
  const ref = useRef<CameraControls>(null);
  const stage = useExperience((s) => s.stage);
  const space = useExperience((s) => s.space);
  const portalPhase = useExperience((s) => s.portal.phase);
  const cinemaPhase = useExperience((s) => s.cinema.phase);
  const spaceReady = useExperience((s) => s.spaceReady);
  const visit = useExperience((s) => s.visit);
  const focusRoom = useExperience((s) => s.focusRoom);
  const level = useExperience((s) => s.level);
  const viewInsets = useExperience((s) => s.viewInsets);
  const prevPhase = useRef(portalPhase);
  const prevCinema = useRef(cinemaPhase);
  const prevInsets = useRef(viewInsets);

  // Entrada cinematográfica, tapada por el video: la cámara espera cenital sobre la casa, en el
  // encuadre del último cuadro. Se recoloca cuando la maqueta reporta su tamaño real (spaceReady).
  useEffect(() => {
    const c = ref.current;
    if (!c || cinemaPhase !== 'covered' || stage !== 'space' || !space) return;
    const { d } = frameFor(space, stage, 'alta');
    const pose = clipEndPose(space, BASE_FOV, clipAspect(useExperience.getState().cinema.clip));
    setFov(c, pose.fov ?? BASE_FOV);
    placed.key = `${space}-${visit}`;
    c.minDistance = 2;
    c.maxDistance = Math.max(d * 2.4, pose.h * 1.2);
    c.minPolarAngle = 0;
    c.maxPolarAngle = Math.PI * 0.48;
    void c.setFocalOffset(pose.focalX, 0, 0, false);
    void c.setLookAt(pose.cx, pose.floorY + pose.h, pose.cz + pose.z, pose.cx, pose.floorY, pose.cz, false);
  }, [cinemaPhase, stage, space, visit, spaceReady]);


  useEffect(() => {
    const c = ref.current;
    const prev = prevPhase.current;
    prevPhase.current = portalPhase;
    const prevCine = prevCinema.current;
    prevCinema.current = cinemaPhase;
    // El hueco libre cambió (se montó o cambió el panel, giro de pantalla): se reencuadra aunque
    // una transición esté terminando de abrirse.
    const insetsChanged = prevInsets.current !== viewInsets;
    prevInsets.current = viewInsets;
    if (!c) return;
    // Entrada cinematográfica: mientras el video tapa, la cámara la maneja el efecto de arriba.
    // Al revelar baja de la vista cenital a la 3/4 habitual, lenta y sin cortes.
    if (cinemaPhase === 'playing' || cinemaPhase === 'covered') return;
    if (cinemaPhase === 'revealing' && stage === 'space' && space && !focusRoom) {
      if (prevCine !== 'covered') return;
      const { d, cx, cz, y } = frameFor(space, stage, level);
      const wide = window.innerWidth >= 640;
      // (maxDistance se deja como en la vista cenital: acortarlo aquí recortaría el vuelo.)
      // El fundido arranca con la cámara en el cuadro del video y enseguida baja, ágil.
      c.smoothTime = 0.6;
      const ins = fitsToFreeArea() ? useExperience.getState().viewInsets : null;
      const timer = window.setTimeout(() => {
        // (Tras el clip vertical, el campo de visión vuelve a 40° mientras la cámara baja.)
        easeFov(c, 900);
        if (ins) {
          const p = compactPose(space, stage, level, ins, fovOf());
          c.maxDistance = Math.max(c.maxDistance, p.distance * 2.4);
          return applyPose(c, p, true);
        }
        void c.setFocalOffset(wide ? d * panelShift(space, stage) : 0, wide ? 0 : d * 0.2, 0, true);
        void c.setLookAt(cx + d * 0.62, y + d * 0.8, cz + d * 0.74, cx, y + 0.4, cz, true);
      }, 60);
      return () => window.clearTimeout(timer);
    }
    // Terminó de revelarse: se respeta lo que el usuario haya girado.
    if (cinemaPhase === 'idle' && prevCine === 'revealing' && stage === 'space' && !insetsChanged) return;
    // Se reencuadra solo en momentos con sentido: cambio de etapa sin portal, escena recién
    // cubierta (colocación instantánea) o portal abriéndose (entrada animada). Al cerrar el
    // portal o al terminar de abrirse no se toca la cámara: respeta lo que el usuario giró.
    const settled = portalPhase === 'idle' && prev === 'idle';
    const placing = portalPhase === 'covered';
    const revealing = portalPhase === 'opening' && prev === 'covered';
    const refit = insetsChanged && !!viewInsets && portalPhase !== 'closing' && portalPhase !== 'covered';
    if (!settled && !placing && !revealing && !refit) return;
    c.smoothTime = 0.5;
    c.draggingSmoothTime = 0.12;
    let timer = 0;

    if (stage === 'showroom') {
      placed.key = null;
      setFov(c, BASE_FOV);
      c.minDistance = 18;
      c.maxDistance = 110;
      c.minPolarAngle = 0.35;
      c.maxPolarAngle = Math.PI * 0.47;
      // Al volver desde un modelo la cámara aparece de inmediato en su lugar (el portal la tapa).
      const instant = portalPhase === 'covered';
      // En escritorio las maquetas se corren a la derecha para dejar aire al texto.
      const wide = window.innerWidth >= 1024;
      const phone = window.innerWidth < 640;
      const k = phone ? 2.3 : 1;
      void c.setLookAt(4 * k, 20 * k, 52 * k, 2, 1, -6, !instant);
      void c.setFocalOffset(wide ? -9 : 0, wide ? 0 : phone ? 8 : 4, 0, !instant);
      return;
    }
    if (!space) return;
    const { d, cx, cz, y } = frameFor(space, stage, level);
    // Teléfonos y tabletas: encuadre en el hueco libre (si ya se midió).
    const ins = fitsToFreeArea() ? viewInsets : null;
    if (ins && !placing) {
      const p = compactPose(space, stage, level, ins, fovOf(), focusRoom);
      c.minDistance = 2;
      c.maxDistance = Math.max(d * 2.4, p.distance * 2.4);
      c.minPolarAngle = 0;
      c.maxPolarAngle = Math.PI * 0.48;
      if (stage === 'space' && !focusRoom) {
        const key = `${space}-${visit}`;
        if (placed.key !== key) {
          // Recién llegado por el portal: arranca girado y lejos, y entra en espiral.
          placed.key = key;
          void c.setLookAt(p.target[0] - p.distance * 0.95, p.distance * 1.2, p.target[2] - p.distance * 0.7, p.target[0], 0, p.target[2], false);
        }
        c.smoothTime = revealing ? 0.6 : 0.5;
      }
      // Se aplica ya (con un temporizador, un reencuadre posterior podía cancelarlo sin rehacerlo).
      applyPose(c, p, true);
      return;
    }
    // El panel de información ocupa la derecha: la maqueta se corre a la izquierda.
    const wide = window.innerWidth >= 640;
    void c.setFocalOffset(wide ? d * panelShift(space, stage) : 0, wide ? 0 : d * 0.2, 0, portalPhase !== 'covered');
    c.minDistance = 2;
    c.maxDistance = d * 2.4;
    c.minPolarAngle = 0;
    c.maxPolarAngle = Math.PI * 0.48;
    if (stage === 'space' && focusRoom) {
      // Espacio elegido: la cámara vuela a enfocarlo en diagonal desde arriba.
      const room = SPACES[space].rooms.find((r) => r.name === focusRoom);
      if (room) {
        // En casas de dos plantas, el cuarto está donde se ve su planta (al lado o encima).
        const z = roomInScene(space, room, effectiveView(stage, level));
        const dist = (Math.max(z.w, z.d) * 1.25 + 4.5) * (window.innerWidth < 640 ? 1.5 : 1);
        void c.setFocalOffset(wide ? dist * 0.18 : 0, wide ? 0 : dist * 0.18, 0, true);
        void c.setLookAt(z.x + dist * 0.45, z.y + dist * 0.95, z.z + dist * 0.6, z.x, z.y + 0.4, z.z, true);
        return () => window.clearTimeout(timer);
      }
    }
    if (stage === 'space') {
      const key = `${space}-${visit}`;
      if (placed.key !== key) {
        // Recién llegado por el portal: arranca girado y lejos, y entra en espiral.
        placed.key = key;
        void c.setLookAt(cx - d * 1.2, d * 1.5, cz - d * 0.9, cx, 0, cz, false);
      }
      if (!placing) {
        c.smoothTime = revealing ? 0.6 : 0.5;
        timer = window.setTimeout(() => void c.setLookAt(cx + d * 0.62, y + d * 0.8, cz + d * 0.74, cx, y + 0.4, cz, true), 40);
      }
    }
    if (stage === 'plan') {
      // El plano completo (en dos plantas, el par lado a lado) debe caber en el área libre a la
      // izquierda del panel, con aire para las cotas.
      const cam = c.camera as unknown as { fov: number };
      const aspect = window.innerWidth / window.innerHeight;
      const tanV = Math.tan((cam.fov * Math.PI) / 360);
      const f = framing(space, effectiveView(stage, level), sceneRegistry.levelBoxes);
      const usable = window.innerWidth >= 1024 ? 0.64 : 0.94;
      const needW = f?.w ? ((f.w + 5) * 1.06) / (usable * 2 * tanV * aspect) : 0;
      const needD = f?.d ? (f.d * 1.5) / (2 * tanV) : 0;
      const h = Math.max(d * 1.45, needW, needD);
      if (wide) void c.setFocalOffset((0.5 - usable / 2) * 2 * h * tanV * aspect, 0, 0, true);
      c.maxDistance = Math.max(c.maxDistance, h * 1.3);
      void c.setLookAt(cx, h, cz + 0.001, cx, 0, cz, true);
    }
    return () => window.clearTimeout(timer);
  }, [stage, space, portalPhase, cinemaPhase, visit, focusRoom, level, viewInsets]);


  useEffect(() => {
    // Solo en desarrollo: permite que los scripts de QA muevan la cámara.
    if (process.env.NODE_ENV !== 'production') {
      (window as unknown as { __controls: unknown }).__controls = ref.current;
      (window as unknown as { __scene: unknown }).__scene = sceneRegistry;
    }
  });

  return <CameraControls ref={ref} makeDefault />;
}
