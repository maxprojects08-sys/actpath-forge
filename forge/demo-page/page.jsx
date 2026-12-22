import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { viewState } from '../src/frontend/components/model.js';
import { progressOf, useOverheard } from './backlog-wall.jsx';
import { Board } from './board.jsx';
import { Facts } from './facts.jsx';
import { Ideas, NoTicketYet } from './ideas.jsx';
import { focusHeading, skipTo, useKeptFocus, useNextFocus } from './kept-focus.js';
import { Motion } from './motion.jsx';
import { Panel, RECORDED } from './panel.jsx';
import { inAddress, placeAt, PLACES, QUIZ, XRAY } from './places.js';
import { Quiz, QuizStand } from './quiz.jsx';
import { saved } from './saved.js';
import { useSheet } from './sheet.js';
import { useTabIcon } from './tab-icon.js';
import { Ticket } from './ticket.jsx';
import { changed, OWN, textOf, TICKETS } from './tickets.js';
import { Top } from './top.jsx';
import { answerIn, ASKS_FIRST, spoken, Verdict, wordFor } from './verdict.jsx';
import { BacklogXray, XrayStand } from './xray.jsx';

/** An empty form, with ready-made tickets beside it. */
const BLANK = { ...textOf(OWN), blank: true };

/** The recorded answer to an example, as the app's resolver returns it, or null for any other text. */
function recordedReply(text) {
  const recorded = text && saved.replyTo(text);
  return recorded ? { ok: true, result: recorded.response, request: recorded.request } : null;
}
/** What the page shows as soon as a text is on screen: the recorded answer to an example, or nothing yet. */
function atOnce(text) {
  const reply = recordedReply(text);
  return reply && answerIn(viewState(reply));
}

/** The colour that each address opens with. early.js shows it before this code is there. */
export const LEVELS_AT_ONCE = Object.fromEntries(PLACES.slice(1).map((place) => [place.id, place.feature ? 'dark' : atOnce(textOf(place))?.level ?? 'open']));

