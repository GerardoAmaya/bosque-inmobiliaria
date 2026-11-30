'use client';
// Sección Financiamiento: calculadora (finance.ts). La cuota mensual es la protagonista: un
// odómetro cuyos rodillos giran al mover los controles. Debajo, de qué se compone, el ingreso
// necesario y qué modelos calzan con tu ingreso. Sin tarjetas: solo filetes y tipografía.
import { useId, useMemo, useState } from 'react';
import { affordability, DEFAULTS, quote } from '@/lib/finance';
import { useI18n } from '@/i18n/client';
import { MODEL_ORDER, MODELS, type ModelId, unitsOfModel } from '@/lib/inventory';
import { useExperience } from '@/lib/store';
import { clickPoint } from './point';
import { AnimatedUSD, Eyebrow, Magnetic, Odometer, Reveal, SplitText } from './primitives';

const FROM: Record<ModelId, { price: number; hoa: number }> = Object.fromEntries(
  MODEL_ORDER.map((id) => {
    const units = unitsOfModel(id);
    const av = units.filter((u) => u.status === 'available');
    const pick = (av.length ? av : units).reduce((a, b) => (b.price < a.price ? b : a));
    return [id, { price: pick.price, hoa: pick.hoaMonthly }];
  }),
) as Record<ModelId, { price: number; hoa: number }>;

