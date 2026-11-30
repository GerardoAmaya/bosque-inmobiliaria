import type * as THREE from 'three';
import type { Rect2 } from '@/lib/levels';
import type { LevelId } from '@/lib/spaces';

/** Referencias compartidas entre componentes de la escena (sin re-render). */
export const sceneRegistry: {
  /** Grupo del espacio abierto (apartamento o amenidad), contra el que se colisiona. */
  space: THREE.Object3D | null;
  /** Mallas de techo ocultas en vista maqueta. */
  ceilings: THREE.Mesh[];
  /** Tamaño (m) del modelo abierto, centrado en el origen: encuadra la vista cenital de entrada. */
  size: THREE.Vector3 | null;
  /** Casas de dos plantas: caja en planta de cada planta (escena, posición armada). */
  levelBoxes: Partial<Record<LevelId, Rect2>> | null;
  /**
   * Caja completa del modelo en la escena (todas sus mallas, como world_bbox en Blender): el video
   * de entrada termina cenital sobre su centro, a `size * 1.15 + 2` m de su piso.
   */
  clipBox: { cx: number; cz: number; size: number; w: number; d: number; h: number; top: number; floorY: number } | null;
  /** Caja exacta del modelo (vértice a vértice), en la escena: plano 2D y encuadre en teléfonos. */
  exactBox: { cx: number; cz: number; w: number; d: number; h: number } | null;
  /** Nodos de la planta alta y su posición armada (casas de dos plantas): encuadrar cada planta. */
  upperNodes: { node: THREE.Object3D; base: THREE.Vector3 }[];
  /** Plano 2D: separación de la planta alta (0 = armada, 1 = al lado), animada. */
  explode: number;
  /** 3D "Planta baja": planta alta levantada y desvanecida (0 = en su lugar, 1 = fuera), animada. */
  peel: number;
} = { space: null, ceilings: [], size: null, levelBoxes: null, clipBox: null, exactBox: null, upperNodes: [], explode: 0, peel: 0 };

