import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BACKLOG } from './backlog.js';
import { focusHeading } from './kept-focus.js';
import { INSTALL } from './links.js';
import { calm } from './moving.js';
import { OWN } from './tickets.js';
import { QUIZ, XRAY } from './places.js';

/** ActPath's icon in the colour of the text around it. */
export const Mark = () => (
  <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
    <circle cx="5" cy="18" r="2.5" /><circle cx="12" cy="7" r="2.5" fill="currentColor" /><circle cx="19" cy="16" r="2.5" />
    <path d="M6.4 16 10.7 9.1" pathLength="1" strokeLinecap="round" /><path d="M13.4 9.2 17.7 14" pathLength="1" strokeLinecap="round" />
  </svg>
);

const CURRENT = '[aria-current="page"]';
/** The pale ground behind the link under the pointer or the keyboard. It slides from link to link. Where it is belongs to no other part, so it goes straight to the element. */
function usePill() {
  const pill = useRef(null);
  const show = (link) => {
    const { dataset, style } = pill.current;
    if (!link) { delete dataset.on; return; }
    // The first time it only fades in, where it is needed.
    if (!('on' in dataset)) { style.transition = 'opacity var(--quick)'; }
    style.width = `${link.offsetWidth}px`;
    style.transform = `translateX(${link.offsetLeft}px)`;
    if (!('on' in dataset)) { pill.current.getBoundingClientRect(); dataset.on = ''; }
    requestAnimationFrame(() => { style.transition = ''; });
  };
  const focused = (nav) => nav.querySelector('a:focus-visible');
  return [pill, {
    onPointerOver: ({ target, pointerType }) => { const link = target.closest('a'); if (link && pointerType === 'mouse') show(link); },
    onPointerLeave: ({ currentTarget }) => show(focused(currentTarget)),
    onFocus: ({ target }) => { if (target.matches('a:focus-visible')) show(target); },
    onBlur: ({ currentTarget }) => show(currentTarget.querySelector('a:hover')),
  }];
}
/** The line under the name of the current part slides over from the part before. At rest it is plain CSS, so it is right without this too. */
function useSlidingLine(nav, name) {
  const before = useRef(null);
  useLayoutEffect(() => {
    const link = nav.current.querySelector(CURRENT);
    const from = before.current;
    before.current = link;
    if (!link || !from || from === link || !link.offsetWidth || calm()) return;
    const [a, b] = [from, link].map(({ offsetLeft, offsetWidth }) => ({ middle: offsetLeft + offsetWidth / 2, width: offsetWidth }));
    link.animate([{ transform: `translateX(${a.middle - b.middle}px) scaleX(${a.width / b.width})` }, { transform: 'none' }],
      { duration: 280, easing: 'cubic-bezier(.2, .8, .2, 1)', pseudoElement: '::after' });
  }, [name]);
}
/** Once the page has moved under the bar, a line and a soft shadow set them apart. */
function useScrolled(bar) {
  useEffect(() => {
    const look = () => bar.current.toggleAttribute('data-scrolled', window.scrollY > 4);
    look();
    window.addEventListener('scroll', look, { passive: true });
    return () => window.removeEventListener('scroll', look);
  }, []);
}

/** The bar at the top: the name, the parts of the page, and the way to the real app. On a small screen the parts are behind a button. */
export function Top({ at, onHome }) {
  const [open, setOpen] = useState(false);
  const [bar, menu] = [useRef(null), useRef(null)];
  const nav = useRef(null);
  const [pill, over] = usePill();
  useScrolled(bar);
  useEffect(() => { setOpen(false); }, [at]);
  // The open menu closes with Escape, with a tap on the page behind it, and when the keyboard moves on to that.
  useEffect(() => {
    if (!open) return undefined;
    const leave = ({ target }) => { if (!bar.current.contains(target)) setOpen(false); };
    const escape = ({ key }) => { if (key === 'Escape') { setOpen(false); menu.current.focus(); } };
    document.addEventListener('focusin', leave);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('focusin', leave);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);
  const inXray = at === XRAY || BACKLOG.includes(at);
  const parts = [[OWN, 'Check a ticket', !at.feature && !inXray], [XRAY, 'Backlog X-ray', inXray], [QUIZ, 'Quiz', at === QUIZ]];
  useSlidingLine(nav, parts.find(([, , here]) => here)?.[1]);
  // After an answer the box is empty for a new ticket. After the X-ray or the quiz it still has what was typed before.
  const home = at.feature ? undefined : onHome;
  const stay = (event) => { event.preventDefault(); setOpen(false); window.scrollTo(0, 0); };
  const about = (event) => {
    event.preventDefault();
    setOpen(false);
    const foot = document.getElementById('about');
    foot.scrollIntoView({ block: 'start' });
    focusHeading(foot);
  };
  return (
    <header className="top" ref={bar} onClick={({ target, currentTarget }) => { if (target === currentTarget) setOpen(false); }}>
      <div className="wide">
        <a className="brand" href="#own" onClick={at === OWN ? stay : home}><Mark />ActPath <span>for Jira and Confluence</span></a>
        <button type="button" className="menu" ref={menu} aria-expanded={open} aria-controls="parts" onClick={() => setOpen(!open)}>Menu</button>
        <nav id="parts" ref={nav} {...over} className={open ? 'open' : undefined} aria-label="Parts of this page">
          <span className="pill" ref={pill} aria-hidden="true" />
          {parts.map(([place, name, here]) => <a key={place.id} href={`#${place.id}`} aria-current={here ? 'page' : undefined} onClick={place === at ? stay : place === OWN ? home : undefined}>{name}</a>)}
          <a href="#about" onClick={about}>About</a>
        </nav>
        <a className="button install" href={INSTALL}>Install</a>
      </div>
    </header>
  );
}
