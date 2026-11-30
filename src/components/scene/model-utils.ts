import * as THREE from 'three';
import { acceleratedRaycast, computeBoundsTree, disposeBoundsTree } from 'three-mesh-bvh';

// Raycast acelerado con BVH: las colisiones al caminar se calculan contra la
// geometría real del modelo (cientos de miles de triángulos) cada frame.
THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;
THREE.Mesh.prototype.raycast = acceleratedRaycast;


const GLASS = /vidro|glass|vidrio|window|janela|espelho|mirror/i;

/**
 * Los modelos con iluminación horneada se ven como el render original si se
 * pintan sin luces. Los vidrios pasan a un material translúcido con reflejos.
 */
export function prepareMaterials(root: THREE.Object3D, baked: boolean) {
  const cache = new Map<THREE.Material, THREE.Material>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    const convert = (mat: THREE.Material) => {
      const cached = cache.get(mat);
      if (cached) return cached;
      const std = mat as THREE.MeshStandardMaterial;
      let out: THREE.Material = mat;
      const isGlass = GLASS.test(mat.name) || GLASS.test(mesh.name) || (std.transparent && std.opacity < 0.6);
      if (isGlass) {
        out = new THREE.MeshStandardMaterial({
          name: mat.name,
          color: new THREE.Color('#a9c3cf'),
          roughness: 0.04,
          metalness: 0.2,
          transparent: true,
          opacity: 0.22,
          envMapIntensity: 1.4,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
      } else if (baked && std.map) {
        out = new THREE.MeshBasicMaterial({
          name: mat.name,
          map: std.map,
          color: new THREE.Color(1, 1, 1),
          transparent: std.transparent,
          opacity: std.opacity,
          alphaTest: std.alphaTest,
          side: std.side,
          toneMapped: false,
          // La maqueta queda nítida; la niebla solo empuja la ciudad al fondo.
          fog: false,
        });
      } else if (std.isMeshStandardMaterial) {
        std.envMapIntensity = 0.9;
      }
      cache.set(mat, out);
      return out;
    };
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(convert) : convert(mesh.material);
  });
}

/** Caja robusta: ignora piezas sueltas lejanas (algunos modelos traen objetos perdidos). */
export function robustBox(root: THREE.Object3D) {
  root.updateWorldMatrix(true, true);
  const boxes: THREE.Box3[] = [];
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) boxes.push(new THREE.Box3().setFromObject(mesh));
  });
  if (boxes.length === 0) return new THREE.Box3();
  const centers = boxes.map((b) => b.getCenter(new THREE.Vector3()));
  const median = (arr: number[]) => [...arr].sort((a, b) => a - b)[Math.floor(arr.length / 2)];
  const mx = median(centers.map((c) => c.x));
  const mz = median(centers.map((c) => c.z));
  const dists = centers.map((c) => Math.hypot(c.x - mx, c.z - mz));
  const limit = Math.max(median(dists) * 4, 1e-6);
  const out = new THREE.Box3();
  boxes.forEach((b, i) => {
    if (dists[i] <= limit) out.union(b);
  });
  return out;
}

/** Mallas planas en lo alto del modelo (techos): se ocultan en la vista maqueta. */
export function findCeilings(root: THREE.Object3D, box: THREE.Box3) {
  const height = box.max.y - box.min.y;
  const result: THREE.Mesh[] = [];
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const b = new THREE.Box3().setFromObject(mesh);
    const thin = b.max.y - b.min.y < Math.max(height * 0.08, 0.25);
    const high = b.min.y > box.min.y + height * 0.7;
    const wide = (b.max.x - b.min.x) * (b.max.z - b.min.z) > (box.max.x - box.min.x) * (box.max.z - box.min.z) * 0.05;
    if (thin && high && wide) result.push(mesh);
  });
  return result;
}

export function buildBvh(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && mesh.geometry && !mesh.geometry.boundsTree) mesh.geometry.computeBoundsTree();
  });
}
