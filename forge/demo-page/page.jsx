import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { viewState } from '../src/frontend/components/model.js';
import { BACKLOG } from './backlog.js';
import { Facts } from './facts.jsx';
import { Home } from './home.jsx';
import { focusHeading, useKeptFocus } from './kept-focus.js';
import { Panel, RECORDED } from './panel.jsx';
import { ANSWER, inAddress, placeAt, PLACES, QUIZ, XRAY } from './places.js';
import { Quiz } from './quiz.jsx';
import { saved } from './saved.js';
import { useTabIcon } from './tab-icon.js';
import { Ticket } from './ticket.jsx';
import { changed, OWN, textOf, TICKETS } from './tickets.js';
import { Top } from './top.jsx';
import { answerIn, ASKS_FIRST, isVerdict, Question, spoken, Verdict, wordFor } from './verdict.jsx';
import { BacklogXray } from './xray.jsx';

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
const isTicket = (place) => !place.feature && place !== OWN && place !== ANSWER;
/** A place that is in the address from the start. The visitor's own text is gone by then, so its answer is the empty box. */
const atStart = () => { const place = inAddress(); return place === ANSWER ? OWN : place; };

/** The colour that each address opens with. early.js needs to know which addresses are not the first screen. */
export const LEVELS_AT_ONCE = Object.fromEntries(PLACES.filter((place) => place.feature || isTicket(place)).map((place) => [place.id, (isTicket(place) && atOnce(textOf(place))?.level) || 'open']));

