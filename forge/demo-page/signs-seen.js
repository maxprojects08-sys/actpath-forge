import { useLayoutEffect, useRef } from 'react';

/** Whether the visitor has seen the signs being drawn. They are drawn once, not at every return to the first screen. */
let seen = false;
const DRAWN_AFTER = 900;

/**
 * Stamps each sign in a list when it comes into view (home.css). The page's HTML already plays that by itself, so a sign that
 * is in view from the start only goes on from where it was when React takes over. The states: `wait` is a pale sign before its
 * moment, `draw` stamps it, `done` is the plain sign. Without this script every sign is there.
 */
export function useDrawnSigns() {
  const list = useRef(null);
  useLayoutEffect(() => {
    const items = [...list.current.children];
    const timers = [];
    const done = (item) => { item.dataset.drawn = 'done'; };
    if (seen || !('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { items.forEach(done); return undefined; }
    const draw = (item) => {
      seen = true;
      item.dataset.drawn = 'draw';
      timers.push(setTimeout(done, DRAWN_AFTER, item));
    };
    const painted = performance.getEntriesByName('first-contentful-paint')[0]?.startTime;
    const since = painted === undefined ? 0 : Math.round(performance.now() - painted);
    const observer = new IntersectionObserver((entries) => {
      entries.filter(({ isIntersecting }) => isIntersecting).forEach(({ target }, step) => {
        observer.unobserve(target);
        target.style.setProperty('--step-in', step);
        draw(target);
      });
    }, { rootMargin: '0px 0px -10% 0px', threshold: 0.6 });
    for (const item of items) {
      const { top, bottom } = item.getBoundingClientRect();
      if (top < window.innerHeight && bottom > 0) {
        item.style.setProperty('--since', `${since}ms`);
        draw(item);
      } else {
        item.dataset.drawn = 'wait';
        observer.observe(item);
      }
    }
    return () => { observer.disconnect(); timers.forEach(clearTimeout); };
  }, []);
  return list;
}
