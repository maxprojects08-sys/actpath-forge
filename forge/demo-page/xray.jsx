import React, { useState } from 'react';
import { surfaceError } from '../src/frontend/components/model.js';
import { Xray } from '../src/frontend/features/Xray.jsx';
import { groupOf, GROUPS, headline, lawOf, progressLine, searchedLine, tally, unsaidLine } from '../src/frontend/features/xrayModel.js';
import { useXray } from '../src/frontend/features/xrayRun.js';
import { BACKLOG } from './backlog.js';
import { INSTALL } from './links.js';
import { pictureOf, Sign } from './signs.jsx';
import { invoke } from './stand-ins/forge-bridge.js';
import { useFromTop } from './steps.js';

/** The sign of each group of the X-ray. A question has no verdict yet, so its sign is still open. */
const LEVEL = { prohibited: 'prohibited', high: 'high', gpai: 'transparency', transparency: 'transparency', question: 'open', general: 'minimal' };
const FOUND = GROUPS.filter(({ id }) => id !== 'general');
const levelIn = (result) => LEVEL[groupOf(result)] ?? null;
const pictureIn = (result) => pictureOf([result.quote?.provision].filter(Boolean), levelIn(result));

/**
 * The X-ray of the app on a made-up backlog, one screen after the other: the tickets with one button, the count while it
 * reads, and what it found, worst first. The search, the checks and the sentences are the app's own (src/xray, xrayModel.js).
 * @param {{ hidden: boolean }} props `hidden`: the visitor looks at something else, and an X-ray goes on meanwhile
 */
export function BacklogXray({ hidden }) {
  const xray = useXray({ invoke });
  const { phase, items } = xray;
  const live = phase === 'searching' || phase === 'checking';
  const finished = !live && tally(items).checked > 0;
  useFromTop(live ? 'live' : phase, !hidden);
  return (
    <section className="xray" hidden={hidden}>
      {phase === 'closed' ? <Before onStart={xray.start} /> : live ? <Reading xray={xray} /> : finished ? <Result xray={xray} /> : <NoAnswer xray={xray} />}
    </section>
  );
}

function Before({ onStart }) {
  const [all, setAll] = useState(false);
  return (
    <>
      <div className="intro">
        <h1>What AI is hiding in this backlog?</h1>
        <p className="lead">Try it on {BACKLOG.length} tickets of a made-up web shop. In Jira, it reads your own.</p>
        <p className="next"><button type="button" className="button big" onClick={onStart}>X-ray my backlog</button></p>
      </div>
      <Backlog results={{}} cut={!all} />
      {all ? null : <p className="all"><button type="button" className="button second" onClick={() => setAll(true)}>See all {BACKLOG.length} tickets</button></p>}
    </>
  );
}

/** Before the X-ray the list ends in a fade. The rows below it are not there, so the keyboard does not get lost in them. The rows
    above it are those of the whole list in its two columns, so nothing changes its place when the X-ray starts. */
