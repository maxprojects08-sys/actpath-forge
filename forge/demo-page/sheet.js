import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { calm } from './moving.js';

/** How long the answer takes to come in, or the window to go there. */
const WAY_MS = 260;
const topOf = (node) => node.getBoundingClientRect().top + window.scrollY;
const headingIn = (part) => [...part.querySelectorAll('h2, h3')].find((node) => node.getClientRects().length && !node.closest('[inert]'));
const focus = (node) => { if (node) { if (node.tabIndex < 0) node.tabIndex = -1; node.focus({ preventScroll: true }); } };

let frame = 0;
/** Ends the way of the window, also when the visitor scrolls or goes on somewhere else meanwhile. */
const stay = () => {
  cancelAnimationFrame(frame);
  for (const event of ['wheel', 'touchstart']) window.removeEventListener(event, stay);
};
/** Takes the window to `top`, in one short move. */
function glide(top) {
  stay();
  if (calm()) { window.scrollTo(0, top); return; }
  const [from, began] = [window.scrollY, performance.now()];
  const step = (now) => {
    const part = Math.min(1, Math.max(0, now - began) / WAY_MS);
    window.scrollTo(0, from + (top - from) * (1 - (1 - part) ** 3));
    if (part < 1) frame = requestAnimationFrame(step); else stay();
  };
  for (const event of ['wheel', 'touchstart']) window.addEventListener(event, stay, { passive: true });
  frame = requestAnimationFrame(step);
}

/** From the right edge of the page, which gets no wider for it. */
function comeIn(side) {
  const { style } = side.parentElement;
  style.overflowX = 'clip';
  const way = side.animate([{ transform: 'translateX(100%)' }, { transform: 'none' }], { duration: WAY_MS, easing: 'cubic-bezier(.2, .8, .2, 1)' });
  way.onfinish = way.oncancel = () => { style.overflowX = ''; };
}

/**
 * The full answer, `side`, which comes in when the visitor asks for it and goes away again. Being open is a step in the
 * browser's history: the Back button of a phone closes it, and coming back from another ticket finds it open again.
 * `sheet` is for the button that opens it, and `follow` for a page that shows another ticket now.
 */
export function useSheet(side, isHere) {
  const [opened, setOpened] = useState(false);
  const opener = useRef(null);
  const turn = useCallback((open) => {
    stay();
    const comes = open && side.current.hidden;
    flushSync(() => setOpened(open));
    if (open) {
      const top = topOf(side.current);
      // Beside the ticket it starts at the top of the page and comes in from the right. Under it, the window goes there.
      if (top > 1) glide(top);
      else {
        window.scrollTo(0, 0);
        if (comes && !calm()) comeIn(side.current);
      }
      focus(headingIn(side.current));
    } else {
      window.scrollTo(0, 0);
      const button = opener.current?.isConnected ? opener.current : document.querySelector('.stand [aria-controls="more"]');
      focus(button);
      if (button?.getBoundingClientRect().bottom > window.innerHeight) button.scrollIntoView({ block: 'end' });
    }
  }, [side]);
  const open = (event) => {
    opener.current = event.currentTarget;
    window.history.pushState({ known: true, opened: true }, '');
    turn(true);
  };
  /** Back to the step before, which `popped` then shows. */
  const close = useCallback(() => { if (window.history.state?.opened) window.history.back(); else turn(false); }, [turn]);
  /** Without the keyboard and the window: the page goes on somewhere else by itself. */
  const drop = useCallback(() => {
    stay();
    if (window.history.state?.opened) window.history.replaceState({ known: true }, '');
    setOpened(false);
  }, []);
  const follow = useCallback(() => { stay(); setOpened(Boolean(window.history.state?.opened)); }, []);

  useEffect(() => {
    const popped = () => { if (isHere()) turn(Boolean(window.history.state?.opened)); };
    window.addEventListener('popstate', popped);
    return () => window.removeEventListener('popstate', popped);
  }, [turn, isHere]);
  useEffect(() => {
    if (!opened) return undefined;
    // In a form, Escape ends the writing.
    const keys = (event) => { if (event.key === 'Escape' && !event.defaultPrevented && !event.target.closest?.('form')) close(); };
    document.addEventListener('keydown', keys);
    return () => document.removeEventListener('keydown', keys);
  }, [opened, close]);
  return { opened, close, drop, follow, sheet: { 'aria-expanded': opened, 'aria-controls': 'more', onClick: opened ? () => turn(true) : open } };
}
