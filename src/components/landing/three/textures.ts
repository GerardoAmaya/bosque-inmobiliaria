'use client';
// Texturas procedurales pequeñas (canvas 2D) para pisos y sombras suaves: más baratas que
// ContactShadows (que renderiza cada cuadro) y sin descargas.
import * as THREE from 'three';

const cache = new Map<string, THREE.CanvasTexture>();

/** Degradado radial: paradas [posición 0..1, rgba]. */
export function radialTexture(key: string, stops: [number, string][], size = 256) {
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  stops.forEach(([p, col]) => grad.addColorStop(p, col));
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, t);
  return t;
}

/** Sombra rectangular difusa (para la base de una maqueta alargada). */
export function softRectTexture(key: string, alpha = 0.6, size = 256) {
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const pad = size * 0.22;
  g.filter = `blur(${size * 0.08}px)`;
  g.fillStyle = `rgba(0,0,0,${alpha})`;
  g.fillRect(pad, pad, size - pad * 2, size - pad * 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, t);
  return t;
}

export const damp = (current: number, target: number, lambda: number, dt: number) => current + (target - current) * (1 - Math.exp(-lambda * dt));
export const easeOutQuart = (t: number) => 1 - (1 - t) ** 4;
export const easeInCubic = (t: number) => t * t * t;
export const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
