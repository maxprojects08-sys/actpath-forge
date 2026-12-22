import React, { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { displayLabel, riskStyle, viewState } from '../src/frontend/components/model.js';
import { BeatTheLaw } from '../src/frontend/features/BeatTheLaw.jsx';
import { Xray } from '../src/frontend/features/Xray.jsx';
import { BACKLOG } from './backlog.js';
import { BacklogWall, useOverheard } from './backlog-wall.jsx';
import { Flood } from './flood.jsx';
import { INSTALL, MEASURED, PRIVACY, SOURCE } from './links.js';
import { Panel } from './panel.jsx';
import { saved } from './saved.js';
import { levelOf, pictureOf, Sign } from './signs.jsx';
import { Ticket } from './ticket.jsx';
import { changed, EPICS, OWN, TICKETS } from './tickets.js';

/** The places that are not a ticket: two features of the app's register. */
const XRAY = { id: 'xray', feature: true };
const QUIZ = { id: 'quiz', feature: true };
const PLACES = [...TICKETS, OWN, XRAY, QUIZ, ...BACKLOG, ...EPICS];
/** The place that an address such as https://…/#quiz opens. */
const placeAt = (address) => PLACES.find(({ id }) => id === address.split('#')[1]) ?? TICKETS[0];
const inAddress = () => placeAt(typeof window === 'undefined' ? '' : window.location.href);
const textOf = ({ summary, description, linked }) => ({ summary, description, linked });

/** Answers without a verdict, in the words of the list. */
const [ASKS_FIRST, NO_AI] = ['Asks first', 'No AI'];
/**
 * What the page itself needs from the panel's answer: the verdict's label (or `ASKS_FIRST` or `NO_AI`, or null when the
 * service gave none), its sign, the words of the ticket to mark, and the words that decided.
 */
function answerIn({ kind, result }) {
  const { verdict = null, system } = result ?? {};
  const label = verdict ? displayLabel(verdict.label, verdict.plain_label) : { question: ASKS_FIRST, 'not-ai': NO_AI }[kind] ?? null;
  const triggers = verdict?.triggers ?? [];
  const level = levelOf(label);
  return {
    label, level, triggers,
    picture: label === NO_AI ? 'page' : pictureOf(triggers.map(({ provision }) => provision), level),
    // Before a verdict, the words ActPath has understood so far are marked instead.
    words: verdict ? triggers : (system?.understood ?? []).map(({ phrase }) => ({ quote: phrase })),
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
  const [visited, setVisited] = useState(() => [ticket].filter(({ feature }) => feature));
  // The text the panel answers: null until the visitor has checked their own ticket.
  const [shown, setShown] = useState(() => ({ text: ticket === OWN ? null : textOf(ticket), variant: 'original', run: 0 }));
  // The text in the form, or null while the ticket is being read.
  const [draft, setDraft] = useState(() => (ticket === OWN ? textOf(OWN) : null));
  // The first ticket opens with its saved answer, while the service is asked for a new one.
  const [first] = useState(() => savedReply(ticket));
  const [answer, setAnswer] = useState(() => first && answerIn(viewState(first)));
  const [before, setBefore] = useState(null);
  const [labels, setLabels] = useState(() => Object.fromEntries(TICKETS.map(({ id, expect }) => [id, expect.label ?? ASKS_FIRST])));
  const [heard, listen] = useOverheard();
  const workspace = useRef(null);
  const clicked = useRef(null);

  // The visitor's own words are still there when they come back from an example. They are only kept in this tab.
  const own = useRef({ text: null, draft: textOf(OWN) });
  useEffect(() => { if (ticket === OWN) own.current = { text: shown.text, draft }; }, [ticket, shown.text, draft]);

  const check = useCallback((text, variant) => {
    setAnswer(null);
    setShown(({ run }) => ({ text, variant, run: run + 1 }));
  }, []);
  const open = useCallback((next) => {
    const kept = next === OWN ? own.current : { text: textOf(next), draft: null };
    if (next.feature) setVisited((all) => (all.includes(next) ? all : [...all, next]));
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
      window.scrollTo(0, history.state?.known && next.feature ? scrolled.current.get(next) ?? 0 : 0);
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
    window.scrollTo(0, 0);
  };

  const onAnswer = useCallback((view) => {
    const next = answerIn(view);
    setAnswer(next);
    if (next.label && ticket !== OWN && shown.variant === 'original') setLabels((all) => ({ ...all, [ticket.id]: next.label }));
  }, [ticket, shown.variant]);

  const checkDraft = (text) => {
    setDraft(null);
    if (shown.text && same(text, shown.text)) return;
    setBefore(answer);
    check({ ...text, linked: shown.text?.linked }, 'edited');
  };
  const change = () => {
    if (shown.variant !== 'original') { open(ticket); return; }
    setBefore(answer);
    check(textOf(changed(ticket)), 'changed');
  };

  const picture = draft ? 'pencil' : { original: ticket, changed: changed(ticket) }[shown.variant]?.picture ?? answer?.picture ?? 'ai';
  const sign = { level: draft ? 'open' : answer?.level ?? 'open', picture };
  const link = (id, ...also) => ({
    href: `#${id}`,
    'aria-current': [id, ...also].includes(ticket.id) ? 'true' : undefined,
    onClick: id === ticket.id ? (event) => { event.preventDefault(); reopen(); } : undefined,
  });
  return (
    <div className="page" data-level={ticket.feature ? 'dark' : sign.level}>
      <main ref={workspace}>
        <div className="stand" onClickCapture={(event) => { clicked.current = { ...middleOf(event), at: performance.now() }; }}>
          <Flood level={ticket.feature ? 'dark' : sign.level} clicked={clicked} />
          <Top link={link} />
          {ticket === XRAY ? <XrayStand heard={heard} /> : null}
          {ticket === QUIZ ? <QuizStand /> : null}
          {ticket.feature ? null : (
            <>
              <h1>Is the AI in this ticket legal in the EU?</h1>
              <Ticket key={ticket.id} ticketKey={ticket.key} type={ticket.type} text={shown.text} words={answer?.words} draft={draft} onDraft={setDraft} onCheck={checkDraft} />
              <Verdict sign={sign} answer={draft ? null : answer} waiting={!draft && !answer} before={shown.variant === 'original' ? null : before}>
                {ticket.change && !draft ? <button type="button" className="button" onClick={change}>{shown.variant === 'original' ? ticket.change.ask : 'Back to the original ticket'}</button> : null}
              </Verdict>
              <Board link={link} labels={labels} within={ticket.of} />
            </>
          )}
        </div>
        <div className="side">
          {visited.includes(XRAY) ? <BacklogXray hidden={ticket !== XRAY} invoke={listen} /> : null}
          {visited.includes(QUIZ) ? <Quiz hidden={ticket !== QUIZ} /> : null}
          {ticket.feature ? null : <Panel check={`${ticket.id}:${shown.run}`} ticketKey={ticket.key} text={shown.text} editing={Boolean(draft)} saved={shown.run ? null : first} onAnswer={onAnswer} />}
        </div>
      </main>
      <Facts />
    </div>
  );
}

const same = (a, b) => a.summary === b.summary && a.description === b.description;
/** Where a click came from: the middle of the sign or the button, also when the keyboard pressed it. */
function middleOf({ target }) {
  const box = (target.closest('a, button') ?? target).getBoundingClientRect();
  const part = target.closest('a')?.querySelector('.sign')?.getBoundingClientRect() ?? box;
  return { x: part.left + part.width / 2, y: part.top + part.height / 2 };
}

/** ActPath's icon in the colour of the text around it. */
const Mark = () => (
  <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
    <circle cx="5" cy="18" r="2.5" /><circle cx="12" cy="7" r="2.5" fill="currentColor" /><circle cx="19" cy="16" r="2.5" /><path d="M6.4 16 10.7 9.1M13.4 9.2 17.7 14" strokeLinecap="round" />
  </svg>
);

function Top({ link }) {
  return (
    <header className="top">
      <p className="brand"><Mark />ActPath <span>for Jira and Confluence</span></p>
      <nav aria-label="Parts of this page">
        <a {...link(TICKETS[0].id, ...TICKETS.map(({ id }) => id), OWN.id, ...EPICS.map(({ id }) => id))} onClick={undefined}>Tickets</a>
        <a {...link(XRAY.id, ...BACKLOG.map(({ id }) => id))}>Backlog X-ray</a>
        <a {...link(QUIZ.id)}>Quiz</a>
      </nav>
    </header>
  );
}

/** The answer at a glance: the sign, the verdict, and the words of the ticket that lead to it. */
function Verdict({ sign, answer, waiting, before, children }) {
  return (
    <div className="verdict" data-waiting={waiting ? '' : undefined}>
      <Sign key={`${sign.level} ${sign.picture}`} {...sign} className="large" />
      <div>
        <p className="word">{answer ? wordFor(answer.label) : waiting ? 'Checking…' : 'Not checked yet'}</p>
        <p className="because">{answer ? <Because answer={answer} /> : null}</p>
        {before && answer ? <p className="moved"><Sign level={before.level} picture={before.picture} /> Before: {wordFor(before.label)}</p> : null}
        {children}
      </div>
    </div>
  );
}
const wordFor = (label) => ({ [ASKS_FIRST]: 'One question first', [NO_AI]: 'No AI in this text' }[label] ?? (label ? riskStyle(label).short : 'No answer'));
function Because({ answer: { label, triggers, level } }) {
  if (label === ASKS_FIRST) return 'A fact is missing that changes the answer.';
  if (label === NO_AI) return 'The AI Act is about AI systems.';
  if (!label) return null;
  const phrases = [...new Set(triggers.filter(({ provision }) => pictureOf([provision], level) !== 'ai').map(({ phrase }) => phrase))];
  if (!phrases.length) return riskStyle(label).meaning;
  return <>{phrases.join(' ').includes(' ') ? 'The words that decide' : 'The word that decides'}: “{phrases.join('” and “')}”</>;
}

/** The tickets as a board of signs, as at the gate of a building site. */
function Board({ link, labels, within }) {
  return (
    <nav className="board" aria-label="Tickets">
      <ul>
        {TICKETS.map(({ id, name, picture, summary }) => (
          <li key={id}>
            <a {...link(id)} title={summary} aria-current={within === id ? 'true' : link(id)['aria-current']}>
              <Sign level={levelOf(labels[id])} picture={picture} /><span>{name}</span><span className="hidden">: {summary}. {wordFor(labels[id])}</span>
            </a>
          </li>
        ))}
      </ul>
      <a className="button write" {...link(OWN.id)}><Sign picture="pencil" /><span>Write your own ticket</span></a>
    </nav>
  );
}

function XrayStand({ heard }) {
  return (
    <>
      <h1>What AI is hiding in this backlog?</h1>
      <p className="lead">{BACKLOG.length} work items of a web shop, written for this page. Start the X-ray, and each one that the AI Act cares about gets its sign.</p>
      <BacklogWall heard={heard} />
    </>
  );
}
/** The app's X-ray of a whole backlog. It searches the example backlog, and the service checks what it finds. */
function BacklogXray({ hidden, invoke }) {
  return (
    <section className="feature" aria-label="Backlog X-ray" hidden={hidden}>
      <Xray invoke={invoke} onReload={() => {}} canSave={false} />
      <p className="note">The answers are live. In the installed app, the X-ray is at the top of the AI Act register. It searches every work item you can see and can add what it finds to the register.</p>
    </section>
  );
}

const BANNED = [['puppet', 'Manipulating people'], ['hook', 'Exploiting the vulnerable'], ['score', 'Social scoring'], ['police', 'Predicting who will commit a crime'],
  ['faces', 'Scraping faces off the internet'], ['mood', 'Reading emotions at work or school'], ['finger', 'Sorting people by their biometrics'], ['camera', 'Live face recognition by the police']];
function QuizStand() {
  return (
    <>
      <h1>Can you spot a banned AI?</h1>
      <p className="lead">Article 5 of the AI Act bans these uses, most of them with narrow exceptions. The quiz is about where the line runs.</p>
      <ul className="banned">{BANNED.map(([picture, name]) => <li key={picture}><Sign level="prohibited" picture={picture} />{name}</li>)}</ul>
    </>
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

/** What a visitor may ask about the page: what it is, what happens to their words, and where the real thing is. */
function Facts() {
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
      </section>
    </footer>
  );
}
