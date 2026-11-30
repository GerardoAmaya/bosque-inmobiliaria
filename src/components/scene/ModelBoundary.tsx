'use client';
import { Component, type ReactNode } from 'react';
import { useExperience } from '@/lib/store';

/**
 * Si un modelo 3D no carga (red móvil, archivo caído), la app no se cae:
 * se vuelve a la torre, el portal se reabre y se muestra un aviso.
 */
export class ModelBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error('[Bosque Alto] Error cargando un modelo 3D', error);
    useExperience.getState().recoverFromLoadError();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}
