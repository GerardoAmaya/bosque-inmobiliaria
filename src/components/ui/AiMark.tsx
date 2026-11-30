// Marca del asesor IA: un globo de conversación con un destello (✦), el símbolo de IA de hoy.
// El globo toma el color del texto; el destello, el acento de la marca (maquilishuat). Sin brillo.
export function AiMark({ size = 22, className }: { size?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden focusable="false">
      {/* Globo (abierto arriba a la derecha, donde va el destello) */}
      <path
        d="M14.2 4.3H7.2A3.7 3.7 0 0 0 3.5 8v6a3.7 3.7 0 0 0 3.7 3.7h.9v2.9c0 .4.5.6.8.3l3.4-3.2h4.5a3.7 3.7 0 0 0 3.7-3.7v-2.6"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Destello de cuatro puntas */}
      <path
        d="M18.6 1.6c.25 1.65 1.05 2.45 2.7 2.7-1.65.25-2.45 1.05-2.7 2.7-.25-1.65-1.05-2.45-2.7-2.7 1.65-.25 2.45-1.05 2.7-2.7Z"
        fill="var(--blossom)"
      />
      {/* Destello chico dentro del globo */}
      <path d="M10.4 9c.15.95.6 1.4 1.55 1.55-.95.15-1.4.6-1.55 1.55-.15-.95-.6-1.4-1.55-1.55.95-.15 1.4-.6 1.55-1.55Z" fill="currentColor" />
    </svg>
  );
}
