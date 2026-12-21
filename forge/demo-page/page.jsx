import React, { useCallback, useEffect, useRef, useState } from 'react';
import { displayLabel, riskStyle, viewState } from '../src/frontend/components/model.js';
import { INSTALL, PRIVACY, SOURCE } from './links.js';
import { Panel } from './panel.jsx';
import { saved } from './saved.js';
import { Ticket } from './ticket.jsx';
import { OWN, TICKETS } from './tickets.js';
import { Trace } from './trace.jsx';

const byId = (id) => TICKETS.find((ticket) => ticket.id === id) ?? (id === OWN.id ? OWN : TICKETS[0]);
const inAddress = () => byId(typeof window === 'undefined' ? '' : decodeURIComponent(window.location.hash.slice(1)));
const labelOf = (verdict) => displayLabel(verdict.label, verdict.plain_label);
const textOf = ({ summary, description }) => ({ summary, description });

/** What the page itself needs from the panel's answer: the verdict, and the words of the ticket to mark. */
function answerIn({ result }) {
  const { verdict = null, system } = result ?? {};
  // Before a verdict, the words ActPath has understood so far are marked instead.
  return { verdict, words: verdict?.triggers ?? (system?.understood ?? []).map(({ phrase }) => ({ quote: phrase })) };
}
/** The saved answer to an example, as the app's resolver would return it. */
function savedReply({ summary, description }) {
  const request = { description: `${summary}\n\n${description}` };
  const result = saved.answerTo(request);
  return result ? { ok: true, result, request } : null;
}

export function Page() {
  const [ticket, setTicket] = useState(inAddress);
  const [shown, setShown] = useState({ text: textOf(ticket), variant: 'original', run: 0 });
  // The first ticket opens with its saved answer, while the service is asked for a new one.
  const [first] = useState(() => savedReply(ticket));
  const [answer, setAnswer] = useState(() => first && answerIn(viewState(first)));
  const [before, setBefore] = useState(null);
  const [labels, setLabels] = useState(() => Object.fromEntries(TICKETS.map(({ id, expect }) => [id, expect.label])));
  const workspace = useRef(null);

  const check = useCallback((text, variant) => {
    setAnswer(null);
    setShown(({ run }) => ({ text, variant, run: run + 1 }));
  }, []);
  const open = useCallback((next) => { setTicket(next); setBefore(null); check(textOf(next), 'original'); }, [check]);

  useEffect(() => {
    const follow = () => {
      open(inAddress());
      if (window.matchMedia('(max-width: 899px)').matches) workspace.current?.scrollIntoView({ block: 'start' });
    };
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  }, [open]);

  const onAnswer = useCallback((view) => {
    const { verdict, words } = answerIn(view);
    setAnswer({ verdict, words });
    if (verdict && ticket !== OWN && shown.variant === 'original') setLabels((all) => ({ ...all, [ticket.id]: labelOf(verdict) }));
  }, [ticket, shown.variant]);

  const change = () => {
    if (shown.variant === 'changed') { setBefore(null); check(textOf(ticket), 'original'); return; }
    setBefore(answer?.verdict ?? null);
    check({ ...textOf(ticket), ...textOf({ summary: ticket.summary, ...ticket.change }) }, 'changed');
  };

  const blank = !shown.text.summary.trim() && !shown.text.description.trim();
  return (
    <div className="page">
      <header className="rail">
        <Rail open={ticket.id} labels={labels} />
      </header>
      <main className="work" ref={workspace}>
        <section className="ticket-column" aria-label="The ticket">
          <Ticket key={`${ticket.id}`} ticketKey={ticket.key} text={shown.text} triggers={answer?.words} blank={blank}
            onCheck={(text) => { setBefore(null); check(text, 'edited'); }} />
          {ticket.change ? (
            <WhatIf ticket={ticket} variant={shown.variant} onChange={change} before={before} after={shown.variant === 'changed' ? answer?.verdict : null} />
          ) : null}
          <InstalledOnly />
        </section>
        <section className="panel-column" aria-label="The answer">
          <Panel key={`${ticket.id}:${shown.run}`} ticketKey={ticket.key} text={shown.text} blank={blank} saved={shown.run ? null : first} onAnswer={onAnswer} />
        </section>
        <Trace area={workspace} answer={answer} />
      </main>
    </div>
  );
}

function Rail({ open, labels }) {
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
                <a href={`#${id}`} aria-current={id === open ? 'true' : undefined}><span>{summary}</span><Risk label={labels[id]} /></a>
              </li>
            ))}
          </ul>
          <a className="write" href={`#${OWN.id}`} aria-current={open === OWN.id ? 'true' : undefined}>Write your own ticket</a>
        </nav>
      </div>
      <div className="facts">
        <p>What you type goes to the ActPath service in Frankfurt to be checked. It isn’t stored or logged, and no AI model reads it. <a href={PRIVACY}>Privacy</a></p>
        <p><a href={INSTALL}>Install the app</a> on your Jira and Confluence site. You need to be a site admin.</p>
        <p><a href={SOURCE}>Read the source</a> on GitHub.</p>
      </div>
    </>
  );
}

/** A verdict in one or two words with its colour, as in the lists of the app. No label: ActPath asks a question first. */
function Risk({ label }) {
  return <span className="risk" data-risk={label ?? undefined}>{label ? riskStyle(label).short : 'Asks first'}</span>;
}

function WhatIf({ ticket, variant, onChange, before, after }) {
  return (
    <div className="what-if">
      <h3>Change one fact</h3>
      <button type="button" className="ask" onClick={onChange}>{variant === 'changed' ? 'Back to the original ticket' : ticket.change.ask}</button>
      {before && after ? <p className="moved"><Risk label={labelOf(before)} /> <span aria-hidden="true" className="to" /><span className="hidden">became</span> <Risk label={labelOf(after)} /></p> : null}
    </div>
  );
}

function InstalledOnly() {
  return (
    <div className="installed">
      <h3>Only in the installed app</h3>
      <p>This page is a preview of one panel, and it saves nothing. On your own site ActPath also:</p>
      <ul>
        <li>saves the verdict on the work item, with a log of every decision</li>
        <li>lists every AI system in an AI Act register</li>
        <li>reads linked epics and pages through Teamwork Graph</li>
        <li>answers in chat as a Rovo agent, and to other AI tools over MCP</li>
        <li>keeps a risky work item from being closed without a review</li>
      </ul>
    </div>
  );
}
