'use client';
// Asesor IA: lanzador flotante + panel de chat con streaming SSE desde /api/advisor.
// Muestra tarjetas de casas recomendadas que abren su modelo en 3D por el portal.
import { Fragment, useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useExperience } from '@/lib/store';
import { useI18n } from '@/i18n/client';
import { MODELS, UNIT_BY_ID } from '@/lib/inventory';
import { LogoMark } from '@/components/ui/Logo';
import styles from './Advisor.module.css';

type ErrorCode = 'unavailable' | 'rate_limited' | 'invalid' | 'network';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  units: string[];
  streaming?: boolean;
  stopped?: boolean;
  error?: ErrorCode;
}

const MAX_HISTORY = 30;
const MAX_CHARS = 4000;

let seq = 0;
const uid = () => `m${Date.now().toString(36)}${(seq++).toString(36)}`;

/** Historial válido para la API: sin errores/vacíos, alternando roles y empezando por el usuario. */
function toApiHistory(messages: Message[]) {
  const out: { role: 'user' | 'assistant'; content: string }[] = [];
  for (const m of messages) {
    const content = m.content.trim();
    if (!content) continue;
    const prev = out[out.length - 1];
    if (prev && prev.role === m.role) prev.content = `${prev.content}\n\n${content}`.slice(-MAX_CHARS);
    else out.push({ role: m.role, content: content.slice(0, MAX_CHARS) });
  }
  while (out.length && out[0].role !== 'user') out.shift();
  let trimmed = out.slice(-MAX_HISTORY);
  if (trimmed[0]?.role === 'assistant') trimmed = trimmed.slice(1);
  return trimmed;
}

// ── Markdown mínimo y seguro (negritas, cursivas, listas, saltos) ──────────

function renderInline(text: string, keyBase: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\*[^*\s][^*]*\*)/g;
  let last = 0;
  let i = 0;
  for (const match of text.matchAll(re)) {
    const start = match.index ?? 0;
    if (start > last) nodes.push(text.slice(last, start));
    const tok = match[0];
    const k = `${keyBase}-${i++}`;
    if (tok.startsWith('**') || tok.startsWith('__')) nodes.push(<strong key={k}>{tok.slice(2, -2)}</strong>);
    else if (tok.startsWith('`')) nodes.push(<code key={k}>{tok.slice(1, -1)}</code>);
    else nodes.push(<em key={k}>{tok.slice(1, -1)}</em>);
    last = start + tok.length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

function withBreaks(lines: string[], keyBase: string): ReactNode[] {
  return lines.map((line, i) => (
    <Fragment key={`${keyBase}-${i}`}>
      {i > 0 && <br />}
      {renderInline(line, `${keyBase}-${i}`)}
    </Fragment>
  ));
}

function Markdown({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  const lines = text.replace(/\r/g, '').split('\n');
  let para: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;

  const flushPara = () => {
    if (para.length) blocks.push(<p key={`p${blocks.length}`}>{withBreaks(para, `p${blocks.length}`)}</p>);
    para = [];
  };
  const flushList = () => {
    if (!list) return;
    const k = `l${blocks.length}`;
    const items = list.items.map((it, i) => <li key={`${k}-${i}`}>{renderInline(it, `${k}-${i}`)}</li>);
    blocks.push(list.ordered ? <ol key={k}>{items}</ol> : <ul key={k}>{items}</ul>);
    list = null;
  };

  for (const raw of lines) {
    const line = raw.trimEnd();
    const bullet = /^\s*[-*•]\s+(.*)$/.exec(line);
    const ordered = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    const heading = /^\s*#{1,6}\s+(.*)$/.exec(line);
    if (!line.trim()) {
      flushPara();
      flushList();
    } else if (bullet || ordered) {
      flushPara();
      const isOrdered = !bullet;
      if (list && list.ordered !== isOrdered) flushList();
      if (!list) list = { ordered: isOrdered, items: [] };
      list.items.push((bullet ?? ordered)![1]);
    } else if (heading) {
      flushPara();
      flushList();
      const k = `h${blocks.length}`;
      blocks.push(
        <strong key={k} className={styles.heading}>
          {renderInline(heading[1].replace(/\*\*/g, ''), k)}
        </strong>,
      );
    } else if (list && /^\s{2,}\S/.test(raw)) {
      list.items[list.items.length - 1] += ` ${line.trim()}`;
    } else {
      flushList();
      para.push(line);
    }
  }
  flushPara();
  flushList();
  return <>{blocks}</>;
}

// ── Iconos ────────────────────────────────────────────────────────────────

const Icon = {
  close: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  ),
  reset: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5" />
    </svg>
  ),
  send: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 19V5M5 12l7-7 7 7" />
    </svg>
  ),
  stop: (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <rect x="6" y="6" width="12" height="12" rx="2" />
    </svg>
  ),
};

