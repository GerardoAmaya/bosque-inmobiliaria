'use client';
// Cinta de amenidades entre Modelos y el plano del conjunto. Corre sola y el scroll la acelera
// (y la invierte al subir). Es decorativa: las amenidades se nombran en el plano 3D.
import { useEffect, useRef } from 'react';
import { useI18n } from '@/i18n/client';
import { AMENITIES } from '@/lib/inventory';
import { getLenis } from './smooth-scroll';

export function Marquee() {
  const track = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const { t } = useI18n();
  const words = AMENITIES.map((a) => t.data.amenityMarquee[a.id as keyof typeof t.data.amenityMarquee] ?? a.name);

  useEffect(() => {
    const el = track.current;
    const box = root.current;
    if (!el || !box) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let x = 0;
    let dir = 1;
    let raf = 0;
    let last = performance.now();
    let visible = false;
    let lastY = window.scrollY;
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) {
        last = performance.now();
        raf = requestAnimationFrame(tick);
      } else cancelAnimationFrame(raf);
    });
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const y = window.scrollY;
      const v = getLenis()?.velocity ?? y - lastY;
      lastY = y;
      if (Math.abs(v) > 0.5) dir = v > 0 ? 1 : -1;
      const speed = 60 + Math.min(900, Math.abs(v) * 28);
      const half = el.scrollWidth / 2;
      x = (x - dir * speed * dt) % half;
      if (x > 0) x -= half;
      el.style.transform = `translate3d(${x}px,0,0)`;
      el.style.setProperty('--skew', `${Math.max(-8, Math.min(8, -v * 0.35))}deg`);
      if (visible) raf = requestAnimationFrame(tick);
    };
    io.observe(box);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, []);

  const row = [...words, ...words];
  return (
    <div ref={root} className="marquee" aria-hidden>
      <div ref={track} className="marquee__track font-display">
        {[...row, ...row].map((w, i) => (
          <span key={i} className="marquee__item">
            <span className={i % 2 ? 'is-em' : ''}>{w}</span>
            <i className="marquee__dot" />
          </span>
        ))}
      </div>
    </div>
  );
}
