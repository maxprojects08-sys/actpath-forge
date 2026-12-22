import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { answeredSummary, viewState } from '../src/frontend/components/model.js';
import { mentionsAiSystem } from '../src/screening.js';
import { BACKLOG } from './backlog.js';
import { Home } from './home.jsx';
import { focusHeading, useKeptFocus } from './kept-focus.js';
import { inOrder, move, passClicksOn } from './moves.js';
import { howAnswered, Panel, RECORDED } from './panel.jsx';
import { ANSWER, inAddress, placeAt, PLACES, QUIZ, XRAY } from './places.js';
import { Quiz } from './quiz.jsx';
import { saved } from './saved.js';
import { heardAbout } from './service.js';
import { SiteFooter } from './showcase.jsx';
import { useTabIcon } from './tab-icon.js';
import { Ticket, Turn } from './ticket.jsx';
import { changed, OWN, textOf, TICKETS } from './tickets.js';
import { Top } from './top.jsx';
import { answerIn, ASKS_FIRST, isVerdict, NO_AI, NOT_SURE, NoVerdict, OTHER_LAW, Question, spoken, titleOf, unlessNothingFound, Verdict, wordFor } from './verdict.jsx';
import { BacklogXray } from './xray.jsx';

/**
 * The answer that is there before the panel asks, as the app's resolver returns it: the recorded one to an example, or what the
 * X-ray has heard about a ticket. Null for any other text, also for a visitor's own, which has more to it (answerToOwn).
 */
function knownReply(text) {
  const known = text && (saved.replyTo(text) ?? (text.summary === OWN.summary ? null : heardAbout(text)));
  return known ? { ok: true, result: known.response, request: known.request } : null;
}
/** What the page shows as soon as a text is on screen, or nothing yet. */
function atOnce(text) {
  const reply = knownReply(text);
  return reply && answerIn(viewState(reply));
}
const isTicket = (place) => !place.feature && place !== OWN && place !== ANSWER;
/** A place that is in the address from the start. The visitor's own text is gone by then, so its answer is the empty box. */
const atStart = () => { const place = inAddress(); return place === ANSWER ? OWN : place; };

/** The colour that each address opens with. early.js needs to know which addresses are not the first screen. */
export const LEVELS_AT_ONCE = Object.fromEntries(PLACES.filter((place) => place.feature || isTicket(place)).map((place) => [place.id, (isTicket(place) && atOnce(textOf(place))?.level) || 'open']));

let runs = 0;
/** One check: the text that the panel answers, and what came out of it so far. `before` is the answer to the ticket before "What if …?". */
const checkOf = (place, text = textOf(place), variant = 'original', before = null) => ({
  place, text, variant, before, run: ++runs, answer: atOnce(text), given: [],
  // Said at once, so that no line of the verdict moves again a moment later.
  status: text && saved.replyTo(text) ? `${RECORDED} Checking live…` : howAnswered(knownReply(text)),
});
/**
 * The page puts the title "AI tool" above what a visitor writes. So for a text without any AI ("Move the printers"), or one
 * that it cannot read, the service asks who built "the AI", and all that it has read is that title. The page says so first,
 * and passes the question on to who wants it checked `anyway`.
 */
function answerToOwn(view, { description }) {
  const onlyTitle = view.kind === 'question' && !mentionsAiSystem(description)
    && (view.result.system?.understood ?? []).every(({ phrase }) => phrase.toLowerCase().startsWith(`${OWN.summary.toLowerCase()}\n`));
  if (!onlyTitle) return { answer: unlessNothingFound(answerIn(view), view.result), anyway: null };
  return view.notices.includes('non_english') ? { answer: answerIn({ kind: NOT_SURE }), anyway: null } : { answer: answerIn({ kind: NO_AI }), anyway: answerIn(view) };
}
/** Whether two answers have the same screen and headline. The live answer to an example mostly says what the recorded one said. */
const sameHeadline = (one, other) => Boolean(one) && ['label', 'headline', 'question'].every((part) => one[part] === other[part]);
/** What the panel says while it waits for an answer that the page has nothing recorded for. */
const ASKING = 'Checking…';

