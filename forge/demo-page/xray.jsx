import React from 'react';
import { Xray } from '../src/frontend/features/Xray.jsx';
import { BACKLOG } from './backlog.js';
import { invoke } from './stand-ins/forge-bridge.js';
import { opensHere } from './ticket-store.js';

/** The app opens a work item in a new tab, as Jira does. Here it is the next screen, and Back leads to the X-ray as it was. */
function openHere(event) {
  const address = event.target.closest('a[target="_blank"]')?.getAttribute('href');
  if (!address?.includes('#') || !opensHere(`/browse/${address.split('#')[1]}`) || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  window.location.hash = address.split('#')[1];
}

/** The app's X-ray of a whole backlog. It searches the example backlog, and the service checks what it finds. */
export function BacklogXray({ hidden }) {
  return (
    <section className="xray" hidden={hidden}>
      <h1>What AI is hiding in this backlog?</h1>
      <p className="lead">{BACKLOG.length} tickets of a made-up web shop. Nobody has checked them for AI.</p>
      <div className="feature" onClick={openHere}>
        <Xray invoke={invoke} onReload={() => {}} canSave={false} />
        <p className="note">Every answer is live. In the installed app, the X-ray can also add what it finds to the AI Act register.</p>
      </div>
      <details>
        <summary>See all {BACKLOG.length} tickets</summary>
        <ul className="tickets">{BACKLOG.map(({ id, key, summary }) => <li key={id}><a href={`#${id}`}><span>{key}</span> {summary}</a></li>)}</ul>
      </details>
    </section>
  );
}
