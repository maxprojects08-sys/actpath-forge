import React, { useState } from 'react';
import { BeatTheLaw } from '../src/frontend/features/BeatTheLaw.jsx';
import { Sign } from './signs.jsx';

const BANNED = [['puppet', 'Manipulating people'], ['hook', 'Exploiting the vulnerable'], ['score', 'Social scoring'], ['police', 'Predicting who will commit a crime'],
  ['faces', 'Scraping faces off the internet'], ['mood', 'Reading emotions at work or school'], ['finger', 'Sorting people by their biometrics'], ['camera', 'Live face recognition by the police']];
/** The question of the quiz. What is banned would give answers away, so it waits behind a button. */
export function QuizStand() {
  const [open, setOpen] = useState(false);
  return (
    <div className="quiz">
      <h1>Can you spot a banned AI?</h1>
      <button type="button" className="button second" onClick={() => setOpen(!open)}>{open ? 'Hide what is banned' : 'Show me what is banned'}</button>
      <div className="rules" hidden={!open}>
        <p className="lead">Article 5 of the AI Act bans these uses, some of them with narrow exceptions.</p>
        <ul className="banned">{BANNED.map(([picture, name]) => <li key={picture}><Sign level="prohibited" picture={picture} /><span>{name}</span></li>)}</ul>
      </div>
    </div>
  );
}
/** The app's quiz. It needs no ticket and asks the service nothing. */
export function Quiz({ hidden }) {
  return (
    <section className="feature cases" aria-label="Quiz" hidden={hidden}>
      <BeatTheLaw open counts={false} />
    </section>
  );
}
