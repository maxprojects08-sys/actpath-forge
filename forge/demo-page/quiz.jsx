import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { DOCUMENTS } from '../src/quiz/cases.js';
import { lawUrl } from '../src/quiz/law.js';
import { caseById, dealRound, ROUND_SIZE, scoreRound } from '../src/quiz/round.js';
import { optionFor, OPTIONS } from '../src/frontend/features/quizLook.js';
import { INSTALL } from './links.js';
import { morph, useNamesWhileShown } from './morph.js';
import { calm } from './moving.js';
import { pictureOf, Sign } from './signs.jsx';
import { useFromTop } from './steps.js';

/** The sign of each answer, so that the quiz and the answers to a ticket speak the same language. */
const LEVEL = { banned: 'prohibited', 'high-risk': 'high', 'tell-people': 'transparency', 'no-special-rules': 'minimal' };
/** What stands under an answer. The two that have another name on the rest of this page say so. */
const HINTS = { 'tell-people': 'Transparency duties: say that it is AI', 'no-special-rules': 'Minimal risk: only the general duties' };
/** The sign that the law gives a case, with a picture of what it is about. */
const signOf = ({ law, answer }) => ({ level: LEVEL[answer], picture: pictureOf([law.provision], LEVEL[answer]) });
const newRound = ({ cases, seen }) => ({ cases, seen, at: 0, given: [] });

/**
 * One movement of a part that has just changed. It plays once, from here: an animation in the style sheet would start again
 * each time the visitor comes back to the quiz. The part is in its final state from the start, so nothing waits for it.
 */
function play(part, frames, options) {
  if (part && !calm()) part.animate(frames, { easing: 'cubic-bezier(.2, .7, .2, 1)', fill: 'backwards', ...options });
}
const rise = (part, delay) => play(part, [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 240, delay });
const stamp = (sign, delay) => play(sign, [{ opacity: 0, transform: 'scale(1.5) rotate(-8deg)' }, { opacity: 1, transform: 'none' }], { duration: 240, delay, easing: 'ease-out' });

/** The app's quiz "Beat the law", one case per screen: the same cases, rules and answers (src/quiz). */
export function Quiz({ hidden }) {
  const [round, setRound] = useState(() => newRound(dealRound([], { opening: true })));
  const { cases, at, given } = round;
  useFromTop(`${cases[0].id} ${at}`, !hidden);
  useNamesWhileShown(hidden);
  // The first answer to a case counts. A second click, however fast, changes nothing.
  const choose = (answer) => setRound((now) => (now.given.length > now.at ? now : { ...now, given: [...now.given, { id: now.cases[now.at].id, answer }] }));
  // What is on screen leaves to the left, and what comes next comes from the right (screens.css). The change itself comes a
  // moment after the click, so a second click must not make it again: it would take back an answer given in between.
  const go = (kind, to) => morph(kind, () => setRound((now) => (now === round ? to : now)));
  const next = () => go(at + 1 < ROUND_SIZE ? 'quiz-next' : 'quiz-score', { ...round, at: at + 1 });
  const again = () => go('quiz-again', newRound(dealRound(round.seen)));
  return (
    <section className="cases" hidden={hidden} aria-label="Quiz">
      {at < ROUND_SIZE ? (
        <>
          <Steps at={at} given={given} />
          <Case key={cases[at].id} item={cases[at]} at={at} given={given} onChoose={choose} onNext={next} />
        </>
      ) : <Score score={scoreRound(given)} onAgain={again} />}
    </section>
  );
}

/** The name of the quiz, how far the round is, and what the answers so far were. */
function Steps({ at, given }) {
  return (
    <div className="steps">
      <p><b>Beat the law</b> <span>Case {at + 1} of {ROUND_SIZE}</span></p>
      <ol aria-hidden="true">
        {Array.from({ length: ROUND_SIZE }, (_, i) => <li key={i} data-now={i === at ? '' : undefined} data-right={given[i] ? String(given[i].answer === caseById(given[i].id).answer) : undefined} />)}
      </ol>
    </div>
  );
}

