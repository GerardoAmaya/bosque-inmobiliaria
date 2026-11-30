// Cálculos hipotecarios deterministas. El asesor IA los usa como herramientas
// para no inventar números: el modelo explica, el código calcula.

export const DEFAULTS = {
  /** Tasa anual de referencia (vivienda, El Salvador / región). */
  annualRate: 0.085,
  termYears: 25,
  /** Relación cuota / ingreso que suelen aceptar los bancos. */
  maxDebtRatio: 0.35,
  /** Prima mínima habitual. */
  minDownPct: 0.1,
  /** Seguro de vida + daños, aproximado, como % anual del préstamo. */
  insuranceAnnualPct: 0.0045,
  closingCostsPct: 0.03,
};

export interface QuoteInput {
  price: number;
  downPayment: number;
  annualRate?: number;
  termYears?: number;
  hoaMonthly?: number;
}

export interface Quote {
  price: number;
  downPayment: number;
  downPct: number;
  loan: number;
  annualRate: number;
  termYears: number;
  monthlyPrincipalInterest: number;
  monthlyInsurance: number;
  hoaMonthly: number;
  monthlyTotal: number;
  totalInterest: number;
  closingCosts: number;
  minIncomeNeeded: number;
}

/** Cuota fija mensual (sistema francés). */
export function monthlyPayment(loan: number, annualRate: number, termYears: number) {
  const r = annualRate / 12;
  const n = termYears * 12;
  if (loan <= 0) return 0;
  if (r === 0) return loan / n;
  return (loan * r) / (1 - (1 + r) ** -n);
}

/** Préstamo máximo que se paga con una cuota dada. */
export function loanFromPayment(payment: number, annualRate: number, termYears: number) {
  const r = annualRate / 12;
  const n = termYears * 12;
  if (payment <= 0) return 0;
  if (r === 0) return payment * n;
  return (payment * (1 - (1 + r) ** -n)) / r;
}

const r2 = (v: number) => Math.round(v * 100) / 100;

export function quote(input: QuoteInput): Quote {
  const annualRate = input.annualRate ?? DEFAULTS.annualRate;
  const termYears = input.termYears ?? DEFAULTS.termYears;
  const loan = Math.max(0, input.price - input.downPayment);
  const pi = monthlyPayment(loan, annualRate, termYears);
  const insurance = (loan * DEFAULTS.insuranceAnnualPct) / 12;
  const hoa = input.hoaMonthly ?? 0;
  const total = pi + insurance + hoa;
  return {
    price: input.price,
    downPayment: input.downPayment,
    downPct: r2((input.downPayment / input.price) * 100),
    loan: r2(loan),
    annualRate,
    termYears,
    monthlyPrincipalInterest: r2(pi),
    monthlyInsurance: r2(insurance),
    hoaMonthly: hoa,
    monthlyTotal: r2(total),
    totalInterest: r2(pi * termYears * 12 - loan),
    closingCosts: r2(input.price * DEFAULTS.closingCostsPct),
    minIncomeNeeded: r2((pi + insurance) / DEFAULTS.maxDebtRatio),
  };
}

export interface AffordabilityInput {
  monthlyIncome: number;
  otherDebtsMonthly?: number;
  downPayment: number;
  annualRate?: number;
  termYears?: number;
}

export function affordability(input: AffordabilityInput) {
  const annualRate = input.annualRate ?? DEFAULTS.annualRate;
  const termYears = input.termYears ?? DEFAULTS.termYears;
  const maxInstallment = Math.max(0, input.monthlyIncome * DEFAULTS.maxDebtRatio - (input.otherDebtsMonthly ?? 0));
  // Parte de la cuota se va al seguro: se descuenta antes de calcular el préstamo.
  const factor = 1 + (DEFAULTS.insuranceAnnualPct / 12) / (monthlyPayment(1, annualRate, termYears) || 1);
  const maxLoan = loanFromPayment(maxInstallment / factor, annualRate, termYears);
  const byLoan = maxLoan + input.downPayment;
  // El banco además exige la prima mínima: el precio no puede superar prima / 10 %.
  const byDown = input.downPayment / DEFAULTS.minDownPct;
  return {
    maxInstallment: r2(maxInstallment),
    maxLoan: r2(maxLoan),
    maxPrice: r2(Math.min(byLoan, byDown)),
    limitedBy: byDown < byLoan ? ('downPayment' as const) : ('income' as const),
    annualRate,
    termYears,
    debtRatio: DEFAULTS.maxDebtRatio,
  };
}
