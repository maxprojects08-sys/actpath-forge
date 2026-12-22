import React, { useEffect, useRef, useState } from 'react';
import { BACKLOG } from './backlog.js';
import { focusHeading } from './kept-focus.js';
import { INSTALL } from './links.js';
import { OWN } from './tickets.js';
import { QUIZ, XRAY } from './places.js';

/** ActPath's icon in the colour of the text around it. */
export const Mark = () => (
  <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
    <circle cx="5" cy="18" r="2.5" /><circle cx="12" cy="7" r="2.5" fill="currentColor" /><circle cx="19" cy="16" r="2.5" /><path d="M6.4 16 10.7 9.1M13.4 9.2 17.7 14" strokeLinecap="round" />
  </svg>
);

/** The bar at the top: the name, the parts of the page, and the way to the real app. On a small screen the parts are behind a button. */
export function Top({ at, onHome }) {
  const [open, setOpen] = useState(false);
  const [bar, menu] = [useRef(null), useRef(null)];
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
        <nav id="parts" className={open ? 'open' : undefined} aria-label="Parts of this page">
          {parts.map(([place, name, here]) => <a key={place.id} href={`#${place.id}`} aria-current={here ? 'page' : undefined} onClick={place === at ? stay : place === OWN ? home : undefined}>{name}</a>)}
          <a href="#about" onClick={about}>About</a>
        </nav>
        <a className="button install" href={INSTALL}>Install</a>
      </div>
    </header>
  );
}
