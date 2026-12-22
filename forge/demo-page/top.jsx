import React from 'react';
import { BACKLOG } from './backlog.js';
import { INSTALL } from './links.js';
import { QUIZ, XRAY } from './places.js';

/** ActPath's icon in the colour of the text around it. */
export const Mark = () => (
  <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
    <circle cx="5" cy="18" r="2.5" /><circle cx="12" cy="7" r="2.5" fill="currentColor" /><circle cx="19" cy="16" r="2.5" /><path d="M6.4 16 10.7 9.1M13.4 9.2 17.7 14" strokeLinecap="round" />
  </svg>
);

export function Top({ at, last }) {
  // A ticket has the others below it, on the board, so the way back to them is only for the X-ray and the quiz.
  const parts = [...(at.feature ? [[last, 'Tickets']] : []), [XRAY, <><span className="wide">Backlog </span>X-ray</>, at === XRAY || BACKLOG.includes(at)], [QUIZ, 'Quiz', at === QUIZ]];
  const stay = (event) => { event.preventDefault(); window.scrollTo(0, 0); };
  return (
    <header className="top">
      <p className="brand"><Mark />ActPath <span>for Jira and Confluence</span></p>
      <nav aria-label="Parts of this page">
        {parts.map(([place, name, here]) => <a key={place.id} href={`#${place.id}`} aria-current={here ? 'true' : undefined} onClick={place === at ? stay : undefined}>{name}</a>)}
        <a className="install" href={INSTALL}>Install</a>
      </nav>
    </header>
  );
}
