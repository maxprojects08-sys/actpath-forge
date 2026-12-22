import React from 'react';
import { levelOf, Sign } from './signs.jsx';
import { OWN, TICKETS } from './tickets.js';
import { wordFor } from './verdict.jsx';

/** One ticket for each kind of sign, as on the board at the gate of a building site. The others are shown while they are open. */
export function Board({ link, labels, at: { id: here, of: within } }) {
  return (
    <nav className="board" aria-label="Tickets">
      <ul>
        {TICKETS.filter(({ id, more }) => !more || [here, within].includes(id)).map(({ id, name, picture, summary }) => (
          <li key={id}>
            <a {...link(id)} aria-current={within === id ? 'true' : link(id)['aria-current']}>
              <Sign level={levelOf(labels[id])} picture={picture} /><span>{name}</span> <span className="hidden">{wordFor(labels[id])}: {summary}</span>
            </a>
          </li>
        ))}
      </ul>
      <a className="button write" {...link(OWN.id)}><Sign picture="pencil" /><span>Write your own ticket</span></a>
    </nav>
  );
}