/** One screen after the other, as on any website: the box for a ticket, a question if a fact is missing, and the answer. */
export function Page() {
  const [place, setPlace] = useState(atStart);
  // The X-ray and the quiz stay as they were left, and an X-ray goes on, while the visitor looks at a ticket.
  const [visited, setVisited] = useState(() => [place].filter(({ feature }) => feature));
  // The visitor's own words are only kept in this tab: what is in the box, and what was checked last.
  const [draft, setDraft] = useState('');
  const own = useRef(null);
  // The text the panel answers, or null while there is none.
  const [shown, setShown] = useState(() => ({ text: isTicket(place) ? textOf(place) : null, variant: 'original', run: 0 }));
  const [answer, setAnswer] = useState(() => atOnce(shown.text));
  const [status, setStatus] = useState(RECORDED);
  const [before, setBefore] = useState(null);
  const [main, full] = [useRef(null), useRef(null)];
  // Answers the open question as if its button in the panel had been pressed.
  const reply = useRef(null);

  const check = useCallback((text, variant) => {
    setAnswer(atOnce(text));
    // Said at once, so that no line of the verdict moves again a moment later.
    setStatus(recordedReply(text) ? `${RECORDED} Checking live…` : null);
    setShown(({ run }) => ({ text, variant, run: run + 1 }));
  }, []);
  const open = useCallback((wanted) => {
    const next = wanted === ANSWER && !own.current ? OWN : wanted;
    if (next.feature) setVisited((all) => (all.includes(next) ? all : [...all, next]));
    setPlace(next); setBefore(null);
    check(next === ANSWER ? own.current : isTicket(next) ? textOf(next) : null, 'original');
  }, [check]);

  const scrolled = useRef(new Map());
  // The link from a found ticket back to the X-ray leads to where the visitor left it, like the browser's Back.
  const returning = useRef(false);
  useEffect(() => {
    const { history } = window;
    // The browser would scroll before the page has drawn what belongs there.
    history.scrollRestoration = 'manual';
    const remember = () => history.replaceState({ ...history.state, known: true }, '');
    remember();
    const follow = ({ oldURL }) => {
      scrolled.current.set(placeAt(oldURL), window.scrollY);
      const next = inAddress();
      flushSync(() => open(next));
      // Back and Forward lead to an address this page has marked before; a link leads to a new one.
      window.scrollTo(0, history.state?.known || returning.current ? scrolled.current.get(next) ?? 0 : 0);
      returning.current = false;
      remember();
    };
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  }, [open]);
  const go = (id) => { if (window.location.hash === `#${id}`) open(placeAt(`#${id}`)); else window.location.hash = id; };

  const onAnswer = useCallback((view) => setAnswer(answerIn(view)), []);
  /** A text that is one of the examples opens that example, which also has a second version to try. */
  const checkDraft = (description) => {
    const example = TICKETS.find((ticket) => !ticket.linked && ticket.description === description);
    if (example) { go(example.id); return; }
    own.current = { summary: OWN.summary, description };
    go(ANSWER.id);
  };
  const edit = () => { setDraft(shown.text.description); go(OWN.id); };
  const change = () => {
    if (shown.variant !== 'original') { open(place); return; }
    setBefore(answer && { ...answer, text: shown.text });
    check(textOf(changed(place)), 'changed');
  };

  // The first screen stays until the answer to a text of one's own is there, which mostly takes a tenth of a second.
  const busy = place === ANSWER && !answer;
  const screen = place.feature ? place.id : place === OWN || busy ? 'home' : answer?.label === ASKS_FIRST ? 'question' : 'result';
  const picture = { original: place, changed: changed(place) }[shown.variant]?.picture ?? answer?.picture ?? 'ai';
  const sign = { level: answer?.level ?? 'open', picture };
  const level = screen === 'result' ? sign.level : 'open';
  useLayoutEffect(() => {
    const root = document.documentElement;
    delete root.dataset.opening;
    root.dataset.level = level;
  }, [level]);
  useTabIcon(screen === 'result' ? level : null);

  // A new screen starts at its top, and the keyboard and a screen reader go on from its headline.
  const first = useRef(true);
  useLayoutEffect(() => {
    if (first.current) { first.current = false; return; }
    window.scrollTo(0, 0);
    if (screen !== 'home') focusHeading(main.current);
  }, [screen, place.id]);

  // A browser keeps titles in its history, so what a visitor typed stays out of them.
  const name = place === ANSWER ? 'your own ticket' : (shown.variant === 'changed' ? changed(place) : place).summary;
  const title = { xray: 'Backlog X-ray', quiz: 'Quiz', home: 'Is your AI legal in the EU?' }[screen] ?? (answer ? `${wordFor(answer.label)}: ${name}` : `Checking ${name}`);
  useEffect(() => { document.title = `${title} | ActPath`; }, [title]);
  const news = screen === 'home' ? (busy ? WAITING : '') : place.feature ? title : answer ? spoken(answer, name, shown.variant === 'original' ? null : before) : WAITING;
  useKeptFocus(full);

  const again = () => setDraft('');
  const found = visited.includes(XRAY) && BACKLOG.includes(place);
  const back = <p className="back">{found ? <a href="#xray" onClick={() => { returning.current = true; }}>Back to the X-ray</a> : <a href="#own" onClick={again}>Check another ticket</a>}</p>;
  const explained = screen === 'result' && isVerdict(answer);
  return (
    <div className="page" data-level={level} data-screen={screen}>
      <button type="button" className="button skip" onClick={() => focusHeading(main.current)}>Skip to the content</button>
      <Top at={place} onHome={again} />
      <main ref={main}>
        {screen === 'home' ? <Home key={place === OWN ? 'box' : 'busy'} draft={busy ? shown.text.description : draft} onDraft={setDraft} onCheck={checkDraft} busy={busy} focus={!first.current} /> : null}
        {screen === 'question' ? <Question answer={answer} status={status} onReply={(i) => reply.current(i)}>{back}</Question> : null}
        {screen === 'result' ? <Verdict sign={sign} answer={answer} status={status} before={shown.variant === 'original' ? null : before} onReply={(i) => reply.current(i)}>{back}</Verdict> : null}
        {screen === 'question' || screen === 'result' ? (
          <div className="wide">
            <Ticket ticketKey={place.key} type={place.type} text={shown.text} was={shown.variant === 'original' ? null : before?.text} words={answer?.words} onEdit={edit}>
              {screen === 'result' && place.change ? <footer><button type="button" className="button second" onClick={change}>{shown.variant === 'original' ? place.change.ask : 'Back to the original ticket'}</button></footer> : null}
            </Ticket>
          </div>
        ) : null}
        <div className="full wide" ref={full} hidden={!explained && !place.feature}>
          {visited.includes(XRAY) ? <BacklogXray hidden={place !== XRAY} /> : null}
          {visited.includes(QUIZ) ? <Quiz hidden={place !== QUIZ} /> : null}
          {shown.text ? <Panel check={`${place.id}:${shown.run}`} ticketKey={place.key} text={shown.text} recorded={shown.text.linked ? null : recordedReply(shown.text)} reply={reply} onAnswer={onAnswer} onStatus={setStatus} /> : null}
          {explained ? <p className="onward"><a className="button" href="#own" onClick={again}>Check another ticket</a></p> : null}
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
