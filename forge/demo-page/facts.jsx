import React from 'react';
import { INSTALL, MEASURED, PRIVACY, SOURCE } from './links.js';
import { Sign } from './signs.jsx';

/** What the page is and where the real thing is. What else a visitor may ask is behind three buttons, which need no JavaScript. */
export function Facts() {
  return (
    <footer className="facts" id="about">
      <div className="wide">
      <section>
        <h2>This page is a preview</h2>
        <p>It runs the app’s own Jira panel in your browser and saves nothing.</p>
        <p className="doors"><a className="button" href={INSTALL}>Install the app</a> You need to be a site admin.</p>
      </section>
      <section>
        <details>
          <summary>What the installed app adds</summary>
          <p>On your own site, ActPath also:</p>
          <ul>
            <li>saves the verdict on the ticket, with a log of every decision</li>
            <li>lists every checked ticket and Confluence page in an AI Act register</li>
            <li>reads linked epics, tickets and comments through Teamwork Graph</li>
            <li>answers as a Rovo agent, and in other AI tools over MCP</li>
            <li>can hold a banned or high-risk ticket back until a second person has reviewed it</li>
            <li>has the quiz in its register, and counts the rounds of the whole site</li>
          </ul>
        </details>
        <details>
          <summary>What happens to what you type</summary>
          <p>It goes to the ActPath service in Frankfurt to be checked. It isn’t stored or logged, and no AI model reads it. <a href={PRIVACY}>Privacy</a></p>
        </details>
        <details>
          <summary>The code, the tests and the signs</summary>
          <p><a href={SOURCE}>Read the source</a> and <a href={MEASURED}>the test results</a>.</p>
          <p>The signs are drawn for this page in the shapes and colours of the EU’s safety signs at work (Directive 92/58/EEC). They are not official.</p>
          <div className="five">{['prohibited', 'high', 'transparency', 'minimal', 'open'].map((level) => <Sign key={level} level={level} />)}</div>
        </details>
      </section>
      </div>
    </footer>
  );
}