/** Where the four answers and their signs are on screen. */
const placesOf = (box) => new Map([...box.querySelectorAll('.choices button')].map((card) => [card, { card: card.getBoundingClientRect(), sign: card.querySelector('.sign').getBoundingClientRect() }]));
/** The movement from where a part was to where it is now. Returns whether it has moved. */
function move(part, from, duration) {
  const to = part.getBoundingClientRect();
  if (!to.width || Math.hypot(from.left - to.left, from.top - to.top) < 4) return false;
  play(part, [{ transformOrigin: '0 0', transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width})` }, { transformOrigin: '0 0', transform: 'none' }], { duration });
  return true;
}
/** What an answer sets in motion. `places`: where the answers were, because on a phone the ones in question move up. */
function showAnswer(box, places) {
  const cards = [...places.keys()];
  const right = cards.find(({ dataset }) => dataset.state === 'right');
  const wrong = cards.find(({ dataset }) => dataset.state === 'wrong');
  const moved = cards.map((card) => move(card, places.get(card).card, 300)).some(Boolean);
  play((wrong ?? right).querySelector('.sign'), [{ transform: 'scale(1.3)' }, { transform: 'none' }], { duration: 220, easing: 'ease-out' });
  play(wrong, [{ transform: 'none' }, { transform: 'translateX(4px)' }, { transform: 'none' }], { duration: 200, easing: 'ease-in-out', composite: 'add' });
  // The sign of the right answer flies to the place where the law's answer stands.
  move(box.querySelector('.says .large'), places.get(right).sign, 340);
  play(box.querySelector('h1 mark'), [{ backgroundSize: '0% 100%' }, { backgroundSize: '100% 100%' }], { duration: 340, delay: 100, easing: 'ease-in-out' });
  ['.says > div', '.flip', '.next'].forEach((part, i) => rise(box.querySelector(part), (moved ? 160 : 40) + 40 * i));
  // Once all of it can be read, the small sign turns over, from the law's answer to the one after the changed detail.
  const [before, after] = box.querySelectorAll('.turn .sign');
  play(before, [{ visibility: 'visible', transform: 'rotateY(0)' }, { visibility: 'visible', transform: 'rotateY(90deg)' }], { duration: 170, delay: 560, easing: 'ease-in' });
  play(after, [{ transform: 'rotateY(-90deg)' }, { transform: 'rotateY(0)' }], { duration: 190, delay: 730, easing: 'ease-out' });
  play(box.querySelector('.then b'), [{ opacity: 0 }, { opacity: 1 }], { duration: 190, delay: 730 });
}

function Case({ item, at, given, onChoose, onNext }) {
  const chosen = given[at]?.answer ?? null;
  const [box, result, places] = [useRef(null), useRef(null), useRef(null)];
  const choose = (id) => { places.current = placesOf(box.current); onChoose(id); };
  useLayoutEffect(() => { if (chosen && places.current) showAnswer(box.current, places.current); }, [chosen]);
  useEffect(() => {
    if (!chosen) return undefined;
    const show = () => result.current.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' });
    // Not at once: the case has just begun at its top (steps.js), and that can stop a scroll that is on its way.
    const frame = requestAnimationFrame(show);
    const again = setTimeout(() => { if (!window.scrollY) show(); }, 120);
    return () => { cancelAnimationFrame(frame); clearTimeout(again); };
  }, [chosen]);
  return (
    <div className="case" ref={box} data-answered={chosen ? '' : undefined} data-level={chosen ? LEVEL[item.answer] : undefined}>
      <h1><Clue text={item.text} clue={chosen ? item.clue : null} /></h1>
      <p className="lead">What does the EU AI Act say about this?</p>
      <ul className="choices">
        {OPTIONS.map(({ id, label, hint }) => <li key={id}><Choice id={id} label={label} hint={HINTS[id] ?? hint} chosen={chosen} right={item.answer} onChoose={choose} /></li>)}
      </ul>
      {/* Here before the answer, so that a screen reader says what appears in it. */}
      <div role="status" ref={result} className="result">{chosen ? <Answer item={item} right={chosen === item.answer} /> : null}</div>
      {chosen ? <p className="next"><button type="button" className="button big" onClick={onNext}>{at + 1 < ROUND_SIZE ? 'Next case' : 'See the score'}</button></p>
        : <p className="note">Based on examples in the European Commission’s guidelines and draft guidelines.</p>}
      {chosen ? <Law item={item} /> : null}
    </div>
  );
}

/** The text of a case. After the answer, the words that decide it are marked. */
function Clue({ text, clue }) {
  const start = clue ? text.indexOf(clue) : -1;
  return start < 0 ? text : <>{text.slice(0, start)}<mark>{clue}</mark>{text.slice(start + clue.length)}</>;
}

/** The chosen answer stays a button that can hold the keyboard: a switched-off one would lose it. */
function Choice({ id, label, hint, chosen, right, onChoose }) {
  const [isRight, isMine] = [Boolean(chosen) && id === right, id === chosen];
  const state = isRight ? 'right' : isMine ? 'wrong' : chosen ? 'other' : undefined;
  return (
    <button type="button" data-testid={`actpath-quiz-${id}`} data-level={LEVEL[id]} data-state={state} disabled={Boolean(chosen) && !isMine} aria-pressed={chosen ? isMine : undefined} onClick={() => onChoose(id)}>
      <Sign level={LEVEL[id]} />
      <span><b>{label}</b><small>{isRight ? (isMine ? 'Right answer, and yours' : 'Right answer') : isMine ? 'Your answer' : hint}</small></span>
    </button>
  );
}

function Answer({ item, right }) {
  const flip = optionFor(item.flip.answer);
  return (
    <>
      <div className="says">
        <Sign {...signOf(item)} className="large" />
        <div>
          <h2>{right ? 'Right.' : 'Not this time.'} {optionFor(item.answer).says}</h2>
          <p>{item.why}</p>
        </div>
      </div>
      <p className="flip"><span><b>Change one detail.</b> {item.flip.text}</span> <span className="then">Then: <span className="turn"><Sign level={LEVEL[item.answer]} /><Sign level={LEVEL[flip.id]} /></span> <b>{flip.label}</b></span></p>
    </>
  );
}

/** The words of the law and where the case comes from, for whoever wants to read them. */
function Law({ item: { answer, law, sources } }) {
  return (
    <details>
      <summary>{answer === 'no-special-rules' ? 'The rule it stays clear of' : 'What the law says'}</summary>
      <blockquote>“{law.quote}”</blockquote>
      <p><a href={lawUrl(law.provision)} target="_blank" rel="noreferrer">{law.provision} on EUR-Lex</a></p>
      <p className="note">Based on the {sources.map(({ doc, at }, i) => (
        <React.Fragment key={doc}>{i ? ' and the ' : ''}<a href={DOCUMENTS[doc].url} target="_blank" rel="noreferrer">{DOCUMENTS[doc].name}</a>, {at}</React.Fragment>
      ))}.</p>
    </details>
  );
}

/** A point for you, or for the law. Not in red and green, which mean banned and harmless here. */
const Point = ({ right }) => (
  <svg className="point" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="8" cy="8" r="8" fill="currentColor" stroke="none" />
    <path d={right ? 'M4.6 8.3 7 10.7l4.4-5' : 'm5.4 5.4 5.2 5.2m0-5.2-5.2 5.2'} />
  </svg>
);

const FOLLOW_UP = [
  'The law is trickier than it looks. Now you know five answers more.',
  'The law is trickier than it looks. One point is a start.',
  'A close one. The small details decide.',
  'A close one. Two cases got past you.',
  'Well played. Only one case got past you.',
  'A clean sweep. Nothing got past you.',
];

/** A number of the score. Its column of digits (screens.css) is only there while it counts; the number itself always is. */
const Count = ({ value }) => <span className="count" data-digits={Array.from({ length: value + 1 }, (_, digit) => digit).join('\n')}>{value}</span>;
/** Lets a number count up by one at each of these times. */
function count(node, times) {
  if (!times.length || calm()) return;
  const [turn, lines, duration] = [90, times.length + 1, times.at(-1) + 90];
  const at = (line, time) => ({ opacity: 1, transform: `translate(-50%, ${(-100 * line) / lines}%)`, offset: time / duration });
  node.animate([{ color: 'transparent' }, { color: 'transparent' }], { duration });
  node.animate([at(0, 0), ...times.flatMap((time, i) => [at(i, time), at(i + 1, time + turn)])], { duration, pseudoElement: '::before' });
}
/** The end of a round is its best moment: the five signs come down one after the other, and each one brings its point. */
function showScore(box, cases) {
  const signs = [...box.querySelectorAll('ol .sign')];
  const lands = (i) => 300 + 110 * i;
  signs.forEach((sign, i) => stamp(sign, lands(i) - 120));
  box.querySelectorAll('.mine').forEach((point, i) => play(point, [{ opacity: 0 }, { opacity: 1 }], { duration: 160, delay: lands(i) }));
  const [mine, laws] = [true, false].map((won) => cases.flatMap(({ right }, i) => (right === won ? [lands(i)] : [])));
  const [first, second] = box.querySelectorAll('.count');
  count(first, mine.length > laws.length ? mine : laws);
  count(second, mine.length > laws.length ? laws : mine);
  // A clean sweep: once more, all five in one small wave.
  if (!laws.length) signs.forEach((sign, i) => play(sign, [{ transform: 'none' }, { transform: 'translateY(-7px)' }, { transform: 'none' }], { duration: 200, delay: 880 + 25 * i, easing: 'ease-in-out', fill: 'none' }));
}

/** The end of a round: the score, the five cases with the sign that the law gives them, and what to do next. */
function Score({ score: { right, total, cases }, onAgain }) {
  const box = useRef(null);
  useLayoutEffect(() => showScore(box.current, cases), []);
  const lost = total - right;
  return (
    <div className="score" ref={box}>
      <h1>{right > lost ? <>You beat the law <Count value={right} /> to <Count value={lost} /></> : <>The law wins <Count value={lost} /> to <Count value={right} /></>}</h1>
      <p className="lead">{FOLLOW_UP[right]}</p>
      <ol>
        {cases.map((entry) => (
          <li key={entry.id} data-right={String(entry.right)}>
            <Sign {...signOf(caseById(entry.id))} />
            <div>
              <b>{caseById(entry.id).name}</b>
              <span>{optionFor(entry.correct).label}</span>
              <span className="mine"><Point right={entry.right} />{entry.right ? 'You got it' : <>You said <span>{optionFor(entry.answer).label}</span></>}</span>
            </div>
          </li>
        ))}
      </ol>
      <p className="next"><button type="button" className="button big" onClick={onAgain}>Play again</button><a className="button big second" href="#own">Check your own ticket</a></p>
      <div className="after">
        <section>
          <h2>ActPath gets all five right</h2>
          <p>It decides from the same words, by rules and without a language model. It reads your work items and pages the same way.</p>
        </section>
        <section>
          <h2>This is AI literacy, and the EU AI Act already asks for it</h2>
          <p><a href={lawUrl('Article 4(1)')} target="_blank" rel="noreferrer">Article 4</a> has applied since 2 February 2025 to every organisation that provides or uses AI in the EU. In Jira, your whole team can play. <a href={INSTALL}>Install the app</a></p>
        </section>
      </div>
      <Banned />
    </div>
  );
}

/** The bans of Article 5 in a few words each. During the round they would give answers away, so they come after it. */
const BANNED = [['puppet', 'Manipulating people'], ['hook', 'Exploiting the vulnerable'], ['score', 'Social scoring'], ['police', 'Predicting who will commit a crime'],
  ['faces', 'Scraping faces off the internet'], ['mood', 'Reading emotions at work or school'], ['finger', 'Sorting people by their biometrics'], ['camera', 'Live face recognition by the police']];

function Banned() {
  const show = ({ currentTarget: { parentElement: box } }) => { if (!box.open) box.querySelectorAll('li').forEach((ban, i) => rise(ban, 35 * Math.min(i, 5))); };
  return (
    <details>
      <summary onClick={show}>Show me what is banned</summary>
      <p>Article 5 of the AI Act bans these uses, some of them with narrow exceptions.</p>
      <ul className="banned">{BANNED.map(([picture, name]) => <li key={picture}><Sign level="prohibited" picture={picture} /><span>{name}</span></li>)}</ul>
    </details>
  );
}
