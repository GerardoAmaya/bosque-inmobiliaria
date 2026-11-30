import { notFound } from 'next/navigation';

// Cualquier ruta inexistente bajo /es o /en muestra el 404 del idioma (../not-found.tsx).
export default function CatchAll() {
  notFound();
}
