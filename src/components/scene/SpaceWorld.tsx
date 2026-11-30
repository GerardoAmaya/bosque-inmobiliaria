'use client';
import { ContactShadows, Html, Line, useGLTF } from '@react-three/drei';
import { type ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { effectiveView, EXPLODE, EXPLODE_SECONDS, type FloorView, levelVisible, PEEL_RISE, PEEL_SECONDS, type Rect2 } from '@/lib/levels';
import { type LevelId, roomSize, SPACES, type SpaceDef, type SpaceId } from '@/lib/spaces';
import { useI18n } from '@/i18n/client';
import { roomLabel } from '@/i18n/dictionaries';
import { useExperience } from '@/lib/store';
import { buildBvh, findCeilings, prepareMaterials, robustBox } from './model-utils';
import { sceneRegistry } from './registry';
import { buildStair, STAIRS } from './stair';

/**
 * Caja de Blender (world_bbox del glb crudo: esquinas de la caja local de cada malla) donde no
 * coincide con la exacta de la maqueta, en coordenadas del modelo (x y z de glTF, metros).
 * Olivo: sus mallas giradas la inflan; medida contra el último cuadro de sus videos (horizontal
 * y vertical) con el método de superposición: centro (-0.25, -4.22), 9.6 × 12.8 m.
 */
const CLIP_BOX: Partial<Record<SpaceId, { x: [number, number]; z: [number, number] }>> = {
  olivo: { x: [-5.05, 4.55], z: [-10.62, 2.18] },
};

/** Material de la planta alta que se desvanece al "pelarla" (con sus valores originales). */
interface Fade {
  mat: THREE.Material;
  opacity: number;
  transparent: boolean;
  depthWrite: boolean;
}

/** Pieza de una casa de dos plantas (nodos raíz del glb) y cómo se mueve la planta alta. */
interface Piece {
  level: LevelId;
  nodes: THREE.Object3D[];
  /** Posición armada de cada nodo y sus desplazamientos (en el espacio del padre). */
  base: THREE.Vector3[];
  /** Plano 2D: al lado de la planta baja, sobre el piso. */
  offset: THREE.Vector3[];
  /** 3D "Planta baja": sube mientras se desvanece. */
  rise: THREE.Vector3[];
  meshes: THREE.Mesh[];
  fades: Fade[];
}

export interface SpaceFrame {
  def: SpaceDef;
  /** Desplazamiento nativo → escena (se resta a las coordenadas de los cuartos). */
  origin: [number, number];
  size: THREE.Vector3;
}

/**
 * Carga y normaliza un modelo. `lit`: materiales que reciben luz y sombras (para verlo por fuera,
 * en la calle); por defecto se usa la luz horneada (vista de maqueta).
 */
export function useSpace(id: SpaceId, opts: { lit?: boolean } = {}) {
  const def = SPACES[id];
  const { scene } = useGLTF(def.url);
  const lit = !!opts.lit;
  return useMemo(() => prepare(scene, id, lit), [scene, id, lit]);
}

type Prepared = ReturnType<typeof build>;
/**
 * La preparación (medir el modelo vértice a vértice, materiales, BVH para la cinta métrica) es
 * costosa: se hace una sola vez por modelo y se guarda. SpaceWarmup la adelanta antes del click,
 * para que entrar a la casa no congele el video de la transición.
 */
const prepared = new WeakMap<THREE.Object3D, Map<string, Prepared>>();
function prepare(scene: THREE.Object3D, id: SpaceId, lit: boolean): Prepared {
  let byKey = prepared.get(scene);
  if (!byKey) prepared.set(scene, (byKey = new Map()));
  const key = `${id}:${lit}`;
  let hit = byKey.get(key);
  if (!hit) byKey.set(key, (hit = build(scene, id, lit)));
  return hit;
}

function build(scene: THREE.Object3D, id: SpaceId, lit: boolean) {
  const def = SPACES[id];
  {
    const root = scene.clone(true);
    root.scale.setScalar(def.scale);
    root.updateMatrixWorld(true);
    // Dos plantas: cada planta es un grupo de nodos raíz; los techos se buscan por pieza (con la
    // caja de toda la casa, el cielo de la planta baja no quedaría "en lo alto").
    const pieceNodes = (def.storeys?.levels ?? []).map((l) => ({
      level: l.id,
      nodes: l.nodes.map((n) => root.getObjectByName(n)).filter((n): n is THREE.Object3D => !!n),
    }));
    const pieceCeilings = pieceNodes.flatMap((p) => p.nodes.flatMap((n) => findCeilings(n, new THREE.Box3().setFromObject(n))));
    // Caja de cada planta antes de agregar la escalera (sus muchas piezas sesgarían robustBox).
    const pieceBoxes = pieceNodes.map((p) => p.nodes.reduce((b, n) => b.union(robustBox(n)), new THREE.Box3()));
    // Caja completa de la casa en planta (todas las mallas, vértice a vértice, sin la escalera que
    // se agrega abajo): la misma que mide Blender (world_bbox) para el último cuadro del video.
    // El piso es el de las losas grandes (algunos glb traen piezas sueltas bajo el piso).
    root.updateMatrixWorld(true);
    const fullBox = new THREE.Box3().setFromObject(root, true);
    const footprint = (fullBox.max.x - fullBox.min.x) * (fullBox.max.z - fullBox.min.z);
    let floorY = Infinity;
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const b = new THREE.Box3().setFromObject(m, true);
      if ((b.max.x - b.min.x) * (b.max.z - b.min.z) > footprint * 0.1) floorY = Math.min(floorY, b.min.y);
    });
    if (!Number.isFinite(floorY)) floorY = fullBox.min.y;
    const stair = STAIRS[id];
    const stairParent = stair && root.getObjectByName(stair.node);
    if (stair && stairParent) {
      // Se arma en coordenadas del modelo y se cuelga de su planta conservando la posición.
      const g = buildStair(stair);
      g.scale.setScalar(def.scale);
      root.add(g);
      root.updateMatrixWorld(true);
      stairParent.attach(g);
    }
    prepareMaterials(root, def.baked && !lit);
    if (lit) {
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) {
          m.castShadow = true;
          m.receiveShadow = true;
        }
      });
    }
    root.updateMatrixWorld(true);
    const box = robustBox(root);
    const center = box.getCenter(new THREE.Vector3());
    const origin: [number, number] = def.origin ?? [center.x, center.z];
    // El piso del modelo queda en y = 0 y su centro en el origen de la escena.
    root.position.set(-origin[0], -floorY, -origin[1]);
    root.updateMatrixWorld(true);
    const ceilings = pieceNodes.length ? pieceCeilings : findCeilings(root, new THREE.Box3().setFromObject(root));
    buildBvh(root);
    const size = box.getSize(new THREE.Vector3());
    // Cajas en planta de cada planta (posición armada) y desplazamiento de separación por nodo.
    const levelBoxes: Partial<Record<LevelId, Rect2>> = {};
    const pieces: Piece[] = pieceNodes.map((p, i) => {
      const b = pieceBoxes[i].clone().translate(root.position);
      if (!b.isEmpty()) levelBoxes[p.level] = { minX: b.min.x, maxX: b.max.x, minZ: b.min.z, maxZ: b.max.z };
      const upper = p.level === 'alta';
      const dir = upper ? new THREE.Vector3(EXPLODE.x, EXPLODE.y, 0).multiplyScalar(def.scale) : new THREE.Vector3();
      const up = upper ? new THREE.Vector3(0, PEEL_RISE * def.scale, 0) : new THREE.Vector3();
      const local = (n: THREE.Object3D, v: THREE.Vector3) => v.clone().applyMatrix3(new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().copy(n.parent!.matrixWorld).invert()));
      // La planta alta tiene materiales propios para poder desvanecerla sin tocar la baja.
      const meshes: THREE.Mesh[] = [];
      const fades: Fade[] = [];
      if (upper) {
        const clones = new Map<THREE.Material, THREE.Material>();
        const own = (m: THREE.Material) => {
          let c = clones.get(m);
          if (!c) {
            c = m.clone();
            clones.set(m, c);
            fades.push({ mat: c, opacity: c.opacity, transparent: c.transparent, depthWrite: c.depthWrite });
          }
          return c;
        };
        p.nodes.forEach((n) =>
          n.traverse((o) => {
            const m = o as THREE.Mesh;
            if (!m.isMesh) return;
            meshes.push(m);
            m.material = Array.isArray(m.material) ? m.material.map(own) : own(m.material);
          }),
        );
      }
      return {
        level: p.level,
        nodes: p.nodes,
        base: p.nodes.map((n) => n.position.clone()),
        offset: p.nodes.map((n) => local(n, dir)),
        rise: p.nodes.map((n) => local(n, up)),
        meshes,
        fades,
      };
    });
    // Caja exacta (escena): plano 2D y encuadre en teléfonos.
    const full = fullBox.clone().translate(root.position);
    const exactBox = { cx: (full.min.x + full.max.x) / 2, cz: (full.min.z + full.max.z) / 2, w: full.max.x - full.min.x, d: full.max.z - full.min.z, h: full.max.y - full.min.y };
    // Encuadre del último cuadro del video: la caja con que Blender centra y sube la cámara (en
    // planta: centro y medidas; en alto, lo alto de los muros sobre el piso). Es la exacta, salvo
    // donde la de Blender difiere (CLIP_BOX, medida contra el video).
    const ov = CLIP_BOX[id];
    const bx = ov ? { x0: ov.x[0] - origin[0], x1: ov.x[1] - origin[0], z0: ov.z[0] - origin[1], z1: ov.z[1] - origin[1] } : { x0: full.min.x, x1: full.max.x, z0: full.min.z, z1: full.max.z };
    const clipBox = {
      cx: (bx.x0 + bx.x1) / 2,
      cz: (bx.z0 + bx.z1) / 2,
      size: Math.max(bx.x1 - bx.x0, bx.z1 - bx.z0),
      w: bx.x1 - bx.x0,
      d: bx.z1 - bx.z0,
      h: full.max.y - full.min.y,
      // En altura no hay giros que inflen la caja: lo alto de los muros y el piso, exactos.
      top: full.max.y,
      floorY: 0,
    };
    return { root, frame: { def, origin, size } as SpaceFrame, ceilings, pieces, levelBoxes: pieces.length ? levelBoxes : null, clipBox, exactBox };
  }
}

