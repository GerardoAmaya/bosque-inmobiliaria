// Formatos por idioma. El dinero siempre es USD. En español se conserva exactamente el formato
// que el sitio ya usaba (es-SV para moneda, toFixed para medidas, "20 %" con espacio); en inglés,
// en-US ("20%", separador de miles).
import { formatUSD } from '@/lib/inventory';
import type { Locale } from './config';

export interface Format {
  /** Dólares sin centavos: $185,500. */
  usd: (value: number) => string;
  /** Número con `digits` decimales fijos (medidas: 3.40 × 2.10 m, 12.5 m²). */
  dec: (value: number, digits: number) => string;
  /** Número tal cual, con el formato del idioma (8.5, 4.5). */
  num: (value: number) => string;
  /** Porcentaje: es "20 %", en "20%". */
  pct: (value: number) => string;
}

const usdEn = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

export const FORMATS: Record<Locale, Format> = {
  es: {
    usd: formatUSD,
    dec: (v, d) => v.toFixed(d),
    num: (v) => v.toLocaleString('es-SV'),
    pct: (v) => `${v.toLocaleString('es-SV')} %`,
  },
  en: {
    usd: (v) => usdEn.format(v),
    dec: (v, d) => v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }),
    num: (v) => v.toLocaleString('en-US'),
    pct: (v) => `${v.toLocaleString('en-US')}%`,
  },
};
