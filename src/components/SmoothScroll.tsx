'use client';

import { useEffect } from 'react';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';

export default function SmoothScroll() {
  useEffect(() => {
    const main = document.getElementById('main-content');
    if (!main) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (reduceMotion.matches) return;

    const lenis = new Lenis({
      wrapper: main,
      content: main.firstElementChild instanceof HTMLElement ? main.firstElementChild : undefined,
      duration: 1,
      smoothWheel: true,
      wheelMultiplier: 0.9,
      touchMultiplier: 1.1,
    });

    let rafId = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      rafId = requestAnimationFrame(raf);
    };
    rafId = requestAnimationFrame(raf);

    // Anchor jumps inside the scroll container
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest?.('a[href^="#"]') as HTMLAnchorElement | null;
      if (!a) return;
      const id = a.getAttribute('href')?.slice(1);
      if (!id) return;
      const el = main.querySelector<HTMLElement>(`#${CSS.escape(id)}`);
      if (el) {
        e.preventDefault();
        lenis.scrollTo(el, { offset: -16 });
      }
    };
    document.addEventListener('click', onClick);

    // Stop Lenis when tab hidden to save work
    const onVis = () => {
      if (document.hidden) cancelAnimationFrame(rafId);
      else rafId = requestAnimationFrame(raf);
    };
    document.addEventListener('visibilitychange', onVis);

    const onMotion = (e: MediaQueryListEvent) => {
      if (e.matches) { cancelAnimationFrame(rafId); lenis.destroy(); }
    };
    reduceMotion.addEventListener?.('change', onMotion);

    return () => {
      document.removeEventListener('click', onClick);
      document.removeEventListener('visibilitychange', onVis);
      reduceMotion.removeEventListener?.('change', onMotion);
      cancelAnimationFrame(rafId);
      lenis.destroy();
    };
  }, []);

  return null;
}
