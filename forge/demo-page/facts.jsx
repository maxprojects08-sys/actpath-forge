import React from 'react';
import { INSTALL, MEASURED, PRIVACY, SOURCE } from './links.js';
import { Sign } from './signs.jsx';

/** What a visitor may ask about the page: what it is, what happens to their words, and where the real thing is. */
export function Facts() {
  return (
    <footer className="facts">
      <section>
        <h2>This page is a preview</h2>
        <p>It runs the app’s own Jira panel in your browser, with nothing to install, and it saves nothing. On your own site ActPath also:</p>
        <ul>
          <li>saves the verdict on the work item, with a log of every decision</li>
          <li>lists every AI system in an AI Act register</li>
          <li>reads your own linked epics, comments and pages through Teamwork Graph</li>
          <li>answers in chat as a Rovo agent, and to other AI tools over MCP</li>
          <li>can keep a risky work item from being closed without a review</li>
        </ul>
        <p className="doors"><a className="button" href={INSTALL}>Install the app</a> You need to be a site admin.</p>
      </section>
      <section>
        <h2>What you type</h2>
        <p>It goes to the ActPath service in Frankfurt to be checked. It isn’t stored or logged, and no AI model reads it. <a href={PRIVACY}>Privacy</a></p>
        <h2>The code</h2>
        <p><a href={SOURCE}>Read the source</a> and <a href={MEASURED}>the test results</a>.</p>
        <h2>The signs</h2>
        <p>They are drawn for this page in the shapes and colours of the EU’s safety signs at work (Directive 92/58/EEC). They are not official signs.</p>
        <div className="five">{['prohibited', 'high', 'transparency', 'minimal', 'open'].map((level) => <Sign key={level} level={level} />)}</div>
      </section>
    </footer>
  );
}