export function Page() {
  const [ticket, setTicket] = useState(inAddress);
  // The X-ray and the quiz stay as they were left, and an X-ray goes on, while the visitor looks at a ticket.
  const [visited, setVisited] = useState(() => [ticket].filter(({ feature }) => feature));
  // The text the panel answers: null until the visitor has checked their own ticket.
  const [shown, setShown] = useState(() => ({ text: ticket === OWN ? null : textOf(ticket), variant: 'original', run: 0 }));
  // The text in the form, or null while the ticket is being read.
  const [draft, setDraft] = useState(() => (ticket === OWN ? BLANK : null));
  const [answer, setAnswer] = useState(() => atOnce(shown.text));
  const [status, setStatus] = useState(RECORDED);
  const [before, setBefore] = useState(null);
  const [labels, setLabels] = useState(() => Object.fromEntries(TICKETS.map(({ id, expect }) => [id, expect.label ?? ASKS_FIRST])));
  const [heard, listen] = useOverheard();
  // "Tickets" at the top leads back to the last one.
  const [last, setLast] = useState(ticket.feature ? TICKETS[0] : ticket);
  const clicked = useRef(null);
  // The full answer, or the ready-made tickets beside an empty form, are there when the visitor asks for them.
  const [stand, side] = [useRef(null), useRef(null)];
  const place = useRef(ticket);
  place.current = ticket;
  const { opened, sheet, close, drop, follow: followSheet } = useSheet(side, useCallback(() => inAddress() === place.current, []));
  // Answers the open question as if its button in the panel had been pressed.
  const reply = useRef(null);

  // The visitor's own words are still there when they come back from an example. They are only kept in this tab.
  const own = useRef({ text: null, draft: BLANK });
  useEffect(() => { if (ticket === OWN) own.current = { text: shown.text, draft }; }, [ticket, shown.text, draft]);

  const check = useCallback((text, variant) => {
    setAnswer(atOnce(text));
    // Said at once, so that no line of the verdict moves again a moment later.
    setStatus(recordedReply(text) ? `${RECORDED} Checking live…` : null);
    setShown(({ run }) => ({ text, variant, run: run + 1 }));
  }, []);
  const open = useCallback((next) => {
    const kept = next === OWN ? own.current : { text: textOf(next), draft: null };
    if (next.feature) setVisited((all) => (all.includes(next) ? all : [...all, next])); else setLast(next);
    setTicket(next); setBefore(null); setDraft(kept.draft); followSheet(); check(kept.text, 'original');
  }, [check, followSheet]);

  const scrolled = useRef(new Map());
  useEffect(() => {
    const { history } = window;
    // The browser would scroll before the page has drawn what belongs there.
    history.scrollRestoration = 'manual';
    const remember = () => history.replaceState({ ...history.state, known: true }, '');
    history.replaceState({ known: true }, '');
    const follow = ({ oldURL }) => {
      scrolled.current.set(placeAt(oldURL), window.scrollY);
      const next = inAddress();
      const from = document.activeElement;
      flushSync(() => open(next));
      // The link that led here can be gone, such as one in the backlog. Its keyboard goes on from the new headline.
      if (from !== document.body && document.activeElement === document.body) focusHeading(document.querySelector('.stand'));
      // Back and Forward lead to an address this page has marked before; a link leads to a new one.
      window.scrollTo(0, history.state?.known && next.feature ? scrolled.current.get(next) ?? 0 : 0);
      remember();
    };
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  }, [open]);
  /** A click on the link of the open ticket changes nothing in the address: go back to its text, or to an empty form. */
  const reopen = () => {
    drop();
    if (ticket !== OWN) open(ticket);
    else if (draft) document.getElementById('own-words')?.focus();
    else setDraft(BLANK);
    window.scrollTo(0, 0);
  };

  const onAnswer = useCallback((view) => {
    const next = answerIn(view);
    setAnswer(next);
    if (next.label && ticket !== OWN && shown.variant === 'original') setLabels((all) => ({ ...all, [ticket.id]: next.label }));
  }, [ticket, shown.variant]);

  const checkDraft = (text) => {
    setDraft(null);
    drop();
    // The verdict is at the top, also when the ticket was one from the end of a list.
    window.scrollTo(0, 0);
    if (shown.text && same(text, shown.text)) return;
    setBefore(answer && { ...answer, text: shown.text });
    check({ ...text, linked: shown.text?.linked }, 'edited');
  };
  const change = () => {
    if (shown.variant !== 'original') { open(ticket); return; }
    setBefore(answer && { ...answer, text: shown.text });
    check(textOf(changed(ticket)), 'changed');
  };

  const picture = { original: ticket, changed: changed(ticket) }[shown.variant]?.picture ?? answer?.picture ?? 'ai';
  const sign = { level: answer?.level ?? 'open', picture };
  const level = ticket.feature ? 'dark' : draft ? 'open' : sign.level;
  // The colour goes on around the page: behind it when a phone pulls it down, and in the browser's own bars.
  useLayoutEffect(() => {
    const root = document.documentElement;
    delete root.dataset.opening;
    root.dataset.level = level;
    document.querySelector('meta[name="theme-color"]').content = getComputedStyle(root).getPropertyValue('--flood');
  }, [level]);
  const link = (id, ...also) => ({
    href: `#${id}`,
    'aria-current': [id, ...also].includes(ticket.id) ? 'true' : undefined,
    onClick: id === ticket.id ? (event) => { event.preventDefault(); reopen(); } : undefined,
  });
  useTabIcon(level);
  // A browser keeps titles in its history, so what a visitor typed stays out of them.
  const name = ticket === OWN ? 'your own ticket' : (shown.variant === 'changed' ? changed(ticket) : ticket).summary;
  const title = { xray: 'Backlog X-ray', quiz: 'Quiz' }[ticket.id] ?? (draft?.blank ? 'Write your own ticket' : answer ? `${wordFor(answer.label)}: ${name}` : `Checking ${name}`);
  useEffect(() => { document.title = `${title} | ActPath`; }, [title]);
  const news = ticket === XRAY ? progressOf(heard) ?? title : ticket === QUIZ ? title : draft ? '' : answer ? spoken(answer, name, shown.variant === 'original' ? null : before) : WAITING;
  useKeptFocus(side);
  useNextFocus(stand);
  return (
    <div className="page" data-level={level}>
      {draft?.blank ? null : <button type="button" className="button skip" onClick={() => skipTo(side.current, stand.current)}>Skip to the {{ xray: 'X-ray', quiz: 'quiz' }[ticket.id] ?? 'answer'}</button>}
      <main onClickCapture={(event) => { clicked.current = { ...middleOf(event), at: performance.now() }; }}>
        <div className="stand" ref={stand}>
          <div className="flood" aria-hidden="true" />
          <Top at={ticket} last={last} />
          {ticket === XRAY ? <XrayStand heard={heard} sheet={sheet} /> : null}
          {ticket === QUIZ ? <QuizStand /> : null}
          {ticket.feature ? null : (
            <>
              {/* A long text is set smaller on a large screen, where the others are set like a poster. */}
              <div className="ask" data-long={!draft && shown.text.description.length > 220 ? '' : undefined}>
                <h1>Is the AI in this ticket legal in the EU?</h1>
                <Ticket key={ticket.id} ticketKey={ticket.key} type={ticket.type} text={shown.text} was={shown.variant === 'original' ? null : before?.text} words={answer?.words} draft={draft} onDraft={setDraft} onCheck={checkDraft} />
                <Board link={link} labels={labels} at={ticket} />
              </div>
              {draft ? (
                <NoTicketYet blank={draft.blank} sheet={sheet} />
              ) : (
                <Verdict sign={sign} answer={answer} status={status} before={shown.variant === 'original' ? null : before} sheet={sheet} onReply={(i) => reply.current(i)}>
                  {ticket.change ? <button type="button" className="button second" onClick={change}>{shown.variant === 'original' ? ticket.change.ask : 'Back to the original ticket'}</button> : null}
                </Verdict>
              )}
            </>
          )}
          <Motion ticket={ticket.id} level={level} sign={`${sign.level} ${sign.picture}`} clicked={clicked}
            text={draft ? null : JSON.stringify([shown.text, answer?.words.map(({ quote, phrase }) => [quote, phrase])])} />
        </div>
        <div className={ticket === QUIZ ? 'side' : 'side sheet'} id="more" ref={side} hidden={ticket !== QUIZ && !opened}>
          {ticket === QUIZ ? null : (
            <div className="bar">
              {ticket.feature || draft?.blank ? null : <h2>The full answer</h2>}
              <button type="button" className="button close" onClick={close}>Close</button>
            </div>
          )}
          {visited.includes(XRAY) ? <BacklogXray hidden={ticket !== XRAY} invoke={listen} /> : null}
          {visited.includes(QUIZ) ? <Quiz hidden={ticket !== QUIZ} /> : null}
          {ticket.feature ? null : draft?.blank ? <Ideas onPick={checkDraft} /> : (
            <Panel check={`${ticket.id}:${shown.run}`} ticketKey={ticket.key} text={shown.text} editing={Boolean(draft)} recorded={shown.text.linked ? null : recordedReply(shown.text)} reply={reply} onAnswer={onAnswer} onStatus={setStatus} />
          )}
        </div>
        <Announcer text={news} />
      </main>
      <Facts />
    </div>
  );
}

/** What a screen reader hears when an answer takes longer than most do. */
const WAITING = 'Checking…';
/** Says a new text to a screen reader, once. The first one is part of the page, which it reads anyway. */
function Announcer({ text }) {
  const first = useRef(text);
  const [said, say] = useState('');
  useEffect(() => {
    if (text === first.current) return undefined;
    first.current = null;
    const timer = setTimeout(() => say(text), text === WAITING ? 1000 : 50);
    return () => clearTimeout(timer);
  }, [text]);
  return <p className="hidden" role="status">{said}</p>;
}
const same = (a, b) => a.summary === b.summary && a.description === b.description;
/** Where a click came from: the middle of the sign or the button, also when the keyboard pressed it. */
function middleOf({ target }) {
  const pressed = target.closest('a, button') ?? target;
  const sign = pressed.querySelector('.sign');
  const { left, top, width, height } = (sign?.getBoundingClientRect().width ? sign : pressed).getBoundingClientRect();
  return { x: left + width / 2, y: top + height / 2, sign };
}
