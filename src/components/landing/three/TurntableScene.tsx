'use client';
// Mesa giratoria de la sección Modelos: la maqueta real de cada casa, sin techo, girando
// despacio sobre una mesa con escala de grados. Se arrastra para girarla y el scroll le suma
// giro. Al cambiar de modelo, la casa actual se hunde en la mesa (plano de corte en y = 0) y la
// siguiente sube girando. En el Maquilishuat, el hover levanta la planta alta.
import { PerspectiveCamera } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { MODEL_ORDER, type ModelId } from '@/lib/inventory';
import { useLanding } from '../landing-store';
import { type Maquette, useMaquette } from './maquette';
import { precompile } from './precompile';
import { prefersReducedMotion, runtime } from './runtime';
import { clamp01, damp, easeInCubic, easeOutQuart, radialTexture, softRectTexture } from './textures';

interface Slot {
  group: THREE.Group | null;
  m: Maquette | null;
  /** 0 = bajo la mesa, 1 = en su lugar. */
  raw: number;
  phase: 'in' | 'out';
  lift: number;
}

/** Estado de animación de cada casa (la escena existe una sola vez: vive fuera de React). */
const SLOTS = Object.fromEntries(MODEL_ORDER.map((id) => [id, { group: null, m: null, raw: 0, phase: 'out', lift: 0 }])) as unknown as Record<ModelId, Slot>;

const OUT_S = 0.7;
const IN_S = 1.15;
const AUTO_SPEED = 0.11; // rad/s
const LIFT = 2.9; // m que sube la planta alta
const ELEVATION = THREE.MathUtils.degToRad(33);
/** Encuadre por modelo: el Olivo trae piezas sueltas que agrandan su caja. */
const FIT: Record<ModelId, number> = { olivo: 0.8, ceiba: 1, maquilishuat: 1 };
const FOV = 26;

function House({ id, onReady }: { id: ModelId; onReady: (id: ModelId) => void }) {
  const m = useMaquette(id);
  // Cargada (pasó el Suspense): avisa para que se pida la siguiente maqueta.
  useEffect(() => onReady(id), [id, onReady]);
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const scene = useThree((s) => s.scene);
  useLayoutEffect(() => {
    const slot = SLOTS[id];
    slot.m = m;
    // Sube las texturas a la GPU antes de que la casa entre (sin tirón al cambiar de modelo).
    for (const mat of m.materials) {
      const map = (mat as THREE.MeshBasicMaterial).map;
      if (map) gl.initTexture(map);
    }
    precompile(gl, m.root, camera, scene);
    runtime.invalidate();
    return () => {
      if (slot.m === m) slot.m = null;
    };
  }, [m, id, gl, camera, scene]);
  return (
    <group ref={(g) => void (SLOTS[id].group = g)} visible={false}>
      <primitive object={m.root} />
    </group>
  );
}

/** Escala de grados de la mesa: 120 marcas, una cada 3°, más largas cada 30°, y la marca del frente. */
function Ticks() {
  const geo = useMemo(() => {
    const pts: number[] = [];
    for (let i = 0; i < 120; i++) {
      if (i === 0) continue;
      const a = (i / 120) * Math.PI * 2;
      const long = i % 10 === 0;
      const r0 = 1.0;
      const r1 = long ? 1.07 : 1.035;
      pts.push(Math.cos(a) * r0, 0, Math.sin(a) * r0, Math.cos(a) * r1, 0, Math.sin(a) * r1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    return g;
  }, []);
  const ring = useMemo(() => {
    const pts: number[] = [];
    for (let i = 0; i <= 256; i++) {
      const a = (i / 256) * Math.PI * 2;
      pts.push(Math.cos(a), 0, Math.sin(a));
    }
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  }, []);
  const front = useMemo(() => new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0.975, 0, 0, 1.12, 0, 0], 3)), []);
  return (
    <group>
      <lineSegments geometry={geo}>
        <lineBasicMaterial color="#f3eee3" transparent opacity={0.34} toneMapped={false} />
      </lineSegments>
      <line>
        <primitive object={ring} attach="geometry" />
        <lineBasicMaterial color="#f3eee3" transparent opacity={0.16} toneMapped={false} />
      </line>
      <lineSegments geometry={front}>
        <lineBasicMaterial color="#eba7bf" toneMapped={false} />
      </lineSegments>
    </group>
  );
}