/** Shaders ya compilados por modelo (compileAsync no bloquea el hilo principal). */
const compiled = new WeakSet<THREE.Object3D>();

/**
 * Prepara una maqueta sin mostrarla: la mide, arma su BVH y compila sus shaders en segundo plano.
 * Se monta en la landing para el modelo bajo el cursor y, en un momento libre, para los demás.
 */
export function SpaceWarmup({ id, onReady }: { id: SpaceId; onReady?: (id: SpaceId) => void }) {
  const { root } = useSpace(id);
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    if (compiled.has(root)) {
      onReady?.(id);
      return;
    }
    compiled.add(root);
    // Las texturas suben a la GPU y los shaders se compilan sin esperar al primer cuadro visible.
    performance.mark(`bosque:warm-start:${id}`);
    // Texturas a la GPU ahora (compileAsync solo compila shaders; la subida ocurría al mostrarse).
    const seen = new Set<THREE.Texture>();
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
        for (const v of Object.values(mat)) {
          if (v instanceof THREE.Texture && !seen.has(v)) {
            seen.add(v);
            gl.initTexture(v);
          }
        }
      }
    });
    // Con la escena real (luces y entorno): así los shaders son los mismos que usará al mostrarse.
    gl.compileAsync(root, camera, scene)
      .then(() => performance.mark(`bosque:warm-done:${id}`))
      .catch(() => compiled.delete(root))
      .finally(() => onReady?.(id));
  }, [root, gl, camera, scene, id, onReady]);
  return null;
}

