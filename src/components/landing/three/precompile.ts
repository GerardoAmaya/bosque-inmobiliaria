'use client';
// Compila los shaders (y sube texturas) de una escena antes de que se vea: la primera vez que
// un <View> entra en pantalla no tiene que compilar nada. Los objetos ocultos se muestran solo
// durante la compilación.
import type * as THREE from 'three';

export function precompile(gl: THREE.WebGLRenderer, scene: THREE.Object3D, camera: THREE.Camera, target?: THREE.Scene) {
  const hidden: THREE.Object3D[] = [];
  scene.traverse((o) => {
    if (!o.visible) {
      hidden.push(o);
      o.visible = true;
    }
  });
  const done = () => hidden.forEach((o) => (o.visible = false));
  const root = scene as THREE.Scene;
  if (gl.compileAsync) gl.compileAsync(root, camera, target ?? null).then(done, done);
  else {
    gl.compile(root, camera, target ?? null);
    done();
  }
}
