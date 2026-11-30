'use client';
// Sección Contacto: cierre + agendar visita. El título entra letra por letra y el formulario usa
// campos de línea (sin cajas). Es una demo: no envía datos y lo dice con claridad al enviar,
// con un atajo al asesor IA.
import { AnimatePresence, motion } from 'motion/react';
import { type FormEvent, useRef, useState } from 'react';
import { useI18n } from '@/i18n/client';
import { MODEL_ORDER, MODELS } from '@/lib/inventory';
import { useExperience } from '@/lib/store';
import { Icon } from './icons';
import { useLanding } from './landing-store';
import { EASE, Magnetic, Reveal, SplitText } from './primitives';

// Se guarda solo qué campo falló; el texto sale del diccionario (cambia con el idioma).
type Errors = Partial<Record<'name' | 'phone' | 'email' | 'date', true>>;
const SLOTS = ['morning', 'midday', 'afternoon'] as const;

export function Contact() {
  const setAdvisorOpen = useExperience((s) => s.setAdvisorOpen);
  const visitModel = useLanding((s) => s.visitModel);
  const setVisitModel = useLanding((s) => s.setVisitModel);
  const [errors, setErrors] = useState<Errors>({});
  const [sent, setSent] = useState<string | null>(null);
  const successRef = useRef<HTMLDivElement>(null);
  const { t } = useI18n();
  const tc = t.contact;

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const name = String(f.get('name') ?? '').trim();
    const phone = String(f.get('phone') ?? '').replace(/[^\d+]/g, '');
    const email = String(f.get('email') ?? '').trim();
    const date = String(f.get('date') ?? '');
    const next: Errors = {};
    if (name.length < 2) next.name = true;
    if (phone.replace('+', '').length < 8) next.phone = true;
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) next.email = true;
    if (date) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      if (new Date(`${date}T00:00:00`) < today) next.date = true;
    }
    setErrors(next);
    if (Object.keys(next).length) {
      const first = e.currentTarget.querySelector<HTMLElement>(`[name="${Object.keys(next)[0]}"]`);
      first?.focus();
      return;
    }
    setSent(name.split(' ')[0]);
    window.setTimeout(() => successRef.current?.focus(), 450);
  };

  const field = (name: keyof Errors) => ({ name, 'aria-invalid': !!errors[name], 'aria-describedby': errors[name] ? `err-${name}` : undefined });

  return (
    <section id="contacto" className="cta section" aria-labelledby="cta-title">
      <div className="wrap cta__grid">
        <div className="cta__intro">
          <p className="cta__kicker">{tc.kicker}</p>
          <SplitText id="cta-title" className="font-display cta__title" lines={[{ text: tc.title[0] }, { text: tc.title[1] }, { text: tc.title[2], em: true }]} />
          <Reveal delay={0.15}>
            <p className="cta__lead">{tc.lead}</p>
          </Reveal>
          <Reveal delay={0.2}>
            <ul className="cta__facts">
              <li>
                <Icon name="pin" /> {tc.address}
              </li>
              <li>
                <Icon name="clock" /> {tc.hours}
              </li>
            </ul>
          </Reveal>
        </div>

        <Reveal className="cta__form" delay={0.1}>
          <AnimatePresence mode="wait" initial={false}>
            {sent === null ? (
              <motion.form key="form" className="form" noValidate onSubmit={submit} exit={{ opacity: 0, y: -12 }} transition={{ duration: 0.35 }}>
                <div className="form__row">
                  <label className="form__field">
                    <input type="text" autoComplete="name" required placeholder=" " {...field('name')} />
                    <span>{tc.name}</span>
                    {errors.name && <em id="err-name">{tc.errors.name}</em>}
                  </label>
                  <label className="form__field">
                    <input type="tel" autoComplete="tel" inputMode="tel" required placeholder=" " {...field('phone')} />
                    <span>{tc.phone}</span>
                    {errors.phone && <em id="err-phone">{tc.errors.phone}</em>}
                  </label>
                </div>
                <label className="form__field">
                  <input type="email" autoComplete="email" placeholder=" " {...field('email')} />
                  <span>{tc.email}</span>
                  {errors.email && <em id="err-email">{tc.errors.email}</em>}
                </label>
                <div className="form__row">
                  <label className="form__field is-filled">
                    <select name="model" value={visitModel} onChange={(e) => setVisitModel(e.target.value as typeof visitModel)}>
                      <option value="">{tc.unsure}</option>
                      {MODEL_ORDER.map((id) => (
                        <option key={id} value={id}>
                          {tc.modelOption(MODELS[id].name, MODELS[id].area)}
                        </option>
                      ))}
                    </select>
                    <span>{tc.modelField}</span>
                  </label>
                  <label className="form__field is-filled">
                    <input type="date" {...field('date')} />
                    <span>{tc.date}</span>
                    {errors.date && <em id="err-date">{tc.errors.date}</em>}
                  </label>
                </div>
                <fieldset className="form__slots">
                  <legend>{tc.slots}</legend>
                  <div className="form__slot-row">
                    {SLOTS.map((h, i) => (
                      <label key={h} className="slot">
                        <input type="radio" name="slot" value={h} defaultChecked={i === 0} />
                        <span>{tc.slot[h]}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div className="form__end">
                  <Magnetic>
                    <button type="submit" className="btn btn-primary btn-lg">
                      {tc.submit}
                    </button>
                  </Magnetic>
                  <p className="form__fine">{tc.fine}</p>
                </div>
              </motion.form>
            ) : (
              <motion.div key="ok" ref={successRef} tabIndex={-1} className="form-ok" role="status" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: EASE }}>
                <span className="form-ok__icon">
                  <Icon name="check" draw />
                </span>
                <p className="form-ok__title font-display">{tc.thanks(sent)}</p>
                <p className="form-ok__msg">
                  <strong>{tc.demoStrong}</strong> {tc.demo}
                </p>
                <p className="form-ok__msg">{tc.meanwhile}</p>
                <div className="form-ok__actions">
                  <button type="button" className="btn btn-primary" onClick={() => setAdvisorOpen(true)}>
                    {tc.advisor}
                  </button>
                  <button
                    type="button"
                    className="quiet-link"
                    onClick={() => {
                      setSent(null);
                      setErrors({});
                    }}
                  >
                    {tc.again}
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </Reveal>
      </div>
    </section>
  );
}
