import React from 'react';
import { CONTACT, INSTALL, MEASURED, PRIVACY, SOURCE } from './links.js';
import { QUIZ, XRAY } from './places.js';
import { Facts } from './facts.jsx';
import { OWN } from './tickets.js';
import { Mark } from './top.jsx';

/** A picture of the app. `small` is another one for phones, where the wide one could not be read: [name, width, height]. */
function Shot({ of: [name, width, height], small, alt, children }) {
  return (
    <figure className={`shot shot-${name}`}>
      <picture>
        {small ? <source media="(max-width: 699px)" srcSet={`/demo/showcase/${small[0]}.webp`} width={small[1]} height={small[2]} /> : null}
        <img src={`/demo/showcase/${name}.webp`} width={width} height={height} alt={alt} loading="lazy" decoding="async" />
      </picture>
      {children ? <figcaption>{children}</figcaption> : null}
    </figure>
  );
}

/** The home page below the text box: the installed app, in Jira, in Confluence, in Rovo and in its register. */
export function Showcase() {
  return (
    <section className="showcase" aria-labelledby="showcase">
      <header>
        <h2 id="showcase">In Jira, the answer is on the ticket</h2>
        <p>Add the check to a ticket and it stays under the description: the verdict, your role and the maximum fine. Once it is saved, whoever opens the ticket next sees it too.</p>
      </header>
      <Shot of={['jira', 1887, 1198]} small={['jira-small', 720, 760]}
        alt="A Jira work item about an AI tool that listens to support calls. Under its description, ActPath says: possibly prohibited, Article 5. Your role: deployer. Maximum fine: €35 million if confirmed, or 7% of turnover." />
      <div className="pair">
        <article>
          <h3>Check a design in Confluence</h3>
          <p>Open the check from the line under the page title, before anyone starts to build.</p>
          <Shot of={['confluence', 960, 1156]} alt="ActPath’s panel on the Confluence page “Candidate ranking service”: high-risk, 8 duties for a deployer, next date 2 December 2027, maximum fine €15 million or 3% of turnover." />
        </article>
        <article>
          <h3>Ask Rovo about a ticket</h3>
          <p>The ActPath agent reads the linked work too. If a fact is missing, it asks you.</p>
          <Shot of={['rovo', 1080, 1300]} alt="A chat with the ActPath agent in Rovo. Asked whether the AI in a work item is high-risk, it quotes a comment about candidates and asks: did you build or provide the AI, or do you use an AI built by someone else?" />
        </article>
      </div>
      <header>
        <h2>See every AI system in one register</h2>
        <p>Checked tickets and pages are listed together, the most serious first, with your role and the next date. Export the list when an auditor asks for it.</p>
      </header>
      <Shot of={['register', 2160, 1282]} small={['register-small', 704, 704]}
        alt="ActPath’s AI Act register: 8 AI systems checked, 2 need action now, 3 are high-risk, the next duties start in 345 days, 1 waits for review.">The Confluence panel and the register show example data.</Shot>
    </section>
  );
}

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