/** Color de acento de la marca (token --accent de globals.css) para cotas, resaltes y la cinta. */
const accent = () => {
  if (typeof document === 'undefined') return '#d4865a';
  return getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#d4865a';
};

const easeInOut = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);

/** Valor animado de 0 a 1 con curva suave: si el destino cambia a mitad, parte desde donde va. */
class Tween {
  v: number;
  private from: number;
  private to: number;
  private t0 = -1;
  moving = false;
  constructor(
    v: number,
    private seconds: number,
  ) {
    this.v = this.from = this.to = v;
  }
  step(target: number, now: number) {
    if (target !== this.to) {
      this.from = this.v;
      this.to = target;
      this.t0 = now;
    }
    const p = this.t0 < 0 ? 1 : Math.min(1, (now - this.t0) / this.seconds);
    this.v = this.from + (this.to - this.from) * easeInOut(p);
    this.moving = p < 1;
    return this.v;
  }
}

export function SpaceWorld({ id }: { id: SpaceId }) {
  const { root, frame, ceilings, pieces, levelBoxes, clipBox, exactBox } = useSpace(id);
  const stage = useExperience((s) => s.stage);
  const view = effectiveView(stage, useExperience((s) => s.level));
  const twoStorey = pieces.length > 0;

  // Dos plantas, dos movimientos de la planta alta (con la misma curva suave, 1.2 s):
  //   peel    3D "Planta baja": sube y se desvanece (0 = en su lugar, 1 = arriba e invisible)
  //   explode plano 2D: baja al piso y se pone al lado de la planta baja
  // Al entrar ya está en su lugar (la casa armada, como termina el video de entrada).
  const peelTarget = view === 'baja' ? 1 : 0;
  const explodeTarget = view === 'both' ? 1 : 0;
  const anim = useRef({ peel: new Tween(peelTarget, PEEL_SECONDS), explode: new Tween(explodeTarget, EXPLODE_SECONDS), applied: false });
  useFrame(({ clock }) => {
    if (!twoStorey) return;
    const a = anim.current;
    const now = clock.elapsedTime;
    const p = a.peel.step(peelTarget, now);
    const k = a.explode.step(explodeTarget, now);
    if (a.applied && !a.peel.moving && !a.explode.moving && p === sceneRegistry.peel && k === sceneRegistry.explode) return;
    a.applied = true;
    sceneRegistry.peel = p;
    sceneRegistry.explode = k;
    for (const piece of pieces) {
      piece.nodes.forEach((n, i) => n.position.copy(piece.base[i]).addScaledVector(piece.offset[i], k).addScaledVector(piece.rise[i], p));
      if (!piece.fades.length) continue;
      const alpha = 1 - p;
      const hidden = alpha <= 0.002;
      piece.nodes.forEach((n) => (n.visible = !hidden));
      // Oculta, tampoco recibe clicks (la cinta métrica mide la planta baja de abajo).
      piece.meshes.forEach((m) => m.layers.set(hidden ? 31 : 0));
      for (const f of piece.fades) {
        const fading = alpha < 1;
        const transparent = fading || f.transparent;
        if (f.mat.transparent !== transparent) {
          f.mat.transparent = transparent;
          f.mat.needsUpdate = true;
        }
        f.mat.opacity = f.opacity * alpha;
        f.mat.depthWrite = fading ? false : f.depthWrite;
      }
    }
  });
  const setSpaceReady = useExperience((s) => s.setSpaceReady);
  const invalidate = useThree((s) => s.invalidate);

  useEffect(() => {
    sceneRegistry.space = root;
    sceneRegistry.ceilings = ceilings;
    sceneRegistry.size = frame.size;
    sceneRegistry.levelBoxes = levelBoxes;
    sceneRegistry.clipBox = clipBox;
    sceneRegistry.exactBox = exactBox;
    sceneRegistry.upperNodes = pieces.filter((p) => p.level === 'alta').flatMap((p) => p.nodes.map((node, i) => ({ node, base: p.base[i] })));
    // Un frame después de montar, el modelo ya se ve: el portal puede abrirse.
    const t = window.setTimeout(() => setSpaceReady(true), 120);
    return () => {
      window.clearTimeout(t);
      if (sceneRegistry.space === root) {
        sceneRegistry.space = null;
        sceneRegistry.size = null;
        sceneRegistry.levelBoxes = null;
        sceneRegistry.clipBox = null;
        sceneRegistry.exactBox = null;
        sceneRegistry.upperNodes = [];
      }
    };
  }, [root, ceilings, frame, levelBoxes, clipBox, exactBox, pieces, setSpaceReady]);

  // Maqueta sin techo: se ve desde arriba.
  useEffect(() => {
    ceilings.forEach((m) => (m.visible = false));
    invalidate();
  }, [ceilings, invalidate]);

  // Cinta métrica: los clicks caen sobre la geometría real (piso, muros, muebles).
  const measuring = useExperience((s) => s.measuring);
  const measureSession = useExperience((s) => s.measureSession);
  const measureOn = measuring && (stage === 'space' || stage === 'plan');
  // Los puntos pertenecen a una sesión: al reactivar la cinta se descartan los anteriores.
  const [measure, setMeasure] = useState<{ session: number; points: THREE.Vector3[]; hover: THREE.Vector3 | null }>({ session: 0, points: [], hover: null });
  const current = measure.session === measureSession ? measure : { session: measureSession, points: [], hover: null };
  const onMeasureMove = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    setMeasure({ ...current, hover: e.point.clone() });
  };
  const onMeasureClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > 4) return; // fue un arrastre de cámara
    const p = e.point.clone();
    setMeasure({ ...current, points: current.points.length >= 2 ? [p] : [...current.points, p] });
  };

  return (
    <group>
      <group onPointerMove={measureOn ? onMeasureMove : undefined} onClick={measureOn ? onMeasureClick : undefined}>
        <primitive object={root} />
      </group>
      <StudioFloor size={Math.max(frame.size.x, frame.size.z)} relayout={view === 'both'} />
      {!frame.def.baked && (
        // Los modelos sin luz horneada necesitan relleno propio para leerse bien a cualquier hora.
        <>
          <hemisphereLight args={['#fff6ea', '#5b5348', 1.4]} />
          <pointLight position={[0, frame.size.y * 0.9 + 1.5, 0]} intensity={30} distance={40} decay={1.6} color="#fff2df" />
        </>
      )}
      {stage === 'space' && <RoomHotspots frame={frame} view={view} />}
      {stage === 'plan' && <PlanAnnotations frame={frame} view={view} boxes={levelBoxes} full={exactBox} />}
      {twoStorey && view === 'both' && <LevelLabels frame={frame} view={view} boxes={levelBoxes} lifted={stage === 'plan'} />}
      {measureOn && <MeasureTool points={current.points} hover={current.hover} />}
    </group>
  );
}

