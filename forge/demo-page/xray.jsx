import React, { useLayoutEffect, useRef, useState } from 'react';
import { surfaceError } from '../src/frontend/components/model.js';
import { Xray } from '../src/frontend/features/Xray.jsx';
import { groupOf, GROUPS, headline, lawOf, progressLine, searchedLine, tally, unsaidLine } from '../src/frontend/features/xrayModel.js';
import { useXray } from '../src/frontend/features/xrayRun.js';
import { BACKLOG } from './backlog.js';
import { INSTALL } from './links.js';
import { morph, useNamesWhileShown } from './morph.js';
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
  const section = useRef(null);
  const now = screenOf(xray);
  const [shown, show] = useState(now);
  // Only the result comes a moment later than the X-ray has it, so that the finds can go from the list to their places.
  const screen = shown === 'reading' && now === 'result' && !hidden ? shown : now;
  useLayoutEffect(() => {
    if (shown === now) return;
    if (screen === now) show(now); else sortFinds(section.current, () => show(now));
  }, [shown, now, screen]);
  useFromTop(screen, !hidden);
  useNamesWhileShown(hidden);
  const Screen = { before: Tickets, reading: Tickets, result: Result, 'no answer': NoAnswer }[screen];
  return <section className="xray" hidden={hidden} ref={section} onClick={markRow}><Screen xray={xray} /></section>;
}
/** Marks the row of the ticket that is opened, which turns into its card (screens.css). */
function markRow({ target, currentTarget }) {
  const row = target.closest('a')?.closest('li');
  if (!row) return;
  currentTarget.querySelector('[data-opened]')?.removeAttribute('data-opened');
  row.dataset.opened = '';
}
const screenOf = ({ phase, items }) => {
  if (phase === 'closed') return 'before';
  if (phase === 'searching' || phase === 'checking') return 'reading';
  return tally(items).checked ? 'result' : 'no answer';
};

/** The finds in view leave the list for their places in the result. Their words get the name and not the link, which would take no click while it moves. */
function sortFinds(section, change) {
  const list = section.querySelector('.backlog');
  const { top, bottom } = list.getBoundingClientRect();
  const found = [...list.querySelectorAll('li[data-level] a')].filter((link) => {
    const box = link.getBoundingClientRect();
    return box.top >= top && box.bottom <= Math.min(bottom, window.innerHeight);
  }).map((link) => link.getAttribute('href'));
  const name = (words, href) => words?.style.setProperty('--find', `find-${href.slice(1)}`);
  for (const href of found) name(list.querySelector(`a[href="${href}"] b`), href);
  morph('xray', change, () => found.forEach((href) => name(section.querySelector(`.group a[href="${href}"] b`), href)));
}

/** The tickets with one button. The same list stays while the X-ray reads it, so that nothing blinks when it starts. */
function Tickets({ xray }) {
  const [all, setAll] = useState(false);
  if (xray.phase !== 'closed') return <><Progress xray={xray} /><Backlog results={xray.results} candidates={xray.candidates} cut reading /></>;
  return (
    <>
      <div className="intro">
        <h1>What AI is hiding in this backlog?</h1>
        <p className="lead">Try it on {BACKLOG.length} tickets of a made-up web shop. In Jira, it reads your own.</p>
        <p className="next"><button type="button" className="button big" onClick={xray.start}>X-ray my backlog</button></p>
      </div>
      <Backlog results={{}} cut={!all} />
      {all ? null : <p className="all"><button type="button" className="button second" onClick={() => setAll(true)}>See all {BACKLOG.length} tickets</button></p>}
    </>
  );
}

/** Before the X-ray the list ends in a fade. The rows below it are not there, so the keyboard does not get lost in them. */
const AT_FIRST = BACKLOG.slice(0, 16);
/**
 * The tickets as a plain list. While the X-ray reads, the list moves on with it: the light stays in view, a ticket about AI gets
 * its sign, and one that has nothing to do steps back.
 * @param {{ results: object, cut?: boolean, reading?: boolean, candidates?: object[] }} props `candidates`: what the search left
 */
function Backlog({ results, cut, reading, candidates }) {
  const list = useRef(null);
  const last = reading ? BACKLOG.findLastIndex(({ key }) => results[key]) : -1;
  useLayoutEffect(() => {
    if (last < 0) return;
    const [box, row] = [list.current.parentElement, list.current.children[last]];
    const at = row.offsetTop + row.offsetHeight;
    const up = Math.max(0, Math.min(at - box.clientHeight * .55, list.current.offsetHeight + 24 - box.clientHeight));
    box.style.setProperty('--up', `${-up}px`);
    box.style.setProperty('--at', `${at - up}px`);
  }, [last]);
  const could = candidates?.length ? new Set(candidates.map(({ key }) => key)) : null;
  return (
    <div className="backlog" data-cut={cut ? '' : undefined} data-reading={reading ? '' : undefined}>
      <ul ref={list}>
        {(cut && !reading ? AT_FIRST : BACKLOG).map(({ id, key, summary }) => {
          const level = results[key] ? levelIn(results[key]) : null;
          const found = level && level !== 'minimal';
          return (
            <li key={id} data-level={found ? level : undefined} data-out={could && !found && (results[key] || !could.has(key)) ? '' : undefined}>
              <a href={`#${id}`}><span>{key}</span> <b>{summary}</b></a>
              {found ? <Sign level={level} picture={pictureIn(results[key])} /> : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Progress({ xray: { phase, total, target, items, found } }) {
  const words = phase === 'searching' ? `Searching ${BACKLOG.length} tickets.` : progressLine({ total, toCheck: target, done: items.length, found: found.length });
  return (
    <div className="intro reading">
      <h1>Reading {BACKLOG.length} tickets…</h1>
      <p className="lead" role="status">{words}</p>
      <div className="progress" role="progressbar" aria-label="Tickets checked" aria-valuemin={0} aria-valuemax={target || 1} aria-valuenow={items.length}><span style={{ transform: `scaleX(${target ? items.length / target : 0})` }} /></div>
    </div>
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
      {groups.map((group, i) => <Group key={group.id} at={i} {...group} />)}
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

/** The words that decide are marked when their row comes into view, like with a marker. */
const markInView = (row) => {
  const mark = row?.querySelector('mark');
  if (!mark || !window.IntersectionObserver) return;
  mark.dataset.waits = '';
  const watch = new IntersectionObserver(([{ isIntersecting }]) => { if (isIntersecting) { delete mark.dataset.waits; watch.disconnect(); } }, { rootMargin: '0px 0px -12% 0px' });
  watch.observe(row);
};

/** What was found of one kind. Each ticket opens with its full answer. A single word would say little, so it gets no mark. */
function Group({ id, at, name, says, items }) {
  return (
    <section className="group arrive" data-level={LEVEL[id]} style={{ '--i': at + 2 }}>
      <header>
        <Sign level={LEVEL[id]} picture="ai" />
        <h2>{name} <span>{items.length}</span></h2>
        <p>{says}</p>
      </header>
      <ul>
        {items.map((item) => {
          const law = lawOf(item);
          return (
            <li key={item.key} data-testid="xray-finding" ref={markInView}>
              <h3><a href={`#${item.key}`}><b>{item.summary}</b></a> <span className="key">{item.key}</span>{item.saysAi === false ? <span className="unsaid">Never says “AI”</span> : null}</h3>
              {item.quote ? <p className="quote">“{item.quote.before}{/\s/.test(item.quote.phrase.trim()) ? <mark>{item.quote.phrase}</mark> : item.quote.phrase}{item.quote.after}”</p> : null}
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
