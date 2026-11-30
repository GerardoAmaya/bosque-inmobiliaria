// Diccionarios de todos los idiomas. Son módulos TS pequeños y síncronos: los usan los Server
// Components (getDictionary), el asesor (route handler) y el proveedor del cliente, que necesita
// ambos para cambiar de idioma al instante sin recargar la página ni las escenas 3D.
import type { Locale } from '../config';
import en from './en';
import es, { type Dictionary, type RoomName } from './es';

export type { Dictionary, RoomName };

export const DICTIONARIES: Record<Locale, Dictionary> = { es, en };

/** Nombre traducido de un espacio (su ID es el nombre en español de spaces.ts). */
export const roomLabel = (t: Dictionary, name: string) => t.data.rooms[name as RoomName] ?? name;