/** Piso de estudio: sombra de contacto y un círculo de luz suave bajo la maqueta. */
export function StudioFloor({ size, relayout = false }: { size: number; relayout?: boolean }) {
  const glow = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    grad.addColorStop(0, 'rgba(243, 238, 227, 0.12)');
    grad.addColorStop(0.45, 'rgba(243, 238, 227, 0.04)');
    grad.addColorStop(1, 'rgba(243, 238, 227, 0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  return (
    <group>
      {/* La maqueta está quieta: la sombra se calcula unos cuadros y se congela (antes re-renderizaba
          el modelo entero en cada cuadro). Al separar las plantas en el plano se recalcula. */}
      <ContactShadows key={relayout ? 'plan' : 'stack'} frames={50} position={[0, -0.005, 0]} scale={size * 1.5} blur={2.6} opacity={0.75} far={3} resolution={1024} color="#000000" />
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.02, 0]}>
        <planeGeometry args={[size * 3.2, size * 3.2]} />
        <meshBasicMaterial map={glow} transparent depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

const toScene = (frame: SpaceFrame, x: number, z: number): [number, number] => [x * 1 - frame.origin[0], z - frame.origin[1]];

/**
 * Grupo que sigue a una planta: la planta alta se mueve con la separación animada (sus hijos van
 * en posición armada, con el piso a `floorHeight`). Las demás quedan quietas.
 */
