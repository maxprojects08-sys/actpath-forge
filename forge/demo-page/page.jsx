import React, { useCallback, useEffect, useRef, useState } from 'react';
import { displayLabel, riskStyle, viewState } from '../src/frontend/components/model.js';
import { BeatTheLaw } from '../src/frontend/features/BeatTheLaw.jsx';
import { Xray } from '../src/frontend/features/Xray.jsx';
import { BACKLOG } from './backlog.js';
import { INSTALL, MEASURED, PRIVACY, SOURCE } from './links.js';
import { Panel } from './panel.jsx';
import { saved } from './saved.js';
import { invoke } from './stand-ins/forge-bridge.js';
import { Ticket } from './ticket.jsx';
import { changed, OWN, TICKETS } from './tickets.js';
import { Trace } from './trace.jsx';

/** The places that are not a ticket: two features of the app's register. */
const XRAY = { id: 'xray', Feature: BacklogXray };
const QUIZ = { id: 'quiz', Feature: Quiz };
const byId = (id) => [...TICKETS, OWN, XRAY, QUIZ, ...BACKLOG].find((place) => place.id === id) ?? TICKETS[0];
const inAddress = () => byId(typeof window === 'undefined' ? '' : window.location.hash.slice(1));
const labelOf = (verdict) => displayLabel(verdict.label, verdict.plain_label);
const textOf = ({ summary, description, linked }) => ({ summary, description, linked });

/** What the page itself needs from the panel's answer: the verdict, and the words of the ticket to mark. */
function answerIn({ result }) {
  const { verdict = null, system } = result ?? {};
  // Before a verdict, the words ActPath has understood so far are marked instead.
  return { verdict, words: verdict?.triggers ?? (system?.understood ?? []).map(({ phrase }) => ({ quote: phrase })) };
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
  const { Feature } = ticket;
  // The text the panel answers: null until the visitor has checked their own ticket.
  const [shown, setShown] = useState(() => ({ text: ticket === OWN ? null : textOf(ticket), variant: 'original', run: 0 }));
  // The text in the form, or null while the ticket is being read.
  const [draft, setDraft] = useState(() => (ticket === OWN ? textOf(OWN) : null));
  // The first ticket opens with its saved answer, while the service is asked for a new one.
  const [first] = useState(() => savedReply(ticket));
  const [answer, setAnswer] = useState(() => first && answerIn(viewState(first)));
  const [before, setBefore] = useState(null);
  const [labels, setLabels] = useState(() => Object.fromEntries(TICKETS.map(({ id, expect }) => [id, expect.label])));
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
    setTicket(next); setBefore(null); setDraft(kept.draft); check(kept.text, 'original');
  }, [check]);

  useEffect(() => {
    const follow = () => { open(inAddress()); toTicket(workspace.current); };
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  }, [open]);
  /** A click on the link of the open ticket changes nothing in the address: go back to its text, or to an empty form. */
  const reopen = () => {
    if (ticket !== OWN) open(ticket);
    else if (draft) document.getElementById('own-words')?.focus();
    else setDraft(textOf(OWN));
    toTicket(workspace.current);
  };

  const onAnswer = useCallback((view) => {
    const { verdict, words } = answerIn(view);
    setAnswer({ verdict, words });
    if (verdict && ticket !== OWN && shown.variant === 'original') setLabels((all) => ({ ...all, [ticket.id]: labelOf(verdict) }));
  }, [ticket, shown.variant]);

  const checkDraft = (text) => {
    setDraft(null);
    if (shown.text && same(text, shown.text)) return;
    setBefore(answer?.verdict ?? null);
    check({ ...text, linked: shown.text?.linked }, 'edited');
  };
  const change = () => {
    if (shown.variant !== 'original') { open(ticket); return; }
    setBefore(answer?.verdict ?? null);
    check(textOf(changed(ticket)), 'changed');
  };

  return (
    <div className="page">
      <header className="rail">
        <Rail open={ticket.id} inBacklog={BACKLOG.includes(ticket)} labels={labels} onReopen={reopen} />
      </header>
      <main className="work" ref={workspace}>
        {Feature ? <Feature /> : (
          <>
            <section className="ticket-column" aria-label="The ticket">
              <Ticket key={ticket.id} ticketKey={ticket.key} text={shown.text} words={answer?.words} draft={draft} onDraft={setDraft} onCheck={checkDraft} />
              {draft ? null : <Change ticket={ticket} original={shown.variant === 'original'} onChange={change} before={before} after={answer?.verdict} />}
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
/** On a phone the ticket is below the list, so a tap on the list goes down to it. */
function toTicket(workspace) {
  if (window.matchMedia('(max-width: 899px)').matches) workspace?.scrollIntoView({ block: 'start' });
}

function Rail({ open, inBacklog, labels, onReopen }) {
  const link = (id) => ({
    href: `#${id}`,
    // A work item of the backlog has no line of its own here, so the way back to the backlog is marked.
    'aria-current': id === open || (id === XRAY.id && inBacklog) ? 'true' : undefined,
    onClick: id === open ? (event) => { event.preventDefault(); onReopen(); } : undefined,
  });
  return (
    <>
      <div className="intro">
        <p className="brand"><img src="/forge/static/icons/actpath.svg" alt="" width="28" height="28" />ActPath<span>for Jira and Confluence</span></p>
        <h1>Is the AI in this ticket legal in the EU?</h1>
        <p className="lead">Open a ticket, or write one and try to get it past the EU AI Act. This is the app’s own Jira panel, with nothing to install.</p>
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

/** A verdict in one or two words with its colour, as in the lists of the app. No label: ActPath asks a question first. */
function Risk({ label }) {
  return <span className="risk" data-risk={label ?? undefined}>{label ? riskStyle(label).short : 'Asks first'}</span>;
}

/** One changed fact, and what it did to the verdict. A visitor's own edit counts as one too. */
function Change({ ticket, original, onChange, before, after }) {
  const moved = before && !original;
  if (!ticket.change && !moved) return null;
  return (
    <div className="what-if">
      <h3>{ticket.change ? 'Change one fact' : 'After your edit'}</h3>
      {ticket.change ? <button type="button" className="ask" onClick={onChange}>{original ? ticket.change.ask : 'Back to the original ticket'}</button> : null}
      {moved ? (
        <p className="moved">
          <Risk label={labelOf(before)} /> <span aria-hidden="true" className="to" /><span className="hidden">became</span> {after ? <Risk label={labelOf(after)} /> : <span className="risk">…</span>}
        </p>
      ) : null}
    </div>
  );
}

/** The app's X-ray of a whole backlog. It searches the example backlog, and the service checks what it finds. */
function BacklogXray() {
  return (
    <section className="feature wide" aria-label="Backlog X-ray">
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
function Quiz() {
  return (
    <section className="feature" aria-label="Quiz">
      <BeatTheLaw open />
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
