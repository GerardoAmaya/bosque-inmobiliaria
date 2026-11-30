'use client';
// Plano del conjunto en 3D: las 48 casas como volúmenes coloreados por estado (UNITS). Con el
// scroll (sección fija), el plano pasa de una vista cenital plana a una maqueta en 3/4: las casas
// suben en ola desde el acceso y la cámara orbita. El cursor resalta un lote (rosa maquilishuat)
// y un click en una casa disponible la abre en el visor (lo resuelve el DOM con runtime.siteplan.pick).
import { PerspectiveCamera } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { UnitStatus } from '@/lib/inventory';
import { useLanding } from '../landing-store';
import { precompile } from './precompile';
import { prefersReducedMotion, runtime } from './runtime';
import { AMENITY_POINTS, CLUB, GATE, HEIGHT, LOTS, PARK, POOL, ROAD, TREES, UPPER } from './siteplan-data';
import { clamp01, damp, easeInOutCubic, easeOutQuart, radialTexture } from './textures';

const COLOR: Record<UnitStatus, string> = { available: '#ece6d6', reserved: '#d6a25f', sold: '#34503f' };
const HOVER = new THREE.Color('#eba7bf');
const DIM = new THREE.Color('#22392d');
/** Alto mínimo de cada casa (m) mientras está "plana", antes de subir. */
const SLAB = 0.04;
const FOV = 30;

/** Rectángulo redondeado como Shape (planta). */
function roundedRect(x0: number, z0: number, x1: number, z1: number, r: number) {
  const s = new THREE.Shape();
  s.moveTo(x0 + r, z0);
  s.lineTo(x1 - r, z0);
  s.quadraticCurveTo(x1, z0, x1, z0 + r);
  s.lineTo(x1, z1 - r);
  s.quadraticCurveTo(x1, z1, x1 - r, z1);
  s.lineTo(x0 + r, z1);
  s.quadraticCurveTo(x0, z1, x0, z1 - r);
  s.lineTo(x0, z0 + r);
  s.quadraticCurveTo(x0, z0, x0 + r, z0);
  return s;
}

function Road() {
  const geo = useMemo(() => {
    const o = ROAD.outer;
    const i = ROAD.inner;
    const shape = roundedRect(o.x0, o.z0, o.x1, o.z1, o.r);
    const hole = roundedRect(i.x0, i.z0, i.x1, i.z1, i.r);
    shape.holes.push(new THREE.Path(hole.getPoints(24).reverse()));
    const g = new THREE.ShapeGeometry(shape, 24);
    // ShapeGeometry vive en XY: se acuesta en XZ (y = altura).
    g.rotateX(Math.PI / 2);
    return g;
  }, []);
  const gate = ROAD.gate;
  return (
    <group position-y={0.012}>
      <mesh geometry={geo} receiveShadow>
        <meshStandardMaterial color="#3d4d43" roughness={0.95} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[(gate.x0 + gate.x1) / 2, 0, (gate.z0 + gate.z1) / 2]} rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[gate.x1 - gate.x0, gate.z1 - gate.z0]} />
        <meshStandardMaterial color="#3d4d43" roughness={0.95} />
      </mesh>
    </group>
  );
}

function Park() {
  const w = PARK.x1 - PARK.x0;
  const d = PARK.z1 - PARK.z0;
  return (
    <group>
      <mesh position={[PARK.x0 + w / 2, 0.02, PARK.z0 + d / 2]} rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[w, d]} />
        <meshStandardMaterial color="#25432f" roughness={1} />
      </mesh>
      {/* Piscina con su deck */}
      <mesh position={[POOL.x, 0.03, POOL.z]} rotation-x={-Math.PI / 2} receiveShadow>
        <circleGeometry args={[POOL.r + 0.28, 48]} />
        <meshStandardMaterial color="#c9c2b0" roughness={0.9} />
      </mesh>
      <mesh position={[POOL.x, 0.045, POOL.z]} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[POOL.r, 48]} />
        <meshStandardMaterial color="#6f9a9c" roughness={0.15} metalness={0.1} />
      </mesh>
      {/* Casa club */}
      <mesh position={[CLUB.x, CLUB.h / 2, CLUB.z]} castShadow receiveShadow>
        <boxGeometry args={[CLUB.w, CLUB.h, CLUB.d]} />
        <meshStandardMaterial color="#d9d2c2" roughness={0.85} />
      </mesh>
      <mesh position={[CLUB.x, CLUB.h + 0.03, CLUB.z]} castShadow>
        <boxGeometry args={[CLUB.w + 0.18, 0.06, CLUB.d + 0.18]} />
        <meshStandardMaterial color="#efe9db" roughness={0.8} />
      </mesh>
      {/* Garita del acceso */}
      <mesh position={[GATE.x + 0.6, 0.22, GATE.z - 0.75]} castShadow>
        <boxGeometry args={[0.5, 0.44, 0.4]} />
        <meshStandardMaterial color="#d9d2c2" roughness={0.85} />
      </mesh>
    </group>
  );
}