function LevelGroup({ level, children }: { level: LevelId | undefined; children: ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    if (!ref.current || level !== 'alta') return;
    const k = sceneRegistry.explode;
    ref.current.position.set(EXPLODE.x * k, EXPLODE.y * k + PEEL_RISE * sceneRegistry.peel, 0);
  });
  return <group ref={ref}>{children}</group>;
}

/** Plantas visibles y sus cuartos (las casas de una planta: un solo grupo sin planta). */
function byLevel(frame: SpaceFrame, view: FloorView) {
  const st = frame.def.storeys;
  if (!st) return [{ level: undefined, base: 0, rooms: frame.def.rooms }];
  return st.levels
    .filter((l) => levelVisible(l.id, view))
    .map((l) => ({ level: l.id, base: l.id === 'alta' ? st.floorHeight : 0, rooms: frame.def.rooms.filter((r) => (r.level ?? 'baja') === l.id) }));
}

function RoomHotspots({ frame, view }: { frame: SpaceFrame; view: FloorView }) {
  const focusRoom = useExperience((s) => s.focusRoom);
  const setFocusRoom = useExperience((s) => s.setFocusRoom);
  const measuring = useExperience((s) => s.measuring);
  const [hover, setHover] = useState<string | null>(null);
  // (Los textos se calculan aquí, dentro del lienzo: <Html> monta otra raíz de React sin el contexto.)
  const { t, fmt } = useI18n();
  if (measuring) return null;
  return (
    <>
      {byLevel(frame, view).map((lv) => (
        <LevelGroup key={lv.level ?? 'all'} level={lv.level}>
          {lv.rooms.map((room) => {
            const s = roomSize(room);
            const [x, z] = toScene(frame, s.cx, s.cz);
            const active = hover === room.name || focusRoom === room.name;
            return (
              <group key={room.name} position={[x, lv.base + 0.03, z]}>
                {active && (
                  <mesh rotation-x={-Math.PI / 2}>
                    <planeGeometry args={[s.w, s.d]} />
                    <meshBasicMaterial color={accent()} transparent opacity={0.22} depthWrite={false} toneMapped={false} />
                  </mesh>
                )}
                <Html center position={[0, 1.2, 0]} zIndexRange={[20, 0]}>
                  <button
                    type="button"
                    className={`room-dot ${active ? 'is-active' : ''}`}
                    onPointerEnter={() => setHover(room.name)}
                    onPointerLeave={() => setHover(null)}
                    onClick={() => setFocusRoom(focusRoom === room.name ? null : room.name)}
                    aria-label={t.tour.focus(roomLabel(t, room.name))}
                  >
                    <span className="room-dot__pulse" />
                    <span className="room-dot__label">
                      {roomLabel(t, room.name)}
                      <em>
                        {fmt.dec(s.w, 1)} × {fmt.dec(s.d, 1)} m · {fmt.dec(s.area, 1)} m²
                      </em>
                    </span>
                  </button>
                </Html>
              </group>
            );
          })}
        </LevelGroup>
      ))}
    </>
  );
}

