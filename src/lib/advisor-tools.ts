// Herramientas del Asesor IA. El modelo decide qué consultar; este módulo
// calcula y filtra con datos reales (inventory.ts + finance.ts), nunca el modelo.
// Solo servidor: lo importa el route handler /api/advisor.
import type Anthropic from '@anthropic-ai/sdk';
import { DEFAULT_LOCALE, type Locale } from '@/i18n/config';
import { DICTIONARIES, type Dictionary } from '@/i18n/dictionaries';
import { FORMATS, type Format } from '@/i18n/format';
import {
  AMENITIES,
  MODELS,
  MODEL_ORDER,
  PROJECT,
  UNITS,
  UNIT_BY_ID,
  unitsOfModel,
  type ModelId,
  type Orientation,
  type Unit,
} from './inventory';
import { DEFAULTS, affordability, quote } from './finance';

const modelSummary = (id: ModelId) => {
  const m = MODELS[id];
  return `${m.name} (${m.area} m² construidos, ${m.bedrooms} hab)`;
};

// ── Definiciones para la API ─────────────────────────────────────────────

export const ADVISOR_TOOLS: Anthropic.Beta.BetaTool[] = [
  {
    name: 'search_units',
    description: `Busca casas del inventario real de ${PROJECT.name} con filtros (modelo, precio, habitaciones, orientación del lote, m² de terreno). Úsala siempre antes de recomendar o mencionar casas o lotes concretos. Devuelve una lista compacta (máx. 8).`,
    input_schema: {
      type: 'object',
      properties: {
        maxPrice: { type: 'number', description: 'Precio máximo en USD.' },
        minPrice: { type: 'number', description: 'Precio mínimo en USD.' },
        model: { type: 'string', enum: [...MODEL_ORDER], description: `Modelo de casa: ${MODEL_ORDER.map(modelSummary).join(', ')}.` },
        minBedrooms: { type: 'integer', description: 'Mínimo de habitaciones.' },
        orientation: { type: 'string', enum: ['N', 'E', 'S', 'O'], description: 'Orientación del lote: N = Norte, E = Este, S = Sur, O = Oeste.' },
        minLand: { type: 'number', description: 'Mínimo de m² de terreno del lote.' },
        onlyAvailable: { type: 'boolean', description: 'Solo casas disponibles (por defecto true). false incluye reservadas y vendidas.' },
        sort: { type: 'string', enum: ['price_asc', 'price_desc', 'lot_asc', 'land_desc'], description: 'Orden (por defecto price_asc). land_desc = mayor terreno primero.' },
        limit: { type: 'integer', description: 'Cantidad de resultados, 1–8 (por defecto 6).' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_unit',
    description: `Detalle completo de una casa por su ID o número de lote (p. ej. "C-07", "c7" o "7"; lotes 1–${PROJECT.homes}). Incluye una cotización de referencia con la prima mínima.`,
    input_schema: {
      type: 'object',
      properties: { id: { type: 'string', description: 'ID de la casa ("C-07") o número de lote ("7").' } },
      required: ['id'],
      additionalProperties: false,
    },
  },
  {
    name: 'affordability',
    description:
      'Calcula cuánto puede pagar el cliente según criterios bancarios (cuota máx. 35 % del ingreso menos otras deudas, prima mínima 10 %). Devuelve precio máximo, cuántas casas disponibles le alcanzan y las 3 mejores opciones con su cuota.',
    input_schema: {
      type: 'object',
      properties: {
        monthlyIncome: { type: 'number', description: 'Ingreso mensual bruto del hogar en USD.' },
        otherDebtsMonthly: { type: 'number', description: 'Pagos mensuales de otras deudas en USD (tarjetas, carro, préstamos).' },
        downPayment: { type: 'number', description: 'Prima disponible en USD.' },
        termYears: { type: 'integer', description: 'Plazo en años (5–30, por defecto 25).' },
        annualRate: { type: 'number', description: 'Tasa anual en porcentaje, p. ej. 8.5 (por defecto 8.5).' },
      },
      required: ['monthlyIncome', 'downPayment'],
      additionalProperties: false,
    },
  },
  {
    name: 'mortgage_quote',
    description:
      'Cotización hipotecaria de una casa (por ID o lote) o de un precio: préstamo, cuota capital+interés, seguro, cuota de mantenimiento, total mensual, intereses totales, gastos de cierre e ingreso mínimo requerido.',
    input_schema: {
      type: 'object',
      properties: {
        unitId: { type: 'string', description: 'ID de la casa ("C-07") o número de lote. Usa esto o price.' },
        price: { type: 'number', description: 'Precio en USD si no hay casa específica.' },
        downPayment: { type: 'number', description: 'Prima en USD. Usa esto o downPct.' },
        downPct: { type: 'number', description: 'Prima en porcentaje del precio, p. ej. 10 o 20. Si no hay prima, se usa el 10 % mínimo.' },
        termYears: { type: 'integer', description: 'Plazo en años (5–30, por defecto 25).' },
        annualRate: { type: 'number', description: 'Tasa anual en porcentaje, p. ej. 8.5.' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'compare_units',
    description: 'Compara de 2 a 4 casas lado a lado (modelo, lote, m² construidos y de terreno, orientación, característica del lote, estado, mantenimiento y cuota de referencia con prima mínima).',
    input_schema: {
      type: 'object',
      properties: {
        ids: { type: 'array', items: { type: 'string' }, description: 'IDs de casas ("C-07") o números de lote (máx. 4).' },
      },
      required: ['ids'],
      additionalProperties: false,
    },
  },
  {
    name: 'list_amenities',
    description: 'Datos generales del residencial (nombre, ubicación, número de casas, modelos, entrega) y sus amenidades reales con horario y descripción.',
    input_schema: { type: 'object', properties: {}, additionalProperties: false },
  },
];

// ── Utilidades de validación ─────────────────────────────────────────────

type Input = Record<string, unknown>;

class ToolInputError extends Error {}

function num(input: Input, key: string, opts: { min?: number; max?: number; int?: boolean } = {}): number | undefined {
  const raw = input[key];
  if (raw === undefined || raw === null || raw === '') return undefined;
  const v = typeof raw === 'string' ? Number(raw.replace(/[$,\s]|m²|m2/gi, '')) : raw;
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new ToolInputError(`"${key}" debe ser un número.`);
  if (opts.min !== undefined && v < opts.min) throw new ToolInputError(`"${key}" debe ser ≥ ${opts.min}.`);
  if (opts.max !== undefined && v > opts.max) throw new ToolInputError(`"${key}" debe ser ≤ ${opts.max}.`);
  return opts.int ? Math.round(v) : v;
}

function oneOf<T extends string>(input: Input, key: string, values: readonly T[]): T | undefined {
  const raw = input[key];
  if (raw === undefined || raw === null || raw === '') return undefined;
  if (typeof raw !== 'string' || !values.includes(raw as T)) throw new ToolInputError(`"${key}" debe ser uno de: ${values.join(', ')}.`);
  return raw as T;
}

/** Acepta "olivo", "Olivo", "modelo ceiba"… → ModelId. */
function modelFrom(input: Input): ModelId | undefined {
  const raw = input.model;
  if (raw === undefined || raw === null || raw === '') return undefined;
  const v = typeof raw === 'string' ? raw.trim().toLowerCase().replace(/^modelo\s+/, '') : raw;
  if (typeof v !== 'string' || !MODEL_ORDER.includes(v as ModelId)) {
    throw new ToolInputError(`"model" debe ser uno de: ${MODEL_ORDER.join(', ')}.`);
  }
  return v as ModelId;
}

const ORIENTATION_ALIASES: Record<string, Orientation> = { N: 'N', NORTE: 'N', E: 'E', ESTE: 'E', S: 'S', SUR: 'S', O: 'O', W: 'O', OESTE: 'O' };

function orientationFrom(input: Input): Orientation | undefined {
  const raw = input.orientation;
  if (raw === undefined || raw === null || raw === '') return undefined;
  const v = typeof raw === 'string' ? ORIENTATION_ALIASES[raw.trim().toUpperCase()] : undefined;
  if (!v) throw new ToolInputError('"orientation" debe ser uno de: N, E, S, O.');
  return v;
}

/** Normaliza IDs de casa: "C-07", "c7", "C07", "7", "casa 7", "lote 7" → "C-07". */
export function normalizeUnitId(raw: unknown): string | null {
  const text = typeof raw === 'number' ? String(raw) : raw;
  if (typeof text !== 'string') return null;
  const match = /^(?:CASA|LOTE)?C?-?0*(\d{1,3})$/.exec(text.toUpperCase().replace(/[\s#.]+/g, ''));
  if (!match) return null;
  const id = `C-${match[1].padStart(2, '0')}`;
  return UNIT_BY_ID.has(id) ? id : null;
}

function requireUnit(raw: unknown): Unit {
  const id = normalizeUnitId(raw);
  if (!id) {
    throw new ToolInputError(`La casa "${String(raw)}" no existe. Los IDs válidos son C-01 … C-${String(PROJECT.homes).padStart(2, '0')} (lotes 1–${PROJECT.homes}).`);
  }
  return UNIT_BY_ID.get(id)!;
}

/** Tasa en % (8.5) o fracción (0.085) → fracción. */
function rateFrom(input: Input): number | undefined {
  const r = num(input, 'annualRate', { min: 0, max: 30 });
  if (r === undefined) return undefined;
  return r > 1 ? r / 100 : r;
}

// ── Textos de salida por idioma ──────────────────────────────────────────
// Las claves del JSON son identificadores (iguales en ambos idiomas); los valores con etiquetas
// (estado, orientación, característica, descripciones, amenidades, notas) van en el idioma de la
// conversación para que el modelo los cite tal cual.

const TOOL_TEXT = {
  es: {
    assumptions: (down: string, years: number, rate: string) => `prima ${down}, ${years} años, tasa ${rate}`,
    rate: (r: number) => `${(r * 100).toFixed(2)} %`,
    pct: (v: number) => `${v} %`,
    limitedByDown: `prima (${DEFAULTS.minDownPct * 100} % mínimo)`,
    limitedByIncome: `ingreso (${DEFAULTS.maxDebtRatio * 100} % cuota/ingreso)`,
    noMatches: 'Sin coincidencias. Sugiere relajar filtros (precio, modelo, terreno u orientación) o incluir reservadas.',
    lowDown: (pct: number) => `La prima (${pct} %) es menor al ${DEFAULTS.minDownPct * 100} % mínimo que suelen pedir los bancos.`,
    quoteNote: 'monthlyTotal = capital+interés + seguro aprox. + cuota de mantenimiento del residencial. minIncomeNeeded usa 35 % cuota/ingreso sin incluir mantenimiento.',
  },
  en: {
    assumptions: (down: string, years: number, rate: string) => `${down} down payment, ${years} years, ${rate} rate`,
    rate: (r: number) => `${(r * 100).toFixed(2)}%`,
    pct: (v: number) => `${v}%`,
    limitedByDown: `down payment (${DEFAULTS.minDownPct * 100}% minimum)`,
    limitedByIncome: `income (${DEFAULTS.maxDebtRatio * 100}% payment-to-income)`,
    noMatches: 'No matches. Suggest relaxing the filters (price, model, lot size or orientation) or including reserved homes.',
    lowDown: (pct: number) => `The down payment (${pct}%) is below the ${DEFAULTS.minDownPct * 100}% minimum banks usually require.`,
    quoteNote: 'monthlyTotal = principal+interest + approx. insurance + community HOA fee. minIncomeNeeded uses a 35% payment-to-income ratio, excluding the HOA fee.',
  },
} satisfies Record<Locale, unknown>;

interface Lang {
  t: Dictionary;
  fmt: Format;
  s: (typeof TOOL_TEXT)[Locale];
}
const langOf = (locale: Locale): Lang => ({ t: DICTIONARIES[locale], fmt: FORMATS[locale], s: TOOL_TEXT[locale] });

// ── Formas de salida ─────────────────────────────────────────────────────

function compact(u: Unit, L: Lang) {
  return {
    id: u.id,
    modelo: MODELS[u.model].name,
    lote: u.lot,
    orientacion: L.t.data.orientation[u.orientation],
    caracteristica: L.t.data.feature[u.orientation],
    m2Construidos: u.area,
    m2Terreno: u.land,
    habitaciones: u.bedrooms,
    banos: u.baths,
    precio: u.price,
    precioTexto: L.fmt.usd(u.price),
    estado: L.t.data.status[u.status],
  };
}

function full(u: Unit, L: Lang) {
  return {
    ...compact(u, L),
    parqueos: u.parking,
    cuotaMantenimientoMensual: u.hoaMonthly,
    precioPorM2Construido: Math.round(u.price / u.area),
    descripcionModelo: L.t.data.models[u.model].description,
    entrega: L.t.data.delivery,
  };
}

function refQuote(u: Unit, L: Lang) {
  const q = quote({ price: u.price, downPayment: u.price * DEFAULTS.minDownPct, hoaMonthly: u.hoaMonthly });
  return {
    supuestos: L.s.assumptions(L.s.pct(DEFAULTS.minDownPct * 100), q.termYears, L.s.rate(q.annualRate)),
    prima: Math.round(q.downPayment),
    cuotaTotalMensual: q.monthlyTotal,
    ingresoMinimo: q.minIncomeNeeded,
  };
}

// ── Implementaciones ─────────────────────────────────────────────────────

const SORTS = ['price_asc', 'price_desc', 'lot_asc', 'land_desc'] as const;

function searchUnits(input: Input, L: Lang) {
  const maxPrice = num(input, 'maxPrice', { min: 0 });
  const minPrice = num(input, 'minPrice', { min: 0 });
  const model = modelFrom(input);
  const minBedrooms = num(input, 'minBedrooms', { min: 0, max: 10, int: true });
  const orientation = orientationFrom(input);
  const minLand = num(input, 'minLand', { min: 0, max: 10_000 });
  const onlyAvailable = input.onlyAvailable === false || input.onlyAvailable === 'false' ? false : true;
  const sort = oneOf(input, 'sort', SORTS) ?? 'price_asc';
  const limit = Math.min(8, Math.max(1, num(input, 'limit', { int: true }) ?? 6));

  const matches = (model ? unitsOfModel(model) : [...UNITS]).filter(
    (u) =>
      (!onlyAvailable || u.status === 'available') &&
      (maxPrice === undefined || u.price <= maxPrice) &&
      (minPrice === undefined || u.price >= minPrice) &&
      (minBedrooms === undefined || u.bedrooms >= minBedrooms) &&
      (!orientation || u.orientation === orientation) &&
      (minLand === undefined || u.land >= minLand),
  );
  const [key, dir] = sort.split('_') as ['price' | 'lot' | 'land', 'asc' | 'desc'];
  matches.sort((a, b) => (dir === 'asc' ? 1 : -1) * (a[key] - b[key]) || a.price - b.price || a.lot - b.lot);
  const units = matches.slice(0, limit);
  return {
    result: {
      totalCoincidencias: matches.length,
      mostrando: units.length,
      casas: units.map((u) => compact(u, L)),
      nota: matches.length === 0 ? L.s.noMatches : undefined,
    },
    unitIds: units.map((u) => u.id),
  };
}

function getUnit(input: Input, L: Lang) {
  const u = requireUnit(input.id);
  return { result: { ...full(u, L), cotizacionReferencia: refQuote(u, L) }, unitIds: [u.id] };
}

function runAffordability(input: Input, L: Lang) {
  const monthlyIncome = num(input, 'monthlyIncome', { min: 1, max: 1_000_000 });
  const downPayment = num(input, 'downPayment', { min: 0, max: 10_000_000 });
  if (monthlyIncome === undefined) throw new ToolInputError('Falta "monthlyIncome" (ingreso mensual).');
  if (downPayment === undefined) throw new ToolInputError('Falta "downPayment" (prima disponible).');
  const otherDebtsMonthly = num(input, 'otherDebtsMonthly', { min: 0, max: 1_000_000 }) ?? 0;
  const termYears = num(input, 'termYears', { min: 5, max: 30, int: true });
  const annualRate = rateFrom(input);

  const a = affordability({ monthlyIncome, otherDebtsMonthly, downPayment, termYears, annualRate });
  const fits = UNITS.filter((u) => u.status === 'available' && u.price <= a.maxPrice).sort((x, y) => y.price - x.price);
  const best = fits.slice(0, 3);
  // Si nada alcanza, se muestran las opciones más cercanas y la brecha exacta para llegar.
  const closest = fits.length === 0 ? UNITS.filter((u) => u.status === 'available').sort((x, y) => x.price - y.price).slice(0, 3) : [];
  const at30 = fits.length === 0 && a.termYears < 30 ? affordability({ monthlyIncome, otherDebtsMonthly, downPayment, annualRate, termYears: 30 }) : null;

  return {
    result: {
      supuestos: {
        relacionCuotaIngreso: L.s.pct(a.debtRatio * 100),
        primaMinima: L.s.pct(DEFAULTS.minDownPct * 100),
        tasaAnual: L.s.rate(a.annualRate),
        plazoAnios: a.termYears,
        otrasDeudasMensuales: otherDebtsMonthly,
      },
      cuotaMaxima: a.maxInstallment,
      prestamoMaximo: a.maxLoan,
      precioMaximo: a.maxPrice,
      precioMaximoTexto: L.fmt.usd(a.maxPrice),
      limitadoPor: a.limitedBy === 'downPayment' ? L.s.limitedByDown : L.s.limitedByIncome,
      casasDisponiblesQueAlcanzan: fits.length,
      mejoresOpciones: best.map((u) => {
        const q = quote({ price: u.price, downPayment: Math.min(downPayment, u.price), annualRate: a.annualRate, termYears: a.termYears, hoaMonthly: u.hoaMonthly });
        return { ...compact(u, L), cuotaTotalMensualConTuPrima: q.monthlyTotal, prestamo: q.loan };
      }),
      precioMaximoA30Anios: at30 ? at30.maxPrice : undefined,
      alternativasMasCercanas: closest.length
        ? closest.map((u) => {
            const prima = Math.max(downPayment, u.price * DEFAULTS.minDownPct);
            const q = quote({ price: u.price, downPayment: Math.min(prima, u.price), annualRate: a.annualRate, termYears: a.termYears, hoaMonthly: u.hoaMonthly });
            const ingresoNecesario = Math.round((q.monthlyPrincipalInterest + q.monthlyInsurance + otherDebtsMonthly) / DEFAULTS.maxDebtRatio);
            return {
              ...compact(u, L),
              primaNecesaria: Math.round(prima),
              primaFaltante: Math.max(0, Math.round(u.price * DEFAULTS.minDownPct - downPayment)),
              cuotaTotalMensual: q.monthlyTotal,
              ingresoMensualNecesario: ingresoNecesario,
              ingresoFaltante: Math.max(0, Math.round(ingresoNecesario - monthlyIncome)),
            };
          })
        : undefined,
    },
    unitIds: (best.length ? best : closest).map((u) => u.id),
  };
}

function mortgageQuote(input: Input, L: Lang) {
  let unit: Unit | undefined;
  let price: number | undefined;
  if (input.unitId !== undefined && input.unitId !== null && input.unitId !== '') {
    unit = requireUnit(input.unitId);
    price = unit.price;
  } else {
    price = num(input, 'price', { min: 10_000, max: 20_000_000 });
  }
  if (price === undefined) throw new ToolInputError('Indica "unitId" (casa o lote) o "price".');

  let downPayment = num(input, 'downPayment', { min: 0 });
  if (downPayment === undefined) {
    let pct = num(input, 'downPct', { min: 0, max: 100 });
    if (pct !== undefined && pct <= 1 && pct > 0) pct *= 100; // 0.2 → 20 %
    downPayment = price * ((pct ?? DEFAULTS.minDownPct * 100) / 100);
  }
  if (downPayment > price) throw new ToolInputError('La prima no puede ser mayor que el precio de la casa.');
  const termYears = num(input, 'termYears', { min: 5, max: 30, int: true });
  const annualRate = rateFrom(input);

  const q = quote({ price, downPayment: Math.round(downPayment), termYears, annualRate, hoaMonthly: unit?.hoaMonthly });
  return {
    result: {
      casa: unit ? compact(unit, L) : undefined,
      ...q,
      tasaAnualTexto: L.s.rate(q.annualRate),
      advertencia:
        q.downPct < DEFAULTS.minDownPct * 100
          ? L.s.lowDown(q.downPct)
          : undefined,
      nota: L.s.quoteNote,
    },
    unitIds: unit ? [unit.id] : [],
  };
}

function compareUnits(input: Input, L: Lang) {
  if (!Array.isArray(input.ids) || input.ids.length === 0) throw new ToolInputError('"ids" debe ser una lista de 1 a 4 casas (IDs o lotes).');
  if (input.ids.length > 4) throw new ToolInputError('Máximo 4 casas por comparación.');
  const units = [...new Set(input.ids.map((id) => requireUnit(id).id))].map((id) => UNIT_BY_ID.get(id)!);
  return {
    result: { casas: units.map((u) => ({ ...full(u, L), cotizacionReferencia: refQuote(u, L) })) },
    unitIds: units.map((u) => u.id),
  };
}

function listAmenities(_input: Input, L: Lang) {
  return {
    result: {
      proyecto: {
        nombre: PROJECT.name,
        ubicacion: PROJECT.location,
        casas: PROJECT.homes,
        entrega: L.t.data.delivery,
        modelos: MODEL_ORDER.map((id) => {
          const m = MODELS[id];
          const homes = unitsOfModel(id);
          const desde = Math.min(...homes.map((u) => u.price));
          return {
            id,
            nombre: m.name,
            lema: L.t.data.models[id].tagline,
            m2Construidos: m.area,
            m2TerrenoDesde: Math.min(...homes.map((u) => u.land)),
            habitaciones: m.bedrooms,
            banos: m.baths,
            parqueos: m.parking,
            precioDesde: desde,
            precioDesdeTexto: L.fmt.usd(desde),
            casasEnElProyecto: homes.length,
            casasDisponibles: homes.filter((u) => u.status === 'available').length,
          };
        }),
      },
      amenidades: AMENITIES.map((a) => {
        const x = L.t.data.amenities[a.id as keyof Dictionary['data']['amenities']] ?? a;
        return { id: a.id, nombre: x.name, horario: x.hours, descripcion: x.description };
      }),
    },
    unitIds: [] as string[],
  };
}

// ── Despachador ──────────────────────────────────────────────────────────

export interface ToolOutcome {
  /** JSON para el tool_result. */
  content: string;
  isError: boolean;
  /** Casas que la UI debe mostrar como tarjetas. */
  unitIds: string[];
}

const HANDLERS: Record<string, (input: Input, L: Lang) => { result: unknown; unitIds: string[] }> = {
  search_units: searchUnits,
  get_unit: getUnit,
  affordability: runAffordability,
  mortgage_quote: mortgageQuote,
  compare_units: compareUnits,
  list_amenities: listAmenities,
};

/** `locale`: idioma de la conversación (las etiquetas de la salida van en ese idioma). */
export function executeTool(name: string, input: unknown, locale: Locale = DEFAULT_LOCALE): ToolOutcome {
  const handler = HANDLERS[name];
  if (!handler) return { content: JSON.stringify({ error: `Herramienta desconocida: ${name}` }), isError: true, unitIds: [] };
  const args: Input = input && typeof input === 'object' && !Array.isArray(input) ? (input as Input) : {};
  try {
    const { result, unitIds } = handler(args, langOf(locale));
    return { content: JSON.stringify(result), isError: false, unitIds };
  } catch (err) {
    const message = err instanceof ToolInputError ? err.message : 'Error interno al ejecutar la herramienta.';
    if (!(err instanceof ToolInputError)) console.error(`[advisor] tool ${name} failed`, err);
    return { content: JSON.stringify({ error: message }), isError: true, unitIds: [] };
  }
}
