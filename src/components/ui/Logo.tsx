// Marca Bosque Alto: una casa de techo plano y un ciprés alto que la sobrepasa.
// El árbol va en rosa maquilishuat (la firma de color de la marca); la casa toma el color del texto.

type Tone = 'light' | 'dark';

const BLOSSOM = 'var(--blossom, #eba7bf)';

interface MarkProps {
  size?: number;
  /** Color de la casa y del suelo. Por defecto, el color del texto actual. */
  color?: string;
  /** Color del árbol. */
  accent?: string;
  className?: string;
  title?: string;
}

/** Solo el símbolo (32×32). Legible desde 16 px. */
export function LogoMark({ size = 32, color = 'currentColor', accent = BLOSSOM, className, title }: MarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      {/* Losa del techo en voladizo */}
      <rect x="1.5" y="13.4" width="20" height="2.6" fill={color} />
      {/* Volumen de la casa */}
      <rect x="3.5" y="17.2" width="15.5" height="10.8" fill={color} />
      {/* Ciprés alto */}
      <path d="M21.5 20.5V9.4C21.5 6 23.4 3.3 25 2C26.6 3.3 28.5 6 28.5 9.4V20.5A3.5 3.5 0 0 1 21.5 20.5Z" fill={accent} />
      <rect x="24.1" y="23" width="1.8" height="5" fill={color} />
      {/* Suelo */}
      <rect x="1.5" y="28.6" width="29" height="1.5" fill={color} />
    </svg>
  );
}

interface LogoProps {
  /** light = sobre fondos oscuros (por defecto); dark = sobre papel. */
  tone?: Tone;
  /** Alto del símbolo en px; el logotipo escala con él. */
  size?: number;
  /** Línea descriptiva bajo el nombre (p. ej. "Santa Tecla"). */
  tagline?: string;
  className?: string;
}

/** Símbolo + logotipo "Bosque Alto" en la tipografía display, en minúsculas tipográficas. */
export function Logo({ tone = 'light', size = 30, tagline, className }: LogoProps) {
  const ink = tone === 'light' ? 'var(--mist-100)' : 'var(--ink-950)';
  const sub = tone === 'light' ? 'var(--mist-300)' : 'var(--ink-500)';
  return (
    <span className={`inline-flex items-center ${className ?? ''}`} style={{ gap: size * 0.34, color: ink }}>
      <LogoMark size={size} />
      <span className="flex flex-col leading-none">
        <span className="font-display" style={{ fontSize: size * 0.74, fontWeight: 600, letterSpacing: '-0.015em', lineHeight: 1 }}>
          Bosque Alto
        </span>
        {tagline && (
          <span style={{ fontSize: Math.max(10, size * 0.36), marginTop: size * 0.12, color: sub, fontWeight: 500 }}>{tagline}</span>
        )}
      </span>
    </span>
  );
}