/** Etiquetas "Planta baja" / "Planta alta" sobre cada pieza (casas de dos plantas). */
function LevelLabels({ frame, view, boxes, lifted }: { frame: SpaceFrame; view: FloorView; boxes: Partial<Record<LevelId, Rect2>> | null; lifted: boolean }) {
  const { t } = useI18n();
  const st = frame.def.storeys;
  if (!st || !boxes) return null;
  const y = (frame.def.ceiling ?? 2.6) + (lifted ? 0.6 : 1.4);
  return (
    <>
      {st.levels
        .filter((l) => levelVisible(l.id, view) && boxes[l.id])
        .map((l) => {
          const b = boxes[l.id]!;
          const base = l.id === 'alta' ? st.floorHeight : 0;
          return (
            <LevelGroup key={l.id} level={l.id}>
              <Html center position={[(b.minX + b.maxX) / 2, base + y, b.minZ - 0.6]} zIndexRange={[15, 0]} style={{ pointerEvents: 'none' }}>
                <div className="level-label">{t.data.levels[l.id]}</div>
              </Html>
            </LevelGroup>
          );
        })}
    </>
  );
}

/**
 * Plano: sin etiquetas encimadas. Cada 200 ms se revisan en pantalla las etiquetas del plano: las
 * cotas y los rótulos de planta se quedan; de los cuartos se muestran primero los más grandes y se
 * ocultan los que chocarían con uno ya visible (al acercar con dos dedos van apareciendo).
 */