// ── Tarjeta de casa ─────────────────────────────────────────────────────

function UnitCard({ id, busy, onView, onQuote }: { id: string; busy: boolean; onView: (id: string, at: { x: number; y: number }) => void; onQuote: (id: string) => void }) {
  const { t, fmt } = useI18n();
  const tc = t.advisor.card;
  const unit = UNIT_BY_ID.get(id);
  if (!unit) return null;
  const model = MODELS[unit.model];
  const label = tc.title(unit.id, model.name);
  return (
    <article className={styles.card} aria-label={label}>
      <div className={styles.cardTop}>
        <span className={`font-display ${styles.cardId}`}>{label}</span>
        <span className={styles.cardStatus}>
          <span className="status-dot" data-status={unit.status} aria-hidden="true" />
          {t.data.status[unit.status]}
        </span>
      </div>
      <div className={styles.cardMeta}>
        {tc.meta(unit.area, unit.land, unit.bedrooms)}
        <br />
        {t.data.feature[unit.orientation]}
      </div>
      <div className={styles.cardPrice}>{fmt.usd(unit.price)}</div>
      <div className={styles.cardActions}>
        <button
          type="button"
          className="btn btn-primary"
          // Las vendidas no se abren en 3D (misma regla que openUnit en el store).
          disabled={unit.status === 'sold'}
          title={unit.status === 'sold' ? tc.sold : undefined}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            onView(unit.id, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
          }}
          aria-label={tc.viewAria(unit.id)}
        >
          {tc.view}
        </button>
        <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => onQuote(unit.id)} aria-label={tc.quoteAria(unit.id)}>
          {tc.quote}
        </button>
      </div>
    </article>
  );
}

// ── Componente principal ──────────────────────────────────────────────────

