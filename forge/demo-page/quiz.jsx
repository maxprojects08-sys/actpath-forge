import React from 'react';
import { BeatTheLaw } from '../src/frontend/features/BeatTheLaw.jsx';
import { Sign } from './signs.jsx';

const BANNED = [['puppet', 'Manipulating people'], ['hook', 'Exploiting the vulnerable'], ['score', 'Social scoring'], ['police', 'Predicting who will commit a crime'],
  ['faces', 'Scraping faces off the internet'], ['mood', 'Reading emotions at work or school'], ['finger', 'Sorting people by their biometrics'], ['camera', 'Live face recognition by the police']];

/** The app's quiz. It needs no ticket and asks the service nothing. What is banned would give answers away, so it is closed. */
export function Quiz({ hidden }) {
  return (
    <section className="cases" hidden={hidden}>
      <h1>Can you spot a banned AI?</h1>
      <p className="lead">Five cases, based on the European Commission’s own examples. What does the EU AI Act say?</p>
      <div className="feature"><BeatTheLaw open counts={false} /></div>
      <details>
        <summary>Show me what is banned</summary>
        <p>Article 5 of the AI Act bans these uses, some of them with narrow exceptions.</p>
        <ul className="banned">{BANNED.map(([picture, name]) => <li key={picture}><Sign level="prohibited" picture={picture} /><span>{name}</span></li>)}</ul>
      </details>
    </section>
  );
}