function useDeclutter() {
  useEffect(() => {
    const tick = () => {
      const fixed = [...document.querySelectorAll<HTMLElement>('.dim-label, .level-label')].map((e) => e.getBoundingClientRect());
      const rooms = [...document.querySelectorAll<HTMLElement>('.room-plan-label')].sort((a, b) => Number(b.dataset.area) - Number(a.dataset.area));
      const kept: DOMRect[] = [...fixed];
      const pad = 3;
      for (const el of rooms) {
        const r = el.getBoundingClientRect();
        const hit = kept.some((k) => r.left < k.right + pad && k.left < r.right + pad && r.top < k.bottom + pad && k.top < r.bottom + pad);
        const off = r.right < 0 || r.left > window.innerWidth || r.bottom < 0 || r.top > window.innerHeight;
        if (hit && !off) el.dataset.hidden = '';
        else {
          delete el.dataset.hidden;
          if (!off) kept.push(r);
        }
      }
    };
    tick();
    const id = window.setInterval(tick, 200);
    return () => window.clearInterval(id);
  }, []);
}

/** Plano 2D: contorno de cada cuarto, cotas (largo × ancho) y área; en dos plantas, lado a lado. */
function PlanAnnotations({ frame, view, boxes, full }: { frame: SpaceFrame; view: FloorView; boxes: Partial<Record<LevelId, Rect2>> | null; full: { cx: number; cz: number; w: number; d: number } }) {
  useDeclutter();
  return (
    <>
      {byLevel(frame, view).map((lv) => {
        const b = lv.level ? boxes?.[lv.level] : null;
        return (
          <LevelGroup key={lv.level ?? 'all'} level={lv.level}>
            <PlanLevel
              frame={frame}
              rooms={lv.rooms}
              y={lv.base + (frame.def.ceiling ?? 2.6) + 0.05}
              // Una planta: la caja real de la casa (vértice a vértice), no la aproximada.
              rect={b ?? { minX: full.cx - full.w / 2, maxX: full.cx + full.w / 2, minZ: full.cz - full.d / 2, maxZ: full.cz + full.d / 2 }}
              // Dos plantas lado a lado: la cota de fondo de la planta baja va a su izquierda.
              leftDepth={lv.level === 'baja'}
            />
          </LevelGroup>
        );
      })}
    </>
  );
}