/**
 * One screen after the other, as on any website: the box for a ticket, a question if a fact is missing, and the answer.
 * `early` is what the visitor did on the page while this script was on its way (main.jsx).
 */
export function Page({ early = {} }) {
  const [place, setPlace] = useState(atStart);
  // The X-ray and the quiz stay as they were left, and an X-ray goes on, while the visitor looks at a ticket.
  const [visited, setVisited] = useState(() => [place].filter(({ feature }) => feature));
  // The visitor's own words are only kept in this tab: what is in the box, and what was checked last.
  const [draft, setDraft] = useState(early.draft ?? '');
  // A reload empties the box, which looks like a mistake when nobody says why.
  const [emptied, setEmptied] = useState(() => inAddress() === ANSWER);
  const sent = useRef(null);
  // The last check of a text of one's own and the last one of any other ticket. Both stay as they were left, with their
  // answered questions, so Back and Forward find them again. An answer that comes late goes to its own check only.
  const [checks, setChecks] = useState(() => ({ own: null, ticket: isTicket(place) ? checkOf(place) : null }));
  const press = { own: useRef(null), ticket: useRef(null) };
  const [main, full] = [useRef(null), useRef(null)];
  useEffect(passClicksOn, []);

  const which = place === ANSWER ? 'own' : 'ticket';
  const shown = place === ANSWER || isTicket(place) ? checks[which] : null;
  const begin = (kind, check) => setChecks((all) => ({ ...all, [kind]: check }));
  /** What came out of a check. An answer that brings another screen or headline to the visitor moves there. */
  const learn = (kind, run, news) => {
    const { run: current, answer: last, given: said } = checks[kind] ?? {};
    const update = () => setChecks((all) => (all[kind]?.run === run ? { ...all, [kind]: { ...all[kind], ...news } } : all));
    const onScreen = shown && kind === which && run === current;
    if (onScreen && news.answer && !sameHeadline(last, news.answer)) move(news.given?.length < said.length ? 'back' : 'on', update);
    else inOrder(update);
  };

  const scrolled = useRef(new Map());
  /** Shows a place. `kept`: as it was left, if it still is there. `write`: with the cursor at the end of the text in the box. */
  const open = (next, kept, write = false) => {
    writing.current = write;
    if (next.feature) setVisited((all) => (all.includes(next) ? all : [...all, next]));
    if (isTicket(next) && !(kept && checks.ticket?.place === next)) begin('ticket', checkOf(next));
    setPlace(next);
  };
  // The number of each entry in the browser's history says whether the visitor goes back or on.
  const step = useRef(0);
  const go = (next, write) => {
    scrolled.current.set(place, window.scrollY);
    window.history.pushState({ known: true, step: ++step.current }, '', `#${next.id}`);
    // The box stays on screen until its answer is there, so nothing moves yet.
    if (next === ANSWER) open(next); else move(next === OWN ? 'back' : 'on', () => open(next, false, write));
  };
  // The link from a found ticket back to the X-ray leads to where the visitor left it, like the browser's Back.
  const returning = useRef(false);
  const follow = useRef(null);
  follow.current = ({ oldURL }) => {
    const { history } = window;
    scrolled.current.set(placeAt(oldURL), window.scrollY);
    // Back and Forward lead to an address this page has marked before; a link leads to a new one.
    const visitedBefore = Boolean(history.state?.known);
    const known = visitedBefore || returning.current;
    returning.current = false;
    const wanted = inAddress();
    const next = wanted === ANSWER && !checks.own ? OWN : wanted;
    const from = step.current;
    step.current = visitedBefore ? history.state.step ?? 0 : from + 1;
    history.replaceState({ known: true, step: step.current }, '', next === wanted ? undefined : '#own');
    // From a ticket of the X-ray, the way to it is back: the card goes into its row again.
    const way = next === XRAY && BACKLOG.includes(place) ? 'back' : next.feature || (place.feature && next === OWN) ? 'side' : (visitedBefore ? step.current < from : next === OWN) ? 'back' : 'on';
    move(way, () => open(next, known), () => window.scrollTo(0, known ? scrolled.current.get(next) ?? 0 : 0));
  };
  useEffect(() => {
    const { history, location } = window;
    // The browser would scroll before the page has drawn what belongs there.
    history.scrollRestoration = 'manual';
    // After a reload there is no answer to one's own text any more, so the address does not claim one.
    step.current = history.state?.step ?? 0;
    history.replaceState({ known: true, step: step.current }, '', placeAt(location.href) === ANSWER ? '#own' : undefined);
    const listen = (event) => follow.current(event);
    window.addEventListener('hashchange', listen);
    return () => window.removeEventListener('hashchange', listen);
  }, []);

  /** A text that is one of the examples opens that example, which also has a second version to try. */
  const checkDraft = (description) => {
    sent.current = description;
    setEmptied(false);
    const example = TICKETS.find((ticket) => !ticket.linked && ticket.description === description);
    if (example) { go(example); return; }
    begin('own', checkOf(ANSWER, { summary: OWN.summary, description }));
    go(ANSWER);
  };
  useEffect(() => { if (early.asked && early.draft.trim()) checkDraft(early.draft.trim()); }, []);
  /** Back to the box with this text, and with the cursor at its end: the visitor asked to write. */
  const writing = useRef(false);
  const edit = () => { setDraft(shown.text.description); go(OWN, true); };
  const change = () => {
    const { variant, answer: now, text } = shown;
    const next = variant === 'original' ? checkOf(place, textOf(changed(place)), 'changed', now && { ...now, text }) : checkOf(place);
    move(variant === 'original' ? 'on' : 'back', () => begin('ticket', next));
  };

  const { answer = null, status = null, before = null, given = [], variant = 'original' } = shown ?? {};
  // The first screen stays until the answer to a text of one's own is there, which mostly takes a tenth of a second.
  const busy = place === ANSWER && !answer;
  const screen = place.feature ? place.id : place === OWN || busy ? 'home' : answer?.label === ASKS_FIRST ? 'question' : 'result';
  const slow = useSlow(busy);
  const explained = screen === 'result' && isVerdict(answer);
  const forbidden = screen === 'result' && answer?.label === OTHER_LAW;
  const picture = { original: place, changed: changed(place) }[variant]?.picture ?? answer?.picture ?? 'ai';
  const sign = { level: answer?.level ?? 'open', picture };
  const level = screen === 'result' ? sign.level : 'open';
  useLayoutEffect(() => {
    const root = document.documentElement;
    delete root.dataset.opening;
    root.dataset.level = level;
  }, [level]);
  useTabIcon(screen === 'result' ? level : null);

  // A new screen starts at its top, and the keyboard and a screen reader go on from its headline. Behind the first screen
  // the box takes the keyboard by itself, but not on a touch screen, where that would open the one on the glass.
  const first = useRef(true);
  const view = screen === 'home' ? screen : [screen, place.id, variant, screen === 'question' ? answer.question : answer && !explained && wordFor(answer.label)].join('\n');
  useLayoutEffect(() => {
    if (first.current) { first.current = false; return; }
    window.scrollTo(0, 0);
    if (screen !== 'home' || !(writing.current || window.matchMedia('(hover: hover)').matches)) focusHeading(main.current);
  }, [view]);

  // A browser keeps titles in its history, so what a visitor typed stays out of them.
  const name = place === ANSWER ? 'your own ticket' : (variant === 'changed' ? changed(place) : place).summary;
  const title = { xray: 'Backlog X-ray', quiz: 'Quiz', home: 'Is your AI legal in the EU?' }[screen] ?? (answer ? `${answer.label === OTHER_LAW ? wordFor(answer.label) : titleOf(answer)}: ${name}` : `Checking ${name}`);
  useEffect(() => { document.title = `${title} | ActPath`; }, [title]);
  // After an answered question, "Try again" or "Check anyway", the last answer stays on screen until the next one is there.
  const asking = Boolean(answer) && status === ASKING;
  const news = busy || asking ? WAITING : screen === 'home' ? '' : place.feature ? title : answer ? spoken(answer, name, before) : WAITING;
  useKeptFocus(full);

  // The box is empty for another ticket. Only what was not checked yet is still in it.
  const again = () => setDraft((text) => (text.trim() === sent.current ? '' : text));
  const found = visited.includes(XRAY) && BACKLOG.includes(place);
  const back = <p className="back">{found ? <a href="#xray" onClick={() => { returning.current = true; }}>Back to the X-ray</a> : <a href="#own" onClick={again}>Check another ticket</a>}</p>;
  const onward = <p className="onward"><a className="button" href="#own" onClick={again}>Check another ticket</a></p>;
  const pressed = { answer, status, asking, onReply: (i) => { if (shown.anyway) learn(which, shown.run, { answer: shown.anyway, anyway: null }); else press[which].current?.(i); } };
  /** The app's own panel has the button that takes the answers back. */
  const takeBack = () => full.current.querySelector(`[data-check="${which}"] [data-testid="actpath-answers"] button`)?.click();
  const panel = (kind) => {
    const { run, place: { key }, text } = checks[kind];
    return (
      <div key={kind} data-check={kind} hidden={kind !== which || !explained}>
        <Panel check={run} ticketKey={key} text={text} recorded={text.linked ? null : knownReply(text)} reply={press[kind]} folded={Boolean(checks[kind].answer?.unsure)}
          onAnswer={(next, answers) => learn(kind, run, { given: answeredSummary(answers), ...(kind === 'own' ? answerToOwn(next, text) : { answer: answerIn(next) }) })} onStatus={(said) => learn(kind, run, { status: said })} />
      </div>
    );
  };
  return (
    <div className="page" data-level={level} data-screen={screen}>
      <button type="button" className="button skip" onClick={() => focusHeading(main.current)}>Skip to the content</button>
      <Top at={place} onHome={busy ? undefined : again} />
      <main ref={main}>
        {screen === 'home' ? <Home draft={busy ? shown.text.description : draft} onDraft={busy ? () => {} : setDraft} onCheck={checkDraft} busy={busy} note={slow ? 'Still checking. The first check can take a few seconds.' : emptied && !draft ? 'Your text is not stored, so a reload empties the box.' : undefined} focus={!first.current} caret={first.current ? early.caret : writing.current ? draft.length : null} /> : null}
        {screen === 'question' ? <Question key={view} {...pressed} given={given} onTakeBack={takeBack}>{back}</Question> : null}
        {screen === 'result' && answer && !explained && !forbidden ? <NoVerdict {...pressed} onEdit={edit}>{back}</NoVerdict> : null}
        {screen === 'result' && (explained || forbidden || !answer) ? <Verdict turn={shown.run} sign={sign} answer={answer} status={forbidden ? null : status} before={before} onReply={pressed.onReply} onEdit={edit}>{back}</Verdict> : null}
        {screen === 'question' || screen === 'result' ? (
          <div className="wide">
            <Ticket ticketKey={place.key} type={place.type} text={shown.text} was={before?.text} words={explained ? answer.words : undefined} onEdit={edit}>
              {explained && place.change ? <footer><p>{variant === 'original' ? 'See what one change does to the verdict.' : 'The new words are underlined.'}</p><button type="button" className="button second" data-back={variant === 'changed' ? '' : undefined} onClick={change}><Turn back={variant === 'changed'} />{variant === 'original' ? place.change.ask : 'Back to the original ticket'}</button></footer> : null}
            </Ticket>
          </div>
        ) : null}
        <div className="full wide" ref={full} hidden={!explained && !place.feature}>
          {visited.includes(XRAY) ? <BacklogXray hidden={place !== XRAY} /> : null}
          {visited.includes(QUIZ) ? <Quiz hidden={place !== QUIZ} /> : null}
          {[which, which === 'own' ? 'ticket' : 'own'].filter((kind) => checks[kind]).map(panel)}
          {explained ? onward : null}
        </div>
        {forbidden ? <div className="wide alone">{onward}</div> : null}
        <Announcer text={news} />
      </main>
      <SiteFooter at={place} onHome={again} />
    </div>
  );
}

/** Whether something has been going on for longer than most answers take. The service can need some seconds to start. */
function useSlow(busy) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!busy) return undefined;
    const timer = setTimeout(() => setSlow(true), 2000);
    return () => { clearTimeout(timer); setSlow(false); };
  }, [busy]);
  return busy && slow;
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
