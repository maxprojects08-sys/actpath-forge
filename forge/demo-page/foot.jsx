import React from 'react';
import { Facts } from './facts.jsx';
import { CONTACT, INSTALL, MEASURED, PRIVACY, SOURCE } from './links.js';
import { QUIZ, XRAY } from './places.js';
import { OWN } from './tickets.js';
import { Mark } from './top.jsx';

const COLUMNS = [
  ['Try it here', [['Check a ticket', `#${OWN.id}`], ['Backlog X-ray', `#${XRAY.id}`], ['Quiz', `#${QUIZ.id}`]]],
  ['The app', [['Install', INSTALL], ['Source code', SOURCE], ['Test results', MEASURED], ['Privacy', PRIVACY], ['Contact', CONTACT]]],
];

/** The foot of every screen: what this page is, then the ways on. `at` is the place on screen, `onHome` empties the box. */
export function SiteFooter({ at, onHome }) {
  // A link to the place that is already open would do nothing, so it leads back to the top.
  const follow = (href) => {
    if (href === `#${at.id}`) return (event) => { event.preventDefault(); window.scrollTo(0, 0); };
    return href === `#${OWN.id}` ? onHome : undefined;
  };
  return (
    <footer className="site-foot">
      <Facts />
      <div className="wide ways">
        <div>
          <p className="name"><Mark />ActPath</p>
          <p>EU AI Act checks for Jira and Confluence. Made for Codegeist 2026.</p>
          <p>Legal information, not legal advice.</p>
        </div>
        {COLUMNS.map(([title, links]) => (
          <nav key={title} aria-label={title}>
            <h2>{title}</h2>
            <ul>{links.map(([name, href]) => <li key={name}><a href={href} onClick={follow(href)}>{name}</a></li>)}</ul>
          </nav>
        ))}
      </div>
    </footer>
  );
}
