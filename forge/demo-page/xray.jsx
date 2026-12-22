import React, { useState, useSyncExternalStore } from 'react';
import { Xray } from '../src/frontend/features/Xray.jsx';
import { GROUPS, headline, isListed, progressLine, tally, unsaidLine } from '../src/frontend/features/xrayModel.js';
import { BACKLOG } from './backlog.js';
import { BacklogWall, outcomeOf } from './backlog-wall.jsx';
import { focusHeading } from './kept-focus.js';
import { Sign } from './signs.jsx';

/** The app's own card. It does the work, also while it is hidden. */
const card = () => document.querySelector('.xray [data-testid="xray"]');
const START = ['X-ray my backlog', 'X-ray again', 'Try again'];
/** What the card is doing, by the button it shows: the app's code tells nobody else. */
function phaseNow() {
  if (typeof document === 'undefined' || !card()) return 'before';
  const names = new Set([...card().querySelectorAll('button')].map((button) => button.textContent));
  return names.has('Stop') ? 'running' : names.has('X-ray again') ? 'done' : names.has('X-ray my backlog') ? 'before' : 'failed';
}
function watchCard(tell) {
  const watch = new MutationObserver(tell);
  watch.observe(document.querySelector('.xray'), { childList: true, subtree: true, characterData: true });
  return () => watch.disconnect();
}
/** Presses the button of the card that starts the X-ray. The one that was pressed here goes away, so the keyboard goes to the headline. */
function start() {
  [...card().querySelectorAll('button')].find(({ textContent }) => START.includes(textContent)).click();
  focusHeading(document.querySelector('.stand'));
}

/** The sign of each kind of result, without a picture of its own. */
const SIGNS = { prohibited: 'prohibited', high: 'high', gpai: 'transparency', transparency: 'transparency', question: 'open', general: 'minimal' };

/** The question, one button, and the backlog. Then what the X-ray found. `sheet` is for the button that opens the app's own card (`BacklogXray`). */
export function XrayStand({ heard, sheet }) {
  const phase = useSyncExternalStore(watchCard, phaseNow, () => 'before');
  // The result waits until the line has read the whole backlog.
  const [reading, setReading] = useState(false);
  // Between the click on "X-ray again" and the card's next look there is a moment without candidates.
  const running = phase === 'running' || (phase === 'done' && (reading || !heard.candidates));
  const done = phase === 'done' && !running;
  const items = Object.values(heard.results);
  const counts = tally(items);
  const whole = Boolean(outcomeOf(heard));
  const says = !done ? `${BACKLOG.length} tickets of a made-up web shop. Nobody has checked them for AI.`
    : whole ? unsaidLine(counts) ?? 'Pick a ticket to see why it got its sign.'
      : `The X-ray stopped early: ${items.length} of ${heard.candidates.length} tickets are checked.`;
  return (
    <>
      <div className="scan">
        <h1 className={done ? 'found' : undefined}>{done ? headline(counts, whole) : 'What AI is hiding in this backlog?'}</h1>
        {phase === 'failed' ? <p className="lead" role="alert">The ActPath service did not reply. Try again in a moment.</p> : <p className="lead">{says}</p>}
        {done ? (
          <ul className="kinds">
            {GROUPS.filter(({ id }) => counts[id]).map(({ id, name }) => <li key={id}><Sign level={SIGNS[id]} /><b>{counts[id]}</b> <span>{name}</span></li>)}
          </ul>
        ) : null}
        <div className="next">
          {running ? <p className="live">{heard.candidates ? progressLine({ total: BACKLOG.length, toCheck: heard.candidates.length, done: items.length, found: items.filter(isListed).length }) : `Searching ${BACKLOG.length} tickets for AI.`}</p> : null}
          {done ? <button type="button" className="button" {...sheet}>See what it found</button> : null}
          {running ? null : <button type="button" className={done ? 'button second' : 'button'} onClick={start}>{{ done: 'X-ray again', failed: 'Try again' }[phase] ?? 'X-ray this backlog'}</button>}
          {phase === 'failed' ? <button type="button" className="button second" {...sheet}>See the details</button> : null}
        </div>
      </div>
      <BacklogWall heard={heard} onMove={setReading} />
      {/* On a small screen, where the names of the work items have no room */}
      <p className="key">{items.length ? 'Each sign opens its ticket.' : 'Each dot is a ticket.'}</p>
    </>
  );
}
/** The app's X-ray of a whole backlog. It searches the example backlog, and the service checks what it finds. */
export function BacklogXray({ hidden, invoke }) {
  return (
    <section className="feature xray" aria-label="Backlog X-ray" hidden={hidden}>
      <Xray invoke={invoke} onReload={() => {}} canSave={false} />
      <p className="note">Here it searches the made-up backlog, and every answer is live. In the installed app, the X-ray is part of the AI Act register and can add what it finds to it.</p>
    </section>
  );
}
