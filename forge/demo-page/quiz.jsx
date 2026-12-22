import React, { useEffect, useRef, useState } from 'react';
import { DOCUMENTS } from '../src/quiz/cases.js';
import { lawUrl } from '../src/quiz/law.js';
import { caseById, dealRound, ROUND_SIZE, scoreRound } from '../src/quiz/round.js';
import { optionFor, OPTIONS } from '../src/frontend/features/quizLook.js';
import { INSTALL } from './links.js';
import { calm } from './moving.js';
import { pictureOf, Sign } from './signs.jsx';
import { useFromTop } from './steps.js';

/** The sign of each answer, so that the quiz and the answers to a ticket speak the same language. */
const LEVEL = { banned: 'prohibited', 'high-risk': 'high', 'tell-people': 'transparency', 'no-special-rules': 'minimal' };
/** What stands under an answer. The two that have another name on the rest of this page say so. */
const HINTS = { 'tell-people': 'Transparency duties: people must know it is AI', 'no-special-rules': 'Minimal risk: only the general duties' };
/** The sign that the law gives a case, with a picture of what it is about. */
const signOf = ({ law, answer }) => ({ level: LEVEL[answer], picture: pictureOf([law.provision], LEVEL[answer]) });
const newRound = ({ cases, seen }) => ({ cases, seen, at: 0, given: [] });

/** The app's quiz "Beat the law", one case per screen: the same cases, rules and answers (src/quiz). */
export function Quiz({ hidden }) {
  const [round, setRound] = useState(() => newRound(dealRound([], { opening: true })));
  const { cases, at, given } = round;
  useFromTop(`${cases[0].id} ${at}`, !hidden);
  // The first answer to a case counts. A second click, however fast, changes nothing.
  const choose = (answer) => setRound((now) => (now.given.length > now.at ? now : { ...now, given: [...now.given, { id: now.cases[now.at].id, answer }] }));
  return (
    <section className="cases" hidden={hidden} aria-label="Quiz">
      {at < ROUND_SIZE
        ? <Case key={cases[at].id} item={cases[at]} at={at} given={given} onChoose={choose} onNext={() => setRound({ ...round, at: at + 1 })} />
        : <Score score={scoreRound(given)} onAgain={() => setRound(newRound(dealRound(round.seen)))} />}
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

function Case({ item, at, given, onChoose, onNext }) {
  const chosen = given[at]?.answer ?? null;
  const result = useRef(null);
  useEffect(() => { if (chosen) result.current.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' }); }, [chosen]);
  return (
    <div className="case" data-answered={chosen ? '' : undefined} data-level={chosen ? LEVEL[item.answer] : undefined}>
      <Steps at={at} given={given} />
      <h1><Clue text={item.text} clue={chosen ? item.clue : null} /></h1>
      <p className="lead">What does the EU AI Act say about this?</p>
      <ul className="choices">
        {OPTIONS.map(({ id, label, hint }) => <li key={id}><Choice id={id} label={label} hint={HINTS[id] ?? hint} chosen={chosen} right={item.answer} onChoose={onChoose} /></li>)}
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
      <p className="flip"><span><b>Change one detail.</b> {item.flip.text}</span> <span className="then">Then: <Sign level={LEVEL[flip.id]} /> {flip.label}</span></p>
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

/** The end of a round: the score, the five cases with the sign that the law gives them, and what to do next. */
function Score({ score: { right, total, cases }, onAgain }) {
  return (
    <div className="score">
      <h1>{right > total - right ? `You beat the law ${right} to ${total - right}` : `The law wins ${total - right} to ${right}`}</h1>
      <p className="lead">{FOLLOW_UP[right]}</p>
      <ol>
        {cases.map((entry, i) => (
          <li key={entry.id} data-right={String(entry.right)} style={{ '--nth': i }}>
            <Sign {...signOf(caseById(entry.id))} />
            <div>
              <b>{caseById(entry.id).name}</b>
              <span>{optionFor(entry.correct).label}</span>
              <span className="mine"><Point right={entry.right} />{entry.right ? 'You got it' : `You said ${optionFor(entry.answer).label}`}</span>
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
  return (
    <details>
      <summary>Show me what is banned</summary>
      <p>Article 5 of the AI Act bans these uses, some of them with narrow exceptions.</p>
      <ul className="banned">{BANNED.map(([picture, name]) => <li key={picture}><Sign level="prohibited" picture={picture} /><span>{name}</span></li>)}</ul>
    </details>
  );
}