function Trees() {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const c = new THREE.Color();
    const tones = ['#2b4838', '#335441', '#3c5f48', '#2f4d3b'];
    TREES.forEach((t, i) => {
      q.setFromEuler(new THREE.Euler(0, t.tone * 6, 0));
      m.compose(new THREE.Vector3(t.x, t.s * 0.9, t.z), q, new THREE.Vector3(t.s, t.s * 1.15, t.s));
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, c.set(t.pink ? '#d99ab1' : tones[Math.floor(t.tone * tones.length)]));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, []);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, TREES.length]} castShadow receiveShadow>
      <icosahedronGeometry args={[1, 1]} />
      <meshStandardMaterial roughness={0.9} flatShading />
    </instancedMesh>
  );
}

interface LotObj {
  body: THREE.Mesh;
  upper: THREE.Mesh | null;
  plate: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  h: number;
  lift: number;
  color: THREE.Color;
}

/** Estado de animación de cada casa (la escena existe una sola vez: vive fuera de React). */
const LOT_STATE: LotObj[] = LOTS.map((g) => ({ h: 0, lift: 0, color: new THREE.Color(COLOR[g.unit.status]) }) as LotObj);

export function SitePlanScene() {
  const cam = useRef<THREE.PerspectiveCamera>(null);
  const site = useRef<THREE.Group>(null);
  const lot = useLanding((s) => s.lot);
  const lotModel = useLanding((s) => s.lotModel);
  const onlyAvailable = useLanding((s) => s.onlyAvailable);
  const reduce = useMemo(() => prefersReducedMotion(), []);
  const raycaster = useMemo(() => new THREE.Raycaster(), []);
  const size = useThree((s) => s.size);
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);

  // Shaders listos antes de que el plano entre en pantalla.
  useEffect(() => {
    const t = window.setTimeout(() => cam.current && precompile(gl, scene, cam.current), 50);
    return () => window.clearTimeout(t);
  }, [gl, scene]);
  const st = useRef({ p: reduce ? 1 : 0, last: -1 });

  const ground = useMemo(() => radialTexture('sp-ground', [[0, 'rgba(30,52,41,1)'], [0.55, 'rgba(22,40,31,0.9)'], [1, 'rgba(14,26,20,0)']]), []);
  const boxGeo = useMemo(() => {
    const g = new THREE.BoxGeometry(1, 1, 1);
    g.translate(0, 0.5, 0); // base en y = 0: se escala en altura desde el piso
    return g;
  }, []);
  const plateGeo = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);

  // Cuando cambian filtro o lote resaltado, se pide un cuadro (la animación sigue sola).
  useEffect(() => runtime.invalidate(), [lot, lotModel, onlyAvailable]);

  // Selección síncrona desde el DOM: coordenadas normalizadas del visor → id de la casa.
  useEffect(() => {
    runtime.siteplan.pick = (x: number, y: number) => {
      const camera = cam.current;
      if (!camera) return null;
      raycaster.setFromCamera(new THREE.Vector2(x, y), camera);
      const meshes = LOT_STATE.flatMap((o) => (o.upper ? [o.body, o.upper, o.plate] : [o.body, o.plate]));
      const hit = raycaster.intersectObjects(meshes, false)[0];
      return (hit?.object.userData.id as string | undefined) ?? null;
    };
    // Solo en desarrollo: los scripts de QA buscan casas en el plano.
    if (process.env.NODE_ENV !== 'production') (window as unknown as { __pick: typeof runtime.siteplan.pick }).__pick = runtime.siteplan.pick;
    return () => {
      runtime.siteplan.pick = () => null;
    };
  }, [raycaster]);

  useFrame((s, rawDt) => {
    const dt = Math.min(rawDt, 1 / 20);
    const camera = cam.current;
    const g = site.current;
    if (!camera || !g) return;
    const sp = runtime.siteplan;
    const target = reduce ? 1 : sp.progress;
    const prev = st.current.p;
    st.current.p = reduce ? 1 : damp(prev, target, 6, dt);
    const p = st.current.p;
    let animating = Math.abs(p - target) > 0.0005;

    // Retrato: el conjunto gira 90° para aprovechar el alto de la pantalla.
    const portrait = size.width / size.height < 0.9;
    g.rotation.y = portrait ? -Math.PI / 2 : 0;

    // Cámara: cenital → 3/4 con un leve giro.
    const k = easeInOutCubic(clamp01(p / 0.6));
    const polar = THREE.MathUtils.degToRad(4 + 46 * k);
    const azim = THREE.MathUtils.degToRad(-24 + 40 * easeInOutCubic(clamp01(p)));
    // Área libre del visor: en escritorio el texto ocupa la izquierda; en móvil, el encabezado
    // arriba y la ficha abajo. El encuadre se calcula para esa área y la imagen se corre hacia ella.
    const wide = !portrait && size.width > 900;
    const free = wide
      ? { x0: size.width * 0.4, x1: size.width, y0: 60, y1: size.height }
      : portrait
        ? { x0: 0, x1: size.width, y0: Math.min(290, size.height * 0.33), y1: size.height - 210 }
        : { x0: 0, x1: size.width, y0: 120, y1: size.height };
    const fw = free.x1 - free.x0;
    const fh = free.y1 - free.y0;
    const W = portrait ? 16.5 : 25;
    const D = portrait ? 25 : 16.5;
    const vfov = THREE.MathUtils.degToRad(FOV) * (fh / size.height);
    const hfov = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(FOV) / 2) * (fw / size.height));
    const dist = Math.max(W / 2 / Math.tan(hfov / 2), ((D / 2) * (1 - 0.3 * k)) / Math.tan(vfov / 2)) * (1.08 - 0.1 * k);
    camera.position.set(Math.sin(polar) * Math.sin(azim) * dist, Math.cos(polar) * dist, Math.sin(polar) * Math.cos(azim) * dist + 0.0001);
    camera.lookAt(0, 0, 0);
    const dx = (free.x0 + free.x1) / 2 - size.width / 2;
    const dy = (free.y0 + free.y1) / 2 - size.height / 2;
    camera.setViewOffset(size.width, size.height, -dx, -dy, size.width, size.height);

    // Casas: suben en ola desde el acceso; el filtro las aplana y apaga.
    const c = new THREE.Color();
    for (const o of LOT_STATE) {
      const u = o.body.userData.unit as (typeof LOTS)[number]['unit'];
      const geo = o.body.userData.geo as (typeof LOTS)[number];
      const start = 0.04 + geo.order * 0.32;
      const rise = reduce ? 1 : easeOutQuart(clamp01((p - start) / 0.24));
      const match = (lotModel === 'all' || u.model === lotModel) && (!onlyAvailable || u.status === 'available');
      const hovered = lot === u.id;
      const wantH = rise * (match ? 1 : 0.18);
      const wantLift = hovered ? 0.16 : 0;
      o.h = reduce ? wantH : damp(o.h, wantH, 9, dt);
      o.lift = reduce ? wantLift : damp(o.lift, wantLift, 10, dt);
      if (Math.abs(o.h - wantH) > 0.001 || Math.abs(o.lift - wantLift) > 0.001) animating = true;
      const h = Math.max(0.001, o.h);
      const base = HEIGHT[u.model];
      // Aun "planas" (antes de subir) las casas son una losa de 4 cm: con altura ~0 su techo
      // quedaba en el mismo plano que el lote (y = 0.05) y en GPU móviles (menos precisión de
      // profundidad) se veían franjas diagonales que parpadeaban (z-fighting + acné de sombra).
      const bodyH = Math.max(SLAB, base * h);
      o.body.scale.set(geo.hw, bodyH, geo.hd);
      o.body.position.y = 0.05 + o.lift;
      if (o.upper) {
        o.upper.scale.set(geo.hw * 0.72, UPPER * h, geo.hd * 0.86);
        o.upper.position.y = 0.05 + o.lift + bodyH;
        o.upper.visible = h > 0.02;
      }
      c.set(COLOR[u.status]);
      if (!match) c.copy(DIM);
      if (hovered) c.copy(HOVER);
      const before = o.color.getHex();
      o.color.lerp(c, reduce ? 1 : 1 - Math.exp(-12 * dt));
      if (o.color.getHex() !== before) animating = true;
      o.mat.color.copy(o.color);
    }

    // Etiquetas de amenidades: proyección al rectángulo del visor (las escribe el DOM).
    const show = clamp01((p - 0.45) / 0.2);
    const v = new THREE.Vector3();
    for (const a of AMENITY_POINTS) {
      const el = sp.labels[a.id];
      if (!el) continue;
      v.set(a.x, a.y, a.z).applyMatrix4(g.matrixWorld).project(camera);
      const x = (v.x * 0.5 + 0.5) * size.width;
      const y = (-v.y * 0.5 + 0.5) * size.height;
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      el.style.opacity = String(show);
    }

    if (runtime.onScreen.siteplan && (animating || st.current.last !== sp.progress)) s.invalidate();
    st.current.last = sp.progress;
  });

  return (
    <>
      {/* near/far ajustados a la distancia real (la cámara nunca baja de ~15 m): más precisión de
          profundidad en GPU móviles. */}
      <PerspectiveCamera ref={cam} makeDefault fov={FOV} near={3} far={200} position={[0, 40, 0.01]} />
      <hemisphereLight args={['#d9e3dc', '#0e1a14', 0.75]} />
      <directionalLight
        position={[-9, 16, 7]}
        intensity={2.1}
        color="#eef2ec"
        castShadow
        shadow-mapSize={[1024, 1024]}
        // Un texel del mapa de sombras mide ~3.5 cm (36 m / 1024): normalBias por encima de eso
        // evita el acné en los techos casi horizontales; la cámara de sombra, ajustada a la luz (a ~21 m).
        shadow-bias={-0.0005}
        shadow-normalBias={0.05}
        shadow-camera-left={-18}
        shadow-camera-right={18}
        shadow-camera-top={14}
        shadow-camera-bottom={-14}
        shadow-camera-near={3}
        shadow-camera-far={40}
      />
      <directionalLight position={[10, 6, -8]} intensity={0.35} color="#f3d6c4" />
      <group ref={site}>
        <mesh rotation-x={-Math.PI / 2} position-y={-0.01}>
          <planeGeometry args={[46, 46]} />
          <meshBasicMaterial map={ground} transparent depthWrite={false} toneMapped={false} />
        </mesh>
        <mesh rotation-x={-Math.PI / 2} position-y={0.005} receiveShadow>
          <planeGeometry args={[40, 30]} />
          <shadowMaterial transparent opacity={0.38} />
        </mesh>
        <Road />
        <Park />
        <Trees />
        {LOTS.map((geo, i) => {
          const u = geo.unit;
          return (
            <group key={u.id}>
              <mesh
                ref={(m) => {
                  if (!m) return;
                  const o = LOT_STATE[i];
                  o.plate = m;
                }}
                geometry={plateGeo}
                position={[geo.x, 0.025, geo.z]}
                scale={[geo.w - 0.08, 0.05, geo.d - 0.08]}
                userData={{ id: u.id }}
                receiveShadow
              >
                <meshStandardMaterial color="#1d3428" roughness={1} />
              </mesh>
              <mesh
                ref={(m) => {
                  if (!m) return;
                  const o = LOT_STATE[i];
                  o.body = m;
                  o.mat = m.material as THREE.MeshStandardMaterial;
                }}
                geometry={boxGeo}
                position={[geo.hx, 0.05, geo.hz]}
                scale={[geo.hw, 0.001, geo.hd]}
                userData={{ id: u.id, unit: u, geo }}
                castShadow
                receiveShadow
              >
                <meshStandardMaterial color={COLOR[u.status]} roughness={0.78} />
              </mesh>
              {u.model === 'maquilishuat' ? (
                <mesh
                  ref={(m) => {
                    const o = LOT_STATE[i];
                    o.upper = m;
                      if (m && o.mat) m.material = o.mat;
                  }}
                  geometry={boxGeo}
                  position={[geo.hx - geo.hw * 0.12, 0.05, geo.hz]}
                  scale={[geo.hw * 0.72, 0.001, geo.hd * 0.86]}
                  userData={{ id: u.id }}
                  castShadow
                  receiveShadow
                />
              ) : null}
            </group>
          );
        })}
      </group>
    </>
  );
}
