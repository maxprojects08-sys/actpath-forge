import React, { useCallback, useLayoutEffect, useState } from 'react';
import { displayLabel } from '../src/frontend/components/model.js';
import { Xray } from '../src/frontend/features/Xray.jsx';
import { groupOf, GROUPS } from '../src/frontend/features/xrayModel.js';
import { BACKLOG } from './backlog.js';
import { levelOf, pictureOf, Sign } from './signs.jsx';
import { invoke } from './stand-ins/forge-bridge.js';
import { opensHere } from './ticket-store.js';

/** Where the window stood when a ticket was opened from here, and whether the visitor comes back by the link on that ticket. */
let [left, returning] = [0, false];
export const isInBacklog = (place) => BACKLOG.includes(place);
/** On a ticket of the backlog: the way back to the X-ray, to where the visitor left it, like the browser's Back. */
export const BackToXray = () => <a href="#xray" onClick={() => { returning = true; }}>Back to the X-ray</a>;

/** The app opens a work item in a new tab, as Jira does. Here it is the next screen, and Back leads to the X-ray as it was. */
function openHere(event) {
  const address = event.target.closest('a[target="_blank"]')?.getAttribute('href');
  if (!address?.includes('#') || !opensHere(`/browse/${address.split('#')[1]}`) || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  window.location.hash = address.split('#')[1];
}

/** The app's X-ray asks its own resolvers. This listens to the answers, so that the list of all tickets can show them too. */
function useOverheard() {
  const [results, setResults] = useState({});
  const listen = useCallback(async (name, payload) => {
    if (name === 'xrayStart') setResults({});
    const reply = await invoke(name, payload);
    if (name === 'xrayCheck' && reply?.results) setResults((now) => ({ ...now, ...Object.fromEntries(reply.results.map((result) => [result.key, result])) }));
    return reply;
  }, []);
  return [results, listen];
}
/** The sign of a ticket in which the X-ray found an AI system, with the name of its verdict for a screen reader. */
function Found({ result }) {
  if (!['finding', 'question'].includes(result?.outcome)) return null;
  const level = result.outcome === 'question' ? 'open' : levelOf(displayLabel(result.label, result.plainLabel));
  const picture = level === 'open' ? 'question' : pictureOf([result.quote?.provision ?? ''], level);
  return <>{' '}<Sign level={level} picture={picture ?? 'ai'} /><span className="hidden">{GROUPS.find(({ id }) => id === groupOf(result))?.name}</span></>;
}

/** The app's X-ray of a whole backlog. It searches the example backlog, and the service checks what it finds. */
export function BacklogXray({ hidden }) {
  const [results, listen] = useOverheard();
  useLayoutEffect(() => {
    if (hidden || !returning) return;
    returning = false;
    // The page shows a new address from its top. This comes after that and before the next picture on screen.
    requestAnimationFrame(() => window.scrollTo(0, left));
  }, [hidden]);
  return (
    <section className="xray" hidden={hidden} onClickCapture={() => { left = window.scrollY; }}>
      <h1>What AI is hiding in this backlog?</h1>
      <p className="lead">{BACKLOG.length} tickets of a made-up web shop. Nobody has checked them for AI.</p>
      <div className="feature" onClick={openHere}>
        <Xray invoke={listen} onReload={() => {}} canSave={false} />
        <p className="note">Every answer is live. The installed app can also add what it finds to its AI Act register.</p>
      </div>
      <details>
        <summary>See all {BACKLOG.length} tickets</summary>
        <ul className="tickets">{BACKLOG.map(({ id, key, summary }) => <li key={id}><a href={`#${id}`}><span>{key}</span> {summary}<Found result={results[key]} /></a></li>)}</ul>
      </details>
    </section>
  );
}
