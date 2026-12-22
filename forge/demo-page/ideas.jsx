import React from 'react';
import { Sign } from './signs.jsx';
import { IDEAS, textOf } from './tickets.js';

/** Ready-made tickets for a visitor who has none at hand. */
export function Ideas({ onPick }) {
  return (
    <section className="ideas" aria-labelledby="ideas">
      <h2 id="ideas">Or check one of these</h2>
      <ul>
        {IDEAS.map((idea) => (
          <li key={idea.picture}><button type="button" onClick={() => onPick(textOf(idea))}><Sign picture={idea.picture} /><span>{idea.description}</span></button></li>
        ))}
      </ul>
    </section>
  );
}