function Slider({ label, value, min, max, step, onChange, format }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; format: (v: number) => string }) {
  const id = useId();
  const fill = ((value - min) / (max - min)) * 100;
  return (
    <div className="calc-field">
      <div className="calc-field__top">
        <label htmlFor={id}>{label}</label>
        <output htmlFor={id} className="font-display">
          {format(value)}
        </output>
      </div>
      <input
        id={id}
        type="range"
        className="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={format(value)}
        style={{ ['--fill' as string]: `${fill}%` }}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

export function Finance() {
  const setAdvisorOpen = useExperience((s) => s.setAdvisorOpen);
  const openModel = useExperience((s) => s.openModel);
  const [model, setModel] = useState<ModelId | null>('ceiba');
  const [price, setPrice] = useState(FROM.ceiba.price);
  const [downPct, setDownPct] = useState(20);
  const [term, setTerm] = useState(DEFAULTS.termYears);
  const [income, setIncome] = useState(3200);
  const { t, fmt } = useI18n();
  const tf = t.finance;
  const formatUSD = fmt.usd;

  const hoa = model ? FROM[model].hoa : FROM[MODEL_ORDER.reduce((a, b) => (Math.abs(FROM[b].price - price) < Math.abs(FROM[a].price - price) ? b : a))].hoa;
  const down = Math.round((price * downPct) / 100);
  const q = useMemo(() => quote({ price, downPayment: down, termYears: term, hoaMonthly: hoa }), [price, down, term, hoa]);
  const a = useMemo(() => affordability({ monthlyIncome: income, downPayment: down, termYears: term }), [income, down, term]);
  const fits = income >= q.minIncomeNeeded;
  const fitting = useMemo(
    () =>
      MODEL_ORDER.map((id) => {
        const p = FROM[id].price;
        const need = quote({ price: p, downPayment: (p * downPct) / 100, termYears: term }).minIncomeNeeded;
        return { id, ok: income >= need, need };
      }),
    [downPct, term, income],
  );
  const parts = [
    { k: tf.parts.pi, v: q.monthlyPrincipalInterest, c: 'is-a' },
    { k: tf.parts.insurance, v: q.monthlyInsurance, c: 'is-b' },
    { k: tf.parts.hoa, v: q.hoaMonthly, c: 'is-c' },
  ];

  return (
    <section id="financiamiento" className="fin section" aria-labelledby="fin-title">
      <div className="wrap">
        <div className="fin__head">
          <div>
            <Eyebrow n="05">{tf.eyebrow}</Eyebrow>
            <SplitText id="fin-title" className="font-display fin__title" lines={[{ text: tf.title[0] }, { text: tf.title[1], em: true }]} />
          </div>
          <Reveal delay={0.1}>
            <p className="fin__lead">
              {tf.lead(fmt.pct(DEFAULTS.annualRate * 100), fmt.pct(DEFAULTS.minDownPct * 100), fmt.pct(DEFAULTS.maxDebtRatio * 100))}
            </p>
          </Reveal>
        </div>

        <div className="fin__grid">
          <Reveal className="fin__result">
            <p className="fin__k">{tf.monthly}</p>
            <p className="fin__big font-display" aria-live="polite">
              <Odometer text={formatUSD(q.monthlyTotal)} />
              <span className="fin__per">{tf.perMonth}</span>
            </p>
            <div className="calc-bar" aria-hidden>
              {parts.map((p) => (
                <span key={p.k} className={p.c} style={{ flexGrow: Math.max(p.v, 0.0001) }} />
              ))}
            </div>
            <ul className="fin__parts">
              {parts.map((p) => (
                <li key={p.k}>
                  <i className={p.c} aria-hidden />
                  {p.k} <b>{formatUSD(p.v)}</b>
                </li>
              ))}
              <li className="fin__loan">
                {tf.loan} <b>{formatUSD(q.loan)}</b>
              </li>
            </ul>

            <div className={`verdict ${fits ? 'is-ok' : 'is-no'}`} aria-live="polite">
              <p className="verdict__line">
                <span>{tf.minIncome}</span>
                <b className="font-display">
                  <AnimatedUSD value={q.minIncomeNeeded} />
                </b>
              </p>
              <p className="verdict__msg">
                {fits
                  ? tf.fits(formatUSD(a.maxPrice))
                  : a.limitedBy === 'downPayment'
                    ? tf.byDown(formatUSD(a.maxPrice))
                    : tf.byIncome(formatUSD(a.maxPrice))}
              </p>
              <ul className="verdict__fit" aria-label={tf.fitLabel}>
                {fitting.map((f) => (
                  <li key={f.id} className={f.ok ? 'is-ok' : ''}>
                    <span className="verdict__mark" aria-hidden>
                      {f.ok ? '✓' : '–'}
                    </span>
                    {MODELS[f.id].name}
                    <span className="verdict__need">{f.ok ? tf.qualifies : tf.requires(formatUSD(f.need))}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="fin__actions">
              <Magnetic>
                <button type="button" className="btn btn-primary btn-lg" onClick={() => setAdvisorOpen(true)}>
                  {tf.advisor}
                </button>
              </Magnetic>
              {model && (
                <button type="button" className="quiet-link" onClick={(e) => openModel(model, clickPoint(e))}>
                  {tf.see3d(MODELS[model].name)}
                </button>
              )}
            </div>
          </Reveal>

          <Reveal className="calc" delay={0.1}>
            <fieldset className="calc-models">
              <legend>{tf.model}</legend>
              <div className="calc-models__row">
                {MODEL_ORDER.map((id) => (
                  <button
                    key={id}
                    type="button"
                    className="font-display"
                    aria-pressed={model === id}
                    onClick={() => {
                      setModel(id);
                      setPrice(FROM[id].price);
                    }}
                  >
                    {MODELS[id].name}
                  </button>
                ))}
              </div>
            </fieldset>
            <Slider
              label={tf.price}
              value={price}
              min={60000}
              max={700000}
              step={500}
              format={formatUSD}
              onChange={(v) => {
                setPrice(v);
                setModel(null);
              }}
            />
            <Slider label={tf.down(formatUSD(down))} value={downPct} min={DEFAULTS.minDownPct * 100} max={50} step={1} format={fmt.pct} onChange={setDownPct} />
            <Slider label={tf.term} value={term} min={5} max={30} step={1} format={tf.years} onChange={setTerm} />
            <Slider label={tf.income} value={income} min={600} max={20000} step={50} format={formatUSD} onChange={setIncome} />
            <p className="calc__fine">
              {tf.fine(formatUSD(q.closingCosts))}
            </p>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
