import React from 'react';
import { levelOf, Sign } from './signs.jsx';
import { OWN, TICKETS } from './tickets.js';
import { wordFor } from './verdict.jsx';

/** The tickets as a board of signs, as at the gate of a building site. */
export function Board({ link, labels, within }) {
  return (
    <nav className="board" aria-label="Tickets">
      <ul>
        {TICKETS.map(({ id, name, picture, summary }) => (
          <li key={id}>
            <a {...link(id)} title={summary} aria-current={within === id ? 'true' : link(id)['aria-current']}>
              <Sign level={levelOf(labels[id])} picture={picture} /><span>{name}</span> <span className="hidden">{summary}. {wordFor(labels[id])}</span>
            </a>
          </li>
        ))}
      </ul>
      <a className="button write" {...link(OWN.id)}><Sign picture="pencil" /><span>Write your own ticket</span></a>
    </nav>
  );
}
