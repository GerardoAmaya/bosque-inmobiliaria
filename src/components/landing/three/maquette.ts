'use client';
// Maqueta de una casa para la landing: el mismo glb del visor (caché compartida de useGLTF), con
// la luz horneada, sin techos y con un plano de corte en el piso (la casa "se hunde" en la mesa
// al cambiar de modelo). Más liviana que useSpace: sin BVH ni datos de recorrido.
import { useGLTF } from '@react-three/drei';
import { useMemo } from 'react';
import * as THREE from 'three';
import { findCeilings, prepareMaterials, robustBox } from '@/components/scene/model-utils';
import { buildStair, STAIRS } from '@/components/scene/stair';
import type { ModelId } from '@/lib/inventory';
import { SPACES } from '@/lib/spaces';

export interface Fade {
  mat: THREE.Material;
  opacity: number;
  transparent: boolean;
  depthWrite: boolean;
}

export interface Maquette {
  root: THREE.Group;
  /** Tamaño de la casa armada (m). */
  size: THREE.Vector3;
  /** Radio en planta (para encuadrar y para la mesa). */
  radius: number;
  /** Planta alta (solo Maquilishuat): nodos, su altura base y materiales propios para desvanecerla. */
  upper: { nodes: THREE.Object3D[]; base: number[]; fades: Fade[] } | null;
  materials: THREE.Material[];
}

/** Plano de corte compartido: todo lo que baja de y = 0 desaparece (la "mesa"). */
export const FLOOR_CLIP = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.002);

export function useMaquette(id: ModelId): Maquette {
  const def = SPACES[id];
  const { scene } = useGLTF(def.url);
  return useMemo(() => {
    const originals = new Set<THREE.Material>();
    scene.traverse((o) => {
      const m = (o as THREE.Mesh).material;
      if (m) (Array.isArray(m) ? m : [m]).forEach((x) => originals.add(x));
    });

    const model = scene.clone(true);
    model.scale.setScalar(def.scale);
    model.updateMatrixWorld(true);

    // Techos: por planta en las casas de dos plantas (ver useSpace).
    const levels = def.storeys?.levels ?? [];
    const pieceNodes = levels.map((l) => ({ id: l.id, nodes: l.nodes.map((n) => model.getObjectByName(n)).filter((n): n is THREE.Object3D => !!n) }));
    const ceilings = pieceNodes.length
      ? pieceNodes.flatMap((p) => p.nodes.flatMap((n) => findCeilings(n, new THREE.Box3().setFromObject(n))))
      : findCeilings(model, robustBox(model));

    const stair = STAIRS[id];
    const stairParent = stair && model.getObjectByName(stair.node);
    if (stair && stairParent) {
      const g = buildStair(stair);
      g.scale.setScalar(def.scale);
      model.add(g);
      model.updateMatrixWorld(true);
      stairParent.attach(g);
    }

    prepareMaterials(model, def.baked);
    ceilings.forEach((m) => (m.visible = false));

    // Materiales propios de esta copia (nunca se tocan los del visor 3D) con el plano de corte.
    const own = new Map<THREE.Material, THREE.Material>();
    const materials: THREE.Material[] = [];
    model.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.frustumCulled = true;
      const fix = (m: THREE.Material) => {
        let c = own.get(m);
        if (!c) {
          c = originals.has(m) ? m.clone() : m;
          c.clippingPlanes = [FLOOR_CLIP];
          own.set(m, c);
          materials.push(c);
        }
        return c;
      };
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(fix) : fix(mesh.material);
    });

    model.updateMatrixWorld(true);
    const box = robustBox(model);
    const center = box.getCenter(new THREE.Vector3());
    model.position.set(-center.x, -box.min.y, -center.z);
    const size = box.getSize(new THREE.Vector3());

    // Planta alta con materiales propios para poder desvanecerla al levantarla.
    let upper: Maquette['upper'] = null;
    const alta = pieceNodes.find((p) => p.id === 'alta');
    if (alta?.nodes.length) {
      const clones = new Map<THREE.Material, THREE.Material>();
      const fades: Fade[] = [];
      alta.nodes.forEach((n) =>
        n.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (!mesh.isMesh) return;
          const swap = (m: THREE.Material) => {
            let c = clones.get(m);
            if (!c) {
              c = m.clone();
              c.clippingPlanes = [FLOOR_CLIP];
              clones.set(m, c);
              materials.push(c);
              fades.push({ mat: c, opacity: c.opacity, transparent: c.transparent, depthWrite: c.depthWrite });
            }
            return c;
          };
          mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
        }),
      );
      upper = { nodes: alta.nodes, base: alta.nodes.map((n) => n.position.y), fades };
    }

    const root = new THREE.Group();
    root.add(model);
    return { root, size, radius: Math.hypot(size.x, size.z) / 2, upper, materials };
  }, [scene, def, id]);
}
