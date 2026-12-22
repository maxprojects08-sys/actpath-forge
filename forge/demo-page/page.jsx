import React, { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { displayLabel, riskStyle, viewState } from '../src/frontend/components/model.js';
import { BeatTheLaw } from '../src/frontend/features/BeatTheLaw.jsx';
import { Xray } from '../src/frontend/features/Xray.jsx';
import { BACKLOG } from './backlog.js';
import { INSTALL, MEASURED, PRIVACY, SOURCE } from './links.js';
import { Panel } from './panel.jsx';
import { saved } from './saved.js';
import { invoke } from './stand-ins/forge-bridge.js';
import { Ticket } from './ticket.jsx';
import { changed, EPICS, OWN, TICKETS } from './tickets.js';
import { Trace } from './trace.jsx';

/** The places that are not a ticket: two features of the app's register. */
const XRAY = { id: 'xray', Feature: BacklogXray };
const QUIZ = { id: 'quiz', Feature: Quiz };
const PLACES = [...TICKETS, OWN, XRAY, QUIZ, ...BACKLOG, ...EPICS];
/** The place that an address such as https://…/#quiz opens. */
const placeAt = (address) => PLACES.find(({ id }) => id === address.split('#')[1]) ?? TICKETS[0];
const inAddress = () => placeAt(typeof window === 'undefined' ? '' : window.location.href);
const textOf = ({ summary, description, linked }) => ({ summary, description, linked });

/** Answers without a verdict, in the words of the list. */
const [ASKS_FIRST, NO_AI] = ['Asks first', 'No AI'];
/**
 * What the page itself needs from the panel's answer: the verdict, the words of the ticket to mark, and the answer in a
 * word or two for the list (`label`, null when the service gave none).
 */
function answerIn({ kind, result }) {
  const { verdict = null, system } = result ?? {};
  return {
    verdict,
    // Before a verdict, the words ActPath has understood so far are marked instead.
    words: verdict?.triggers ?? (system?.understood ?? []).map(({ phrase }) => ({ quote: phrase })),
    label: verdict ? displayLabel(verdict.label, verdict.plain_label) : { question: ASKS_FIRST, 'not-ai': NO_AI }[kind] ?? null,
  };
}
/** The saved answer to an example, as the app's resolver would return it. With linked work, the app has to read that first. */
function savedReply({ summary, description, linked }) {
  if (linked) return null;
  const request = { description: `${summary}\n\n${description}`, all_duties: true };
  const result = saved.answerTo(request);
  return result ? { ok: true, result, request } : null;
}

export function Page() {
  const [ticket, setTicket] = useState(inAddress);
  // The X-ray and the quiz stay as they were left, and an X-ray goes on, while the visitor looks at a ticket.
  const [visited, setVisited] = useState(() => [ticket].filter(({ Feature }) => Feature));
  // The text the panel answers: null until the visitor has checked their own ticket.
  const [shown, setShown] = useState(() => ({ text: ticket === OWN ? null : textOf(ticket), variant: 'original', run: 0 }));
  // The text in the form, or null while the ticket is being read.
  const [draft, setDraft] = useState(() => (ticket === OWN ? textOf(OWN) : null));
  // The first ticket opens with its saved answer, while the service is asked for a new one.
  const [first] = useState(() => savedReply(ticket));
  const [answer, setAnswer] = useState(() => first && answerIn(viewState(first)));
  const [before, setBefore] = useState(null);
  const [labels, setLabels] = useState(() => Object.fromEntries(TICKETS.map(({ id, expect }) => [id, expect.label ?? ASKS_FIRST])));
  const workspace = useRef(null);

  // The visitor's own words are still there when they come back from an example. They are only kept in this tab.
  const own = useRef({ text: null, draft: textOf(OWN) });
  useEffect(() => { if (ticket === OWN) own.current = { text: shown.text, draft }; }, [ticket, shown.text, draft]);

  const check = useCallback((text, variant) => {
    setAnswer(null);
    setShown(({ run }) => ({ text, variant, run: run + 1 }));
  }, []);
  const open = useCallback((next) => {
    const kept = next === OWN ? own.current : { text: textOf(next), draft: null };
    if (next.Feature) setVisited((all) => (all.includes(next) ? all : [...all, next]));
    setTicket(next); setBefore(null); setDraft(kept.draft); check(kept.text, 'original');
  }, [check]);

  const scrolled = useRef(new Map());
  useEffect(() => {
    const { history } = window;
    // The browser would scroll before the page has drawn what belongs there.
    history.scrollRestoration = 'manual';
    const remember = () => history.replaceState({ known: true }, '');
    remember();
    const follow = ({ oldURL }) => {
      scrolled.current.set(placeAt(oldURL), window.scrollY);
      const next = inAddress();
      flushSync(() => open(next));
      // Back and Forward lead to an address this page has marked before; a link leads to a new one.
      if (history.state?.known && next.Feature) window.scrollTo(0, scrolled.current.get(next) ?? 0); else toStart(workspace.current);
      remember();
    };
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  }, [open]);
  /** A click on the link of the open ticket changes nothing in the address: go back to its text, or to an empty form. */
  const reopen = () => {
    if (ticket !== OWN) open(ticket);
    else if (draft) document.getElementById('own-words')?.focus();
    else setDraft(textOf(OWN));
    toStart(workspace.current);
  };

  const onAnswer = useCallback((view) => {
    const next = answerIn(view);
    setAnswer(next);
    if (next.verdict && ticket !== OWN && shown.variant === 'original') setLabels((all) => ({ ...all, [ticket.id]: next.label }));
  }, [ticket, shown.variant]);

  const checkDraft = (text) => {
    setDraft(null);
    if (shown.text && same(text, shown.text)) return;
    setBefore(answer?.label ?? null);
    check({ ...text, linked: shown.text?.linked }, 'edited');
  };
  const change = () => {
    if (shown.variant !== 'original') { open(ticket); return; }
    setBefore(answer?.label ?? null);
    check(textOf(changed(ticket)), 'changed');
  };

  return (
    <div className="page">
      <header className="rail">
        <Rail open={ticket.id} within={ticket.of ?? (BACKLOG.includes(ticket) ? XRAY.id : null)} labels={labels} onReopen={reopen} />
      </header>
      <main className="work" ref={workspace}>
        {visited.map(({ id, Feature }) => <Feature key={id} hidden={id !== ticket.id} />)}
        {ticket.Feature ? null : (
          <>
            <section className="ticket-column" aria-label="The ticket">
              <Ticket key={ticket.id} ticketKey={ticket.key} type={ticket.type} text={shown.text} words={answer?.words} draft={draft} onDraft={setDraft} onCheck={checkDraft} />
              {draft ? null : <Change ticket={ticket} original={shown.variant === 'original'} onChange={change} before={before} answer={answer} />}
              <InstalledOnly />
            </section>
            <section className="panel-column" aria-label="The answer">
              <Panel check={`${ticket.id}:${shown.run}`} ticketKey={ticket.key} text={shown.text} editing={Boolean(draft)} saved={shown.run ? null : first} onAnswer={onAnswer} />
            </section>
            <Trace area={workspace} answer={draft ? null : answer} />
          </>
        )}
      </main>
    </div>
  );
}

const same = (a, b) => a.summary === b.summary && a.description === b.description;
/** The start of what was opened. On a phone that is below the list, so a tap on the list goes down to it. */
function toStart(workspace) {
  if (window.matchMedia('(max-width: 899px)').matches) workspace?.scrollIntoView({ block: 'start' }); else window.scrollTo(0, 0);
}

/** `within`: a work item of the backlog and an epic have no line of their own here, so the place they belong to is marked. */
function Rail({ open, within, labels, onReopen }) {
  const link = (id) => ({
    href: `#${id}`,
    'aria-current': id === open || id === within ? 'true' : undefined,
    onClick: id === open ? (event) => { event.preventDefault(); onReopen(); } : undefined,
  });
  return (
    <>
      <div className="intro">
        <p className="brand"><img src="/forge/static/icons/actpath.svg" alt="" width="28" height="28" />ActPath<span>for Jira and Confluence</span></p>
        <h1>Is the AI in this ticket legal in the EU?</h1>
        <p className="lead">Open a ticket, or write one: what the AI does, who uses it and who it is about. This is the app’s own Jira panel, with nothing to install.</p>
        <nav aria-label="Tickets">
          <ul className="tickets">
            {TICKETS.map(({ id, summary }) => (
              <li key={id}>
                <a {...link(id)}><span>{summary}</span><Risk label={labels[id]} /></a>
              </li>
            ))}
          </ul>
          <a className="write" {...link(OWN.id)}>Write your own ticket</a>
          <a className="more" {...link(XRAY.id)}>X-ray a backlog of {BACKLOG.length} tickets</a>
          <a className="more" {...link(QUIZ.id)}>Play: can you spot a banned AI?</a>
        </nav>
      </div>
      <div className="facts">
        <p>What you type goes to the ActPath service in Frankfurt to be checked. It isn’t stored or logged, and no AI model reads it. <a href={PRIVACY}>Privacy</a></p>
        <p><a href={INSTALL}>Install the app</a> on your Jira and Confluence site. You need to be a site admin.</p>
        <p><a href={SOURCE}>Read the source</a> and <a href={MEASURED}>the test results</a>.</p>
      </div>
    </>
  );
}

/** An answer in one or two words, with the colour of a verdict as in the lists of the app. */
function Risk({ label }) {
  return [ASKS_FIRST, NO_AI].includes(label) ? <span className="risk">{label}</span> : <span className="risk" data-risk={label}>{riskStyle(label).short}</span>;
}

/** One changed fact, and what it did to the answer. A visitor's own edit counts as one too. */
function Change({ ticket, original, onChange, before, answer }) {
  const moved = before && !original && (!answer || answer.label);
  if (!ticket.change && !moved) return null;
  return (
    <div className="what-if">
      <h3>{ticket.change ? ticket.change.heading ?? 'Change one fact' : 'After your edit'}</h3>
      {ticket.change ? <button type="button" className="ask" onClick={onChange}>{original ? ticket.change.ask : 'Back to the original ticket'}</button> : null}
      {moved ? (
        <p className="moved">
          <Risk label={before} /> <span aria-hidden="true" className="to" /><span className="hidden">became</span> {answer ? <Risk label={answer.label} /> : <span className="risk">…</span>}
        </p>
      ) : null}
    </div>
  );
}

/** The app's X-ray of a whole backlog. It searches the example backlog, and the service checks what it finds. */
function BacklogXray({ hidden }) {
  return (
    <section className="feature wide" aria-label="Backlog X-ray" hidden={hidden}>
      <Xray invoke={invoke} onReload={() => {}} canSave={false} />
      <p className="note">In the installed app, the X-ray is at the top of the AI Act register. It searches every work item you can see and can add what it finds to the register.</p>
      <h2>The backlog it searches here</h2>
      <p className="note">{BACKLOG.length} work items of a web shop, written for this page. The answers are live: they come from the ActPath service when you start the X-ray.</p>
      <ul className="backlog">
        {BACKLOG.map(({ id, key, summary }) => <li key={id}><a href={`#${id}`}><span>{key}</span> {summary}</a></li>)}
      </ul>
    </section>
  );
}

/** The app's quiz. It needs no ticket and asks the service nothing. */
function Quiz({ hidden }) {
  return (
    <section className="feature" aria-label="Quiz" hidden={hidden}>
      <BeatTheLaw open counts={false} />
      <p className="note">In the installed app, this quiz is at the top of the AI Act register and counts the rounds of the whole site. This page keeps no scores.</p>
    </section>
  );
}

function InstalledOnly() {
  return (
    <div className="installed">
      <h3>Only in the installed app</h3>
      <p>This page is a preview, and it saves nothing. On your own site ActPath also:</p>
      <ul>
        <li>saves the verdict on the work item, with a log of every decision</li>
        <li>lists every AI system in an AI Act register</li>
        <li>reads your own linked epics, comments and pages through Teamwork Graph</li>
        <li>answers in chat as a Rovo agent, and to other AI tools over MCP</li>
        <li>can keep a risky work item from being closed without a review</li>
      </ul>
    </div>
  );
}