const AT_FIRST = BACKLOG.filter((ticket, n) => n % Math.ceil(BACKLOG.length / 2) < 8);
/** The tickets as a plain list. A ticket that turns out to be about AI gets its sign while the X-ray reads. */
function Backlog({ results, cut, reading }) {
  return (
    <div className="backlog" data-cut={cut ? '' : undefined} data-reading={reading ? '' : undefined}>
      <ul>
        {(cut && !reading ? AT_FIRST : BACKLOG).map(({ id, key, summary }) => {
          const level = results[key] ? levelIn(results[key]) : null;
          return (
            <li key={id} data-level={level && level !== 'minimal' ? level : undefined}>
              <a href={`#${id}`}><span>{key}</span> {summary}</a>
              {level && level !== 'minimal' ? <Sign level={level} picture={pictureIn(results[key])} /> : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Reading({ xray: { phase, total, target, items, found, results } }) {
  const words = phase === 'searching' ? `Searching ${BACKLOG.length} tickets.` : progressLine({ total, toCheck: target, done: items.length, found: found.length });
  return (
    <>
      <div className="intro">
        <h1>Reading {BACKLOG.length} tickets…</h1>
        <p className="lead" role="status">{words}</p>
        <div className="progress" role="progressbar" aria-label="Tickets checked" aria-valuemin={0} aria-valuemax={target || 1} aria-valuenow={items.length}><span style={{ transform: `scaleX(${target ? items.length / target : 0})` }} /></div>
      </div>
      <Backlog results={results} cut reading />
    </>
  );
}

/** Nothing was checked: the service did not reply. */
function NoAnswer({ xray }) {
  const { title, message } = surfaceError(xray.error);
  return (
    <div className="intro" role="alert">
      <h1>{title}</h1>
      <p className="lead">{message}</p>
      <p className="next"><button type="button" className="button big" onClick={xray.start}>Try again</button></p>
    </div>
  );
}

function Result({ xray }) {
  const { items, found, candidates, phase } = xray;
  const counts = tally(items);
  const complete = phase === 'done' && !xray.waiting;
  const groups = FOUND.map((group) => ({ ...group, items: found.filter((item) => groupOf(item) === group.id) })).filter((group) => group.items.length);
  const worst = groups[0]?.items[0];
  return (
    <>
      <header className="outcome" data-level={worst ? levelIn(worst) : 'minimal'}>
        <Sign level={worst ? levelIn(worst) : 'minimal'} picture={worst ? pictureIn(worst) : 'page'} className="large" />
        <div>
          <h1>{headline(counts, complete).split(/(?<=\.) /).map((sentence) => <span key={sentence}>{sentence} </span>)}</h1>
          {counts.unsaid ? <p className="because">{unsaidLine(counts)}</p> : null}
          {complete ? (
            <p className="status">{searchedLine({ total: xray.total, checked: counts.checked, candidates: candidates.length, more: xray.more, unread: xray.unread, seconds: xray.seconds })}</p>
          ) : <p className="next">The X-ray stopped early: {counts.checked} of {candidates.length} tickets are checked. <button type="button" className="button" onClick={xray.resume}>Go on</button></p>}
        </div>
      </header>
      {groups.map((group) => <Group key={group.id} {...group} />)}
      <Ordinary results={xray.results} />
      <section className="own-backlog">
        <h2>In Jira, it reads your own backlog</h2>
        <p>One click searches every work item you can see. What it finds can go straight into the AI Act register.</p>
        <p className="next"><a className="button" href={INSTALL}>Install the app</a><button type="button" className="button second" onClick={xray.start}>X-ray again</button></p>
      </section>
      <InJira xray={xray} />
      <p className="note">The X-ray reads the title and description of each ticket. AI that nobody wrote down stays invisible. Legal information, not legal advice.</p>
    </>
  );
}

/** What was found of one kind. Each ticket opens with its full answer. */
function Group({ id, name, says, items }) {
  return (
    <section className="group" data-level={LEVEL[id]}>
      <header>
        <Sign level={LEVEL[id]} picture="ai" />
        <h2>{name} <span>{items.length}</span></h2>
        <p>{says}</p>
      </header>
      <ul>
        {items.map((item) => {
          const law = lawOf(item);
          return (
            <li key={item.key} data-testid="xray-finding">
              <h3><a href={`#${item.key}`}>{item.summary}</a> <span className="key">{item.key}</span>{item.saysAi === false ? <span className="unsaid">Never says “AI”</span> : null}</h3>
              {item.quote ? <p className="quote">“{item.quote.before}<mark>{item.quote.phrase}</mark>{item.quote.after}”</p> : null}
              {law ? <p className="law">{law.provision}{id === 'prohibited' && law.text ? <>: “{law.text}”</> : null}</p> : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The tickets with nothing to do, for whoever wants to see them too. */
function Ordinary({ results }) {
  const rest = BACKLOG.filter(({ key }) => !['prohibited', 'high', 'gpai', 'transparency', 'question'].includes(groupOf(results[key])));
  const kinds = [
    ['AI with only the general duties', ({ key }) => groupOf(results[key]) === 'general'],
    ['No AI in them', ({ key }) => groupOf(results[key]) !== 'general'],
  ].map(([name, test]) => [name, rest.filter(test)]).filter(([, tickets]) => tickets.length);
  return (
    <details className="ordinary">
      <summary>See the {rest.length} ordinary tickets</summary>
      {kinds.map(([name, tickets]) => (
        <section key={name}>
          <h3>{name}</h3>
          <ul className="tickets">{tickets.map(({ id, key, summary }) => <li key={id}><a href={`#${id}`}><span>{key}</span> {summary}</a></li>)}</ul>
        </section>
      ))}
    </details>
  );
}

/** The same result in the app's own card, drawn when somebody asks for it. */
function InJira({ xray }) {
  const [open, setOpen] = useState(false);
  const { total, candidates, results, order, target, read, unread, seconds, phase } = xray;
  return (
    <details onToggle={({ target: { open: now } }) => { if (now) setOpen(true); }}>
      <summary>See it the way Jira shows it</summary>
      <div className="feature">{open ? <Xray invoke={invoke} onReload={() => {}} canSave={false} initial={{ phase, total, candidates, results, order, target, read, unread, seconds }} /> : null}</div>
    </details>
  );
}
