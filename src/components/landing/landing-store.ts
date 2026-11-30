'use client';
// Estado local de la landing (independiente del store de la experiencia 3D). Lo leen tanto el
// DOM como las escenas del lienzo compartido.
import { create } from 'zustand';
import type { ModelId } from '@/lib/inventory';

interface LandingState {
  /** Modelo en la mesa giratoria de la sección Modelos. */
  model: ModelId;
  setModel: (m: ModelId) => void;
  /** Maquilishuat: planta alta levantada (toque en móvil / botón). El hover lo maneja runtime. */
  lifted: boolean;
  setLifted: (v: boolean) => void;
  /** Filtro de modelo del plano de disponibilidad (lo fija "Ver lotes" desde Modelos). */
  lotModel: ModelId | 'all';
  setLotModel: (m: ModelId | 'all') => void;
  onlyAvailable: boolean;
  setOnlyAvailable: (v: boolean) => void;
  /** Lote bajo el cursor / tocado en el plano 3D. */
  lot: string | null;
  setLot: (id: string | null) => void;
  /** Modelo de interés preseleccionado en el formulario de visita. */
  visitModel: ModelId | '';
  setVisitModel: (m: ModelId | '') => void;
}

export const useLanding = create<LandingState>((set) => ({
  model: 'ceiba',
  setModel: (model) => set({ model, lifted: false }),
  lifted: false,
  setLifted: (lifted) => set({ lifted }),
  lotModel: 'all',
  setLotModel: (lotModel) => set({ lotModel }),
  onlyAvailable: false,
  setOnlyAvailable: (onlyAvailable) => set({ onlyAvailable }),
  lot: null,
  setLot: (lot) => set({ lot }),
  visitModel: '',
  setVisitModel: (visitModel) => set({ visitModel }),
}));
