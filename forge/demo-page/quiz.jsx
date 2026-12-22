import React from 'react';
import { BeatTheLaw } from '../src/frontend/features/BeatTheLaw.jsx';
import { Sign } from './signs.jsx';

const BANNED = [['puppet', 'Manipulating people'], ['hook', 'Exploiting the vulnerable'], ['score', 'Social scoring'], ['police', 'Predicting who will commit a crime'],
  ['faces', 'Scraping faces off the internet'], ['mood', 'Reading emotions at work or school'], ['finger', 'Sorting people by their biometrics'], ['camera', 'Live face recognition by the police']];
export function QuizStand() {
  return (
    <>
      <h1>Can you spot a banned AI?</h1>
      <p className="lead">Article 5 of the AI Act bans these uses, some of them with narrow exceptions. The quiz is about where the line runs.</p>
      <ul className="banned">{BANNED.map(([picture, name]) => <li key={picture}><Sign level="prohibited" picture={picture} /><span>{name}</span></li>)}</ul>
    </>
  );
}
/** The app's quiz. It needs no ticket and asks the service nothing. */
export function Quiz({ hidden }) {
  return (
    <section className="feature" aria-label="Quiz" hidden={hidden}>
      <BeatTheLaw open counts={false} />
      <p className="note">In the installed app, this quiz is at the top of the AI Act register and counts the rounds of the whole site. This page keeps no scores.</p>
    </section>
  );
}
