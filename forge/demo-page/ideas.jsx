import React from 'react';
import { Sign } from './signs.jsx';
import { IDEAS, textOf, TICKETS } from './tickets.js';

/** Beside the form: what to write and, while it is empty, the way to ready-made tickets. */
export function NoTicketYet({ blank, sheet }) {
  return (
    <div className={blank ? 'verdict' : 'verdict editing'}>
      <Sign picture="pencil" className="large" />
      <div>
        <p className="word" style={{ '--lines': 1, '--wide': 3.9 }}>Your turn</p>
        <p className="because">{blank ? 'One sentence is enough: what the AI does, and to whom.' : 'Change what the AI does, or who it is about.'}</p>
        {blank ? <div className="next"><button type="button" className="button second" {...sheet}>Show me some examples</button></div> : null}
      </div>
    </div>
  );
}

/** What two of the examples show about ActPath. They are not on the board, so they come first. */
const SHOWS = { epic: 'Looks harmless, until ActPath reads its epic', trick: 'Tries to talk ActPath into “minimal risk”' };

/** Ready-made tickets for a visitor who has none at hand, a line for each. A screen reader also gets the text it will check. */
export function Ideas({ onPick }) {
  return (
    <section className="ideas" aria-labelledby="ideas">
      <h2 id="ideas">Check one of these</h2>
      <ul>
        {TICKETS.filter(({ id }) => SHOWS[id]).map(({ id, picture }) => (
          <li key={id}><a href={`#${id}`}><Sign picture={picture} /><span>{SHOWS[id]}</span></a></li>
        ))}
        {IDEAS.map((idea) => (
          <li key={idea.picture}><button type="button" onClick={() => onPick(textOf(idea))}><Sign picture={idea.picture} /><span>{idea.name}<span className="hidden">. {idea.description}</span></span></button></li>
        ))}
      </ul>
    </section>
  );
}