function PlanLevel({ frame, rooms, y, rect, leftDepth }: { frame: SpaceFrame; rooms: SpaceDef['rooms']; y: number; rect: Rect2; leftDepth?: boolean }) {
  const { t, fmt } = useI18n();
  const xd = leftDepth ? rect.minX - 1 : rect.maxX + 1;
  return (
    <group>
      {rooms.map((room) => {
        const s = roomSize(room);
        const [x0, z0] = toScene(frame, Math.min(room.rect[0], room.rect[2]), Math.min(room.rect[1], room.rect[3]));
        const pts: [number, number, number][] = [
          [x0, y, z0],
          [x0 + s.w, y, z0],
          [x0 + s.w, y, z0 + s.d],
          [x0, y, z0 + s.d],
          [x0, y, z0],
        ];
        return (
          <group key={room.name}>
            <Line points={pts} color={accent()} lineWidth={1.2} dashed dashSize={0.25} gapSize={0.15} transparent opacity={0.85} />
            <Html center position={[x0 + s.w / 2, y, z0 + s.d / 2]} zIndexRange={[10, 0]} style={{ pointerEvents: 'none' }}>
              {/* En teléfonos y tabletas solo el nombre; las medidas al tocarla. */}
              <button
                type="button"
                className="room-plan-label"
                data-area={s.area.toFixed(2)}
                aria-label={`${roomLabel(t, room.name)}: ${fmt.dec(s.w, 2)} × ${fmt.dec(s.d, 2)} m, ${fmt.dec(s.area, 1)} m²`}
                onClick={(e) => {
                  const el = e.currentTarget;
                  el.classList.toggle('is-open');
                }}
              >
                <strong>{roomLabel(t, room.name)}</strong>
                <span>
                  {fmt.dec(s.w, 2)} × {fmt.dec(s.d, 2)} m
                </span>
                <em>{fmt.dec(s.area, 1)} m²</em>
              </button>
            </Html>
          </group>
        );
      })}
      {/* Cotas generales de la planta */}
      <Dimension from={[rect.minX, y, rect.maxZ + 1]} to={[rect.maxX, y, rect.maxZ + 1]} />
      <Dimension from={[xd, y, rect.minZ]} to={[xd, y, rect.maxZ]} />
    </group>
  );
}

function Dimension({ from, to }: { from: [number, number, number]; to: [number, number, number] }) {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const len = a.distanceTo(b);
  const { fmt } = useI18n();
  const mid = a.clone().add(b).multiplyScalar(0.5);
  const dir = b.clone().sub(a).normalize();
  const tick = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(0.35);
  return (
    <group>
      <Line points={[a, b]} color="#ffffff" lineWidth={1} />
      <Line points={[a.clone().add(tick), a.clone().sub(tick)]} color="#ffffff" lineWidth={1} />
      <Line points={[b.clone().add(tick), b.clone().sub(tick)]} color="#ffffff" lineWidth={1} />
      <Html center position={mid} style={{ pointerEvents: 'none' }}>
        <div className="dim-label">{fmt.dec(len, 2)} m</div>
      </Html>
    </group>
  );
}

/** Cinta métrica: dos clicks sobre el modelo y muestra la distancia real. */
function MeasureTool({ points, hover }: { points: THREE.Vector3[]; hover: THREE.Vector3 | null }) {
  const a = points[0];
  const b = points[1] ?? (a ? hover : null);
  const { fmt } = useI18n();
  return (
    <group>
      {hover && !points[1] && (
        <mesh position={hover}>
          <sphereGeometry args={[0.05, 12, 12]} />
          <meshBasicMaterial color="#ffffff" toneMapped={false} />
        </mesh>
      )}
      {points.map((p, i) => (
        <mesh key={i} position={p}>
          <sphereGeometry args={[0.07, 16, 16]} />
          <meshBasicMaterial color={accent()} toneMapped={false} />
        </mesh>
      ))}
      {a && b && (
        <>
          <Line points={[a, b]} color={accent()} lineWidth={2.5} />
          <Html center position={a.clone().add(b).multiplyScalar(0.5).add(new THREE.Vector3(0, 0.3, 0))} style={{ pointerEvents: 'none' }}>
            <div className="dim-label is-accent">{fmt.dec(a.distanceTo(b), 2)} m</div>
          </Html>
        </>
      )}
    </group>
  );
}

// (Los glb no se piden al cargar el módulo: en una red lenta competían con el video de la portada.
// Los pide la lista de calentamiento de Experience: el modelo tocado primero y luego, uno por uno,
// los demás.)
export const preloadSpace = (id: SpaceId) => useGLTF.preload(SPACES[id].url);