export function TurntableScene() {
  const current = useLanding((s) => s.model);
  const lifted = useLanding((s) => s.lifted);
  // Las maquetas se piden una por una (la elegida primero): pedir las tres a la vez saturaba las
  // conexiones lentas del celular y retrasaba la casa que el usuario sí quería abrir.
  const [ready, setReady] = useState<ModelId[]>([]);
  const onReady = useCallback((id: ModelId) => setReady((r) => (r.includes(id) ? r : [...r, id])), []);
  const mounted = useMemo(() => {
    const chain: ModelId[] = [];
    for (const id of [current, ...MODEL_ORDER.filter((m) => m !== current)]) {
      chain.push(id);
      if (!ready.includes(id)) break;
    }
    return MODEL_ORDER.filter((id) => ready.includes(id) || chain.includes(id));
  }, [current, ready]);
  const reduce = useMemo(() => prefersReducedMotion(), []);
  const cam = useRef<THREE.PerspectiveCamera>(null);
  const platter = useRef<THREE.Group>(null);
  const shadow = useRef<THREE.Mesh>(null);
  const state = useRef({ angle: -0.72, vel: 0, lastScroll: typeof window === 'undefined' ? 0 : window.scrollY, dist: 0, radius: 6, height: 3, entering: current as ModelId });

  const floorGlow = useMemo(() => radialTexture('tt-floor', [[0, 'rgba(243,238,227,0.11)'], [0.5, 'rgba(243,238,227,0.04)'], [0.85, 'rgba(243,238,227,0.008)'], [1, 'rgba(243,238,227,0)']]), []);
  const contact = useMemo(() => softRectTexture('tt-contact', 0.7), []);

  // Un cambio de modelo: las demás casas salen; la nueva entra cuando ya se hundieron a medias.
  useEffect(() => {
    for (const id of MODEL_ORDER) SLOTS[id].phase = id === current ? 'in' : 'out';
    state.current.entering = current;
    runtime.invalidate();
  }, [current]);

  useFrame((s, rawDt) => {
    const dt = Math.min(rawDt, 1 / 20);
    const st = state.current;
    const tt = runtime.turntable;
    const camera = cam.current;
    if (!camera) return;

    // Giro: automático + arrastre + inercia + scroll.
    const sy = window.scrollY;
    const ds = sy - st.lastScroll;
    st.lastScroll = sy;
    if (tt.dragging) {
      st.angle += tt.dragDx * 0.0065;
      st.vel = 0;
    } else if (tt.releaseV) {
      st.vel = THREE.MathUtils.clamp(tt.releaseV * 1000 * 0.0065, -6, 6);
      tt.releaseV = 0;
    }
    tt.dragDx = 0;
    if (!reduce && Math.abs(ds) < 400) st.angle += ds * 0.0011;
    st.vel = damp(st.vel, 0, 2.4, dt);
    st.angle += (st.vel + (reduce || tt.dragging ? 0 : AUTO_SPEED)) * dt;
    tt.angle = THREE.MathUtils.euclideanModulo(THREE.MathUtils.radToDeg(-st.angle), 360);

    // Presencia de cada casa.
    let anyOutVisible = false;
    for (const id of MODEL_ORDER) {
      const sl = SLOTS[id];
      if (sl.phase === 'out' && sl.raw > 0) {
        sl.raw = reduce ? 0 : Math.max(0, sl.raw - dt / OUT_S);
        if (sl.raw > 0.42) anyOutVisible = true;
      }
    }
    let animating = false;
    for (const id of MODEL_ORDER) {
      const sl = SLOTS[id];
      if (sl.phase === 'in' && sl.raw < 1 && sl.m && !anyOutVisible && runtime.onScreen.models) sl.raw = reduce ? 1 : Math.min(1, sl.raw + dt / IN_S);
      const g = sl.group;
      if (!g || !sl.m) continue;
      const k = sl.phase === 'in' ? easeOutQuart(sl.raw) : 1 - easeInCubic(1 - sl.raw);
      const hidden = 1 - k;
      g.visible = sl.raw > 0.001;
      g.position.y = -hidden * (sl.m.size.y + 0.6);
      g.rotation.y = st.angle + hidden * (sl.phase === 'in' ? -1.1 : 0.8);
      g.scale.setScalar(1 - 0.05 * hidden);
      if (sl.raw > 0 && sl.raw < 1) animating = true;

      // Maquilishuat: la planta alta sube y se vuelve translúcida.
      const up = sl.m.upper;
      if (up) {
        const want = id === current && sl.raw > 0.95 && (tt.hover || lifted) ? 1 : 0;
        const prev = sl.lift;
        sl.lift = reduce ? want : damp(sl.lift, want, 5, dt);
        if (Math.abs(sl.lift - want) < 0.001) sl.lift = want;
        if (sl.lift !== prev || sl.lift > 0) {
          const e = sl.lift;
          up.nodes.forEach((n, i) => (n.position.y = up.base[i] + e * LIFT));
          for (const f of up.fades) {
            const fading = e > 0.001;
            const tr = fading || f.transparent;
            if (f.mat.transparent !== tr) {
              f.mat.transparent = tr;
              f.mat.needsUpdate = true;
            }
            f.mat.opacity = f.opacity * (1 - 0.8 * e);
            f.mat.depthWrite = fading ? false : f.depthWrite;
          }
          if (sl.lift !== want) animating = true;
        }
      }
    }

    // Encuadre: la casa que entra manda (radio, altura y la planta alta levantada).
    const active = SLOTS[st.entering];
    if (active.m) {
      st.radius = damp(st.radius, active.m.radius * FIT[st.entering], 3, dt);
      st.height = damp(st.height, active.m.size.y + active.lift * LIFT * 0.85, 3, dt);
    }
    const aspect = camera.aspect || 1;
    const vfov = THREE.MathUtils.degToRad(FOV);
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * aspect);
    const fit = Math.min(vfov * 0.92, hfov);
    const want = (st.radius * 1.16 + st.height * 0.22) / Math.sin(fit / 2);
    st.dist = st.dist ? damp(st.dist, want, 3, dt) : want;
    const ty = st.height * 0.32;
    camera.position.set(0, ty + Math.sin(ELEVATION) * st.dist, Math.cos(ELEVATION) * st.dist);
    camera.lookAt(0, ty, 0);

    // Mesa: sigue al radio y al giro.
    const p = platter.current;
    if (p) {
      p.scale.setScalar(st.radius * 1.06);
      p.rotation.y = st.angle;
    }
    const sh = shadow.current;
    if (sh && active.m) {
      const k = SLOTS[st.entering].raw;
      sh.scale.set(active.m.size.x * 1.6, active.m.size.z * 1.6, 1);
      sh.rotation.z = st.angle;
      (sh.material as THREE.MeshBasicMaterial).opacity = 0.25 + 0.75 * clamp01(k);
    }

    // Mientras está en pantalla y algo se mueve, se pide el siguiente cuadro.
    const moving = !reduce || animating || tt.dragging || Math.abs(st.vel) > 0.002 || Math.abs(st.dist - want) > 0.01;
    if (runtime.onScreen.models && moving) s.invalidate();
  });

  return (
    <>
      <PerspectiveCamera ref={cam} makeDefault fov={FOV} near={0.5} far={400} position={[0, 10, 30]} />
      <hemisphereLight args={['#fff4e6', '#2b3a31', 1.6]} />
      <directionalLight position={[6, 12, 8]} intensity={1.4} color="#fff2df" />
      <mesh ref={shadow} rotation-x={-Math.PI / 2} position-y={-0.02}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={contact} transparent depthWrite={false} toneMapped={false} />
      </mesh>
      <group ref={platter} position-y={-0.01}>
        <mesh rotation-x={-Math.PI / 2} position-y={-0.02}>
          <circleGeometry args={[1.3, 64]} />
          <meshBasicMaterial map={floorGlow} transparent depthWrite={false} toneMapped={false} />
        </mesh>
        <Ticks />
      </group>
      {mounted.map((id) => (
        <Suspense key={id} fallback={null}>
          <House id={id} onReady={onReady} />
        </Suspense>
      ))}
    </>
  );
}