export function Advisor() {
  const open = useExperience((s) => s.advisorOpen);
  const setOpen = useExperience((s) => s.setAdvisorOpen);
  const openUnit = useExperience((s) => s.openUnit);
  const { locale, t } = useI18n();
  const ta = t.advisor;

  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const stickRef = useRef(true);
  const wasOpen = useRef(false);
  const titleId = useId();

  const patch = useCallback((id: string, fn: (m: Message) => Message) => {
    setMessages((list) => list.map((m) => (m.id === id ? fn(m) : m)));
  }, []);

  const send = useCallback(
    async (text: string, base?: Message[]) => {
      const content = text.trim().slice(0, MAX_CHARS);
      if (!content || abortRef.current) return;

      const user: Message = { id: uid(), role: 'user', content, units: [] };
      const reply: Message = { id: uid(), role: 'assistant', content: '', units: [], streaming: true };
      const history = toApiHistory([...(base ?? messages).filter((m) => !m.error), user]);
      setMessages((list) => [...list, user, reply]);
      setInput('');
      setBusy(true);
      stickRef.current = true;

      const controller = new AbortController();
      abortRef.current = controller;
      const { unitId, space } = useExperience.getState();
      let failed: ErrorCode | undefined;

      try {
        const res = await fetch('/api/advisor', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
          body: JSON.stringify({ messages: history, context: { unitId, model: space }, locale }),
          signal: controller.signal,
        });
        const isSse = (res.headers.get('content-type') ?? '').includes('text/event-stream');
        if (!res.body || !isSse) {
          failed = res.status === 429 ? 'rate_limited' : res.status >= 500 ? 'unavailable' : res.ok ? 'unavailable' : 'invalid';
        } else {
          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';
          let finished = false;
          const handle = (event: string, data: string) => {
            let payload: Record<string, unknown> = {};
            try {
              payload = JSON.parse(data);
            } catch {
              return;
            }
            if (event === 'text' && typeof payload.delta === 'string') {
              const delta = payload.delta;
              patch(reply.id, (m) => ({ ...m, content: m.content + delta }));
            } else if (event === 'units' && Array.isArray(payload.ids)) {
              const ids = payload.ids.filter((x): x is string => typeof x === 'string' && UNIT_BY_ID.has(x));
              patch(reply.id, (m) => ({ ...m, units: [...new Set([...m.units, ...ids])].slice(0, 8) }));
            } else if (event === 'error') {
              const code = payload.code;
              failed = code === 'rate_limited' || code === 'invalid' || code === 'unavailable' ? code : 'unavailable';
              finished = true;
            } else if (event === 'done') {
              finished = true;
            }
          };
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            let sep: number;
            while ((sep = buffer.indexOf('\n\n')) !== -1) {
              const chunk = buffer.slice(0, sep);
              buffer = buffer.slice(sep + 2);
              let event = 'message';
              const data: string[] = [];
              for (const line of chunk.split('\n')) {
                if (line.startsWith('event:')) event = line.slice(6).trim();
                else if (line.startsWith('data:')) data.push(line.slice(5).trimStart());
              }
              if (data.length) handle(event, data.join('\n'));
            }
          }
          if (!finished && !failed) failed = 'network';
        }
      } catch {
        if (!controller.signal.aborted) failed = 'network';
      } finally {
        const stopped = controller.signal.aborted;
        abortRef.current = null;
        setBusy(false);
        patch(reply.id, (m) => ({
          ...m,
          streaming: false,
          stopped: stopped && !failed,
          // Un error sin texto deja la burbuja de error; con texto parcial se conserva lo recibido.
          error: failed,
        }));
      }
    },
    [messages, patch, locale],
  );

  const stop = useCallback(() => abortRef.current?.abort(), []);

  const retry = useCallback(
    (assistantId: string) => {
      if (abortRef.current) return;
      const idx = messages.findIndex((m) => m.id === assistantId);
      const userMsg = idx > 0 ? messages[idx - 1] : undefined;
      if (!userMsg || userMsg.role !== 'user') return;
      // Quita el par fallido y lo reenvía con el historial previo.
      const base = messages.filter((m) => m.id !== assistantId && m.id !== userMsg.id);
      setMessages(base);
      void send(userMsg.content, base);
    },
    [messages, send],
  );

  const reset = useCallback(() => {
    abortRef.current?.abort();
    setMessages([]);
    inputRef.current?.focus();
  }, []);

  const viewUnit = useCallback(
    (id: string, at: { x: number; y: number }) => {
      setOpen(false);
      openUnit(id, at);
    },
    [openUnit, setOpen],
  );
  const quoteUnit = useCallback((id: string) => void send(ta.card.quoteMessage(id)), [send, ta]);

  // Autoscroll mientras el usuario está cerca del final.
  useEffect(() => {
    const el = logRef.current;
    if (el && stickRef.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  // Foco al abrir / devolver foco al lanzador al cerrar.
  useEffect(() => {
    if (open) {
      const t = window.setTimeout(() => inputRef.current?.focus(), 60);
      wasOpen.current = true;
      return () => window.clearTimeout(t);
    }
    if (wasOpen.current) {
      wasOpen.current = false;
      launcherRef.current?.focus();
    }
  }, [open]);

  // Esc cierra el panel.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  // Cancela peticiones al desmontar.
  useEffect(() => () => abortRef.current?.abort(), []);

  // Textarea autoajustable.
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [input, open]);

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (!busy) void send(input);
    }
  };

  if (!open) {
    return (
      <button ref={launcherRef} type="button" className={styles.launcher} onClick={() => setOpen(true)} aria-haspopup="dialog" aria-expanded={false}>
        <span className={styles.ring} aria-hidden="true">
          <LogoMark size={22} />
        </span>
        {ta.launcher}
      </button>
    );
  }

  const lastId = messages[messages.length - 1]?.id;

  return (
    <section className={`glass ${styles.panel}`} role="dialog" aria-modal="false" aria-labelledby={titleId}>
      <header className={styles.header}>
        <span className={`${styles.ring} ${styles.ringSmall}`} aria-hidden="true">
          <LogoMark size={20} />
        </span>
        <div className={styles.headerText}>
          <span className="eyebrow">{ta.eyebrow}</span>
          <h2 id={titleId} className={`font-display ${styles.title}`}>
            {ta.title}
          </h2>
        </div>
        <button type="button" className={styles.iconBtn} onClick={reset} disabled={messages.length === 0} aria-label={ta.reset} title={ta.reset}>
          {Icon.reset}
        </button>
        <button type="button" className={styles.iconBtn} onClick={() => setOpen(false)} aria-label={ta.close} title={ta.closeTitle}>
          {Icon.close}
        </button>
      </header>

      <div
        ref={logRef}
        className={styles.log}
        role="log"
        aria-label={ta.log}
        aria-live="polite"
        aria-relevant="additions"
        aria-busy={busy}
        onScroll={(e) => {
          const el = e.currentTarget;
          stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
      >
        {messages.length === 0 && (
          <div className={styles.welcome}>
            <h3 className={`font-display ${styles.welcomeTitle}`}>
              {ta.welcome.before}
              <em>{ta.welcome.em}</em>
              {ta.welcome.after}
            </h3>
            <p className={styles.muted}>
              {ta.welcomeLead}
            </p>
            <div className={styles.chips}>
              {ta.starters.map((s) => (
                <button key={s} type="button" className={styles.chip} onClick={() => void send(s)}>
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m) => (
          <div key={m.id} className={styles.msg}>
            {m.role === 'user' ? (
              <div className={styles.user}>
                <span className={styles.srOnly}>{ta.you}</span>
                {m.content}
              </div>
            ) : (
              <>
                {m.content ? (
                  <div className={styles.assistant}>
                    <Markdown text={m.content} />
                    {m.streaming && <span className={styles.caret} aria-hidden="true" />}
                  </div>
                ) : m.streaming ? (
                  <div className={styles.thinking} role="status">
                    <span className={styles.dots} aria-hidden="true">
                      <i />
                      <i />
                      <i />
                    </span>
                    {ta.thinking}
                  </div>
                ) : null}
                {m.units.length > 0 && (
                  <div className={styles.cards}>
                    {m.units.map((id) => (
                      <UnitCard key={id} id={id} busy={busy} onView={viewUnit} onQuote={quoteUnit} />
                    ))}
                  </div>
                )}
                {m.stopped && <span className={styles.stopped}>{ta.stopped}</span>}
                {m.error && (
                  <div className={styles.error} role="alert">
                    <span>{ta.errors[m.error]}</span>
                    {m.id === lastId && m.error !== 'invalid' && !busy && (
                      <button type="button" className={styles.retry} onClick={() => retry(m.id)}>
                        {ta.retry}
                      </button>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        ))}
      </div>

      <form
        className={styles.composer}
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) void send(input);
        }}
      >
        <div className={styles.inputWrap}>
          <label htmlFor={`${titleId}-input`} className={styles.srOnly}>
            {ta.inputLabel}
          </label>
          <textarea
            id={`${titleId}-input`}
            ref={inputRef}
            className={styles.input}
            rows={1}
            value={input}
            maxLength={MAX_CHARS}
            placeholder={ta.placeholder}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKeyDown}
          />
          {busy ? (
            <button type="button" className={`${styles.send} ${styles.stop}`} onClick={stop} aria-label={ta.stop}>
              {Icon.stop}
            </button>
          ) : (
            <button type="submit" className={styles.send} disabled={!input.trim()} aria-label={ta.send}>
              {Icon.send}
            </button>
          )}
        </div>
        <p className={styles.hint}>{ta.hint}</p>
      </form>
    </section>
  );
}

export default Advisor;
