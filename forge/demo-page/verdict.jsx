import React, { useState } from 'react';
import { displayLabel, eurlexUrlFor, leadTrigger, riskStyle, tidyQuote } from '../src/frontend/components/model.js';
import { Icon } from './icons.jsx';
import { decidingWords } from './marks.js';
import { calm } from './moving.js';
import { reasonFor } from './reasons.js';
import { levelOf, pictureOf, Sign } from './signs.jsx';

/**
 * Answers without a verdict. `NOT_SURE` is a low one for a text that is not in English: the panel does not trust it either.
 * `OTHER_LAW` is a use that another law forbids, so the AI Act has no risk level for it (`other_law` of the service).
 */
export const [ASKS_FIRST, NO_AI, NOT_SURE, OTHER_LAW] = ['question', 'not-ai', 'language-unsure', 'other-law'];
/**
 * What the page itself needs from the panel's answer: the verdict's label (or one of the three above, or null when the
 * service gave none), its sign, the words of the ticket to mark, the words that decided, and the question.
 */
export function answerIn({ kind, result, message, retryable }) {
  if (result?.other_law) return { label: OTHER_LAW, level: 'stop', headline: result.other_law.title, problem: result.other_law.text, picture: null, words: [] };
  const { verdict = null, system, question } = kind === NOT_SURE ? {} : result ?? {};
  const label = verdict ? displayLabel(verdict.label, verdict.plain_label) : [ASKS_FIRST, NO_AI, NOT_SURE].includes(kind) ? kind : null;
  const triggers = (verdict?.triggers ?? []).map(({ quote, phrase, provision }) => ({ words: decidingWords({ quote: tidyQuote({ quote, phrase }, true), phrase }), provision }));
  const lead = leadTrigger(verdict);
  const decided = lead ? triggers[verdict.triggers.indexOf(lead)] : null;
  const level = levelOf(label);
  return {
    label, level, decided, question: question?.question, asks: question?.id,
    // A provider's duty stays with the provider, but whoever uses the AI should know of it.
    theirs: label === 'MINIMAL' ? triggers.find(({ provision }) => THEIR_DUTY[provision])?.provision : undefined,
    offers: question?.options?.map(({ label: name }) => name) ?? ONLY_BUTTON[kind]?.filter(() => retryable !== false),
    // Why there is no verdict, in the words of the panel
    problem: label ? null : message ?? 'ActPath found no AI system in it that it can classify.',
    picture: label === NO_AI ? 'page' : pictureOf(triggers.map(({ provision }) => provision), level),
    // The words that decided are marked more strongly than the others, or than what ActPath has understood before a verdict.
    words: verdict ? triggers.map(({ words }) => ({ quote: words, phrase: words === decided?.words ? words : null })) : (system?.understood ?? []).map(({ phrase }) => ({ quote: phrase })),
  };
}
/** The one button that the panel has in these states. The stand has it too, so nobody has to open the panel for it. */
const ONLY_BUTTON = { [NO_AI]: ['It does use AI, check it'], error: ['Try again'], 'no-verdict': ['Check again'] };
const WITHOUT_VERDICT = { [ASKS_FIRST]: 'One question first', [NO_AI]: 'No AI system described', [NOT_SURE]: 'No verdict yet', [OTHER_LAW]: 'Another law forbids this' };
/** What the company that built the AI has to do, by the article that says so. */
const THEIR_DUTY = {
  'Article 50(1)': 'The company that built it has to make sure that people are told it is an AI. Ask them how.',
  'Article 50(2)': 'The company that built it has to mark what it makes as AI-made. Ask them how.',
};
/** What the service calls a use that it knows and that is on none of the law's lists. */
const HARMLESS = new Set(['Fraud detection', 'Transcription (speech to text)', 'Translation', 'Predictive maintenance', 'Quality inspection', 'Demand and sales forecasting', 'Inventory and stock', 'Route planning and logistics',
  'Email spam filtering', 'Coding assistant', 'Email writing and replies', 'Document summarisation', 'Document scanning and data extraction', 'Accounting and bookkeeping', 'Writing and grammar help', 'Agriculture and farming', 'Cooking and recipes', 'Weather', 'Games and chess']);
const WHO_BUILT_IT = new Set(['You build the AI, or have it built, under your name', 'You use an AI built by someone else']);
/**
 * "Minimal risk" only because nothing in a visitor's text matched is no reason for a green sign: the text may just not say
 * enough. It stays green when the service knows the use, and all that it understood is about that.
 */
export function unlessNothingFound(answer, { system } = {}) {
  if (answer.label !== 'MINIMAL' || answer.decided || answer.theirs) return answer;
  const uses = (system?.understood ?? []).map(({ fact }) => fact).filter((fact) => !WHO_BUILT_IT.has(fact));
  return uses.length && uses.every((fact) => HARMLESS.has(fact)) ? answer : { ...answer, level: 'open', picture: 'ai', headline: 'Nothing found yet', unsure: true };
}
/** Whether the app has a verdict, with its duties. Without one there is nothing to explain yet. */
export const isVerdict = (answer) => Boolean(answer?.label) && !Object.hasOwn(WITHOUT_VERDICT, answer.label);

/** The place in the law, without the engine's own word for the topic behind it: "Annex III point 4(a)". */
const articleOf = ({ provision = '' }) => provision.replace(/\s+\([a-z][^)]*\)$/, '');
/** It opens on EUR-Lex, like every article in the app's panel. */
function Article({ name }) {
  const url = eurlexUrlFor(name);
  return url ? <a className="article" href={url} target="_blank" rel="noopener noreferrer">{name}<svg className="out" aria-hidden="true" viewBox="0 0 10 10"><path d="M2.5 1.5h6v6M8.2 1.8 1.5 8.5" fill="none" stroke="currentColor" strokeWidth="1.7" /></svg><span className="hidden"> (opens EUR-Lex in a new tab)</span></a> : <span className="article">{name}</span>;
}
/** The longest that the words in the ticket stay lit. */
const SHOWN_MS = 1600;
/** Shows the words that decided in the ticket: brings them into view, and lights them up as soon as they are there. */
function showInTicket() {
  const words = [...document.querySelectorAll('.ticket mark b')];
  if (!words.length) return;
  const light = () => words.forEach((word) => {
    delete word.dataset.shown;
    word.getBoundingClientRect(); // so that the browser starts it again
    word.dataset.shown = '';
    const end = () => { delete word.dataset.shown; clearTimeout(timer); word.removeEventListener('animationend', end); };
    const timer = setTimeout(end, SHOWN_MS);
    word.addEventListener('animationend', end);
  });
  const { top, bottom } = words[0].getBoundingClientRect();
  if (top >= (document.querySelector('.top')?.getBoundingClientRect().bottom ?? 0) && bottom <= window.innerHeight) { light(); return; }
  const arrived = new IntersectionObserver(([{ isIntersecting }]) => { if (isIntersecting) { arrived.disconnect(); light(); } }, { threshold: 1, rootMargin: '-20% 0px' });
  arrived.observe(words[0]);
  words[0].scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' });
}
/** The words of the ticket, in the sentence about them. A real button cannot break into two lines like the text around it. */
function Quoted({ words }) {
  const onKeyDown = (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); showInTicket(); } };
  return <span className="quoted" role="button" tabIndex={0} aria-label={`“${words}”: show these words in the ticket`} onClick={showInTicket} onKeyDown={onKeyDown}>“{words}”</span>;
}
/** Another law's reason can be a whole paragraph. Its first sentence says what it comes to. */
const firstSentence = (text) => text.match(/^(.{20,}?[a-z\d)”’][.!?])\s+(\S.*)$/s)?.slice(1) ?? [text];
/** "No green light: this can be a crime" is easier to read when the reason has a line of its own. */
const inTwoLines = (title) => title.split(/(?<=: )/).map((part, i) => <React.Fragment key={part}>{i ? <br /> : null}{part}</React.Fragment>);
/**
 * The answer at a glance: the sign, the verdict, the words of the ticket that lead to it, and whether it is live. It arrives
 * like a road sign that is put up (result.css). `turn` is the check it belongs to: a new one plays that again, by the keys
 * of the parts. A live answer that says the same as the recorded one has the same keys, and the headline has none, because it has the keyboard.
 */
export function Verdict({ turn, sign, answer, status, before, onReply, onEdit, children }) {
  const title = answer ? titleOf(answer) : 'Checking…';
  const [means, more] = !answer ? [] : answer.label === OTHER_LAW ? firstSentence(meaningOf(answer)) : [meaningOf(answer)];
  return (
    <section className="verdict" data-waiting={answer ? undefined : ''}>
      <span className="ground" key={`${turn} ${sign.level}`} aria-hidden="true" />
      <div className="wide">
        {children}
        <Sign key={`${turn} ${sign.level} ${sign.picture} ${Boolean(answer)}`} {...sign} className="large" />
        <div className="words">
          <h1 className="word"><span key={`${turn} ${title}`}>{answer?.label === OTHER_LAW ? inTwoLines(title) : title}</span></h1>
          {answer ? <p className="means" key={`${turn} ${means}`}>{means}</p> : null}
          {more ? <p className="reason">{more}</p> : null}
          {answer?.decided ? <p className="because" key={`${turn} ${because(answer)}`}>{leadIn(answer)}<Quoted words={answer.decided.words} />, <Article name={articleOf(answer.decided)} /></p> : null}
          {answer?.unsure ? <p className="next"><button type="button" className="button" onClick={onEdit}><Icon name="pencil" />Add a detail</button></p> : null}
          {before && answer ? <p className="moved" key={`${turn} before`}><Sign level={before.level} picture={before.picture} /> Before: {wordFor(before.label)}</p> : null}
          {answer?.offers ? <p className="next">{answer.offers.map((name, i) => <button key={name} type="button" className="button" onClick={() => onReply(i)}>{name}</button>)}</p> : null}
          {answer && status ? <p className="status" key={`${turn} status`}><span key={status}>{status}</span></p> : null}
        </div>
      </div>
    </section>
  );
}
/** Buttons that stay where they are while the next answer is on its way: the pressed one says so, and no other one counts. */
function useOnePress(asking, onReply) {
  const [pressed, setPressed] = useState(null);
  return (i) => ({
    'data-pressed': asking && pressed === i ? '' : undefined, 'aria-disabled': asking || undefined,
    // The next question can be there before the second click of a double click, which is no answer to it.
    onClick: ({ detail }) => { if (!asking && detail < 2) { setPressed(i); onReply(i); } },
  });
}
/** A fact is missing. The answers press the buttons of the app's own panel, and `given` are the ones to the questions before. */
export function Question({ answer, status, asking, given, onReply, onTakeBack, children }) {
  const press = useOnePress(asking, onReply);
  // Some questions explain a word of the law first. The headline is the sentence that asks.
  const explained = answer.question.split(/(?<=[a-z)”]{2}[.?!])\s+(?=[A-Z“])/);
  const asked = explained.pop();
  return (
    <section className="question" aria-busy={asking || undefined}>
      <div className="wide">
        {children}
        <h1>{asked}</h1>
        {explained.length ? <p className="lead fuller">{explained.join(' ')}</p> : null}
        <p className="lead">The law treats these cases differently, so ActPath asks before it answers.</p>
        <ul className="next">{answer.offers.map((name, i) => <li key={name}><button type="button" {...press(i)}>{name}{NOTES[name] ? <small>{NOTES[name]}</small> : null}</button></li>)}</ul>
        {HELP[answer.asks] ? <p className="help">{HELP[answer.asks]}</p> : null}
        {given.length ? <p className="given">You said: {given.join(', ')}. <button type="button" className="quiet" onClick={onTakeBack}>Change answers</button></p> : null}
        {status && !status.startsWith('Answered') ? <p className="status">{status}</p> : null}
      </div>
    </section>
  );
}
/** The questions are the app's own. Some of them need a word more for whoever only tries the page. */
const HELP = {
  role: 'Just trying out an idea? Choose the second one. You can change it later.',
  annex_i_product: 'In other words: does an independent test lab have to approve the product before it is sold?',
};
const NOTES = { 'We provide the general-purpose AI model itself': 'Only for makers of models like GPT or Claude.' };
/** The app has no verdict: it says why, and what can be done now. */
export function NoVerdict({ answer, status, asking, onReply, onEdit, children }) {
  const press = useOnePress(asking, onReply);
  const offers = answer.offers ?? [];
  return (
    <section className="question" aria-busy={asking || undefined}>
      <div className="wide">
        {children}
        <h1 className="word">{wordFor(answer.label)}</h1>
        <p className="lead because">{meaningOf(answer)}</p>
        {answer.label === NOT_SURE ? <p className="lead">Describe the AI in English: what it does, who uses it and on whom. Then check it again.</p> : null}
        <p className="ways">
          {offers.map((name, i) => <button key={name} type="button" className="button" {...press(i)}>{asking ? 'Checking…' : name}</button>)}
          <button type="button" className={offers.length ? 'button second' : 'button'} onClick={onEdit}>Edit the text</button>
        </p>
        {status && !asking ? <p className="status">{status}</p> : null}
      </div>
    </section>
  );
}
export const wordFor = (label) => WITHOUT_VERDICT[label] ?? (label ? riskStyle(label).short : 'No answer');
/** The headline of an answer. Most have the name that the app gives them. */
export const titleOf = ({ label, headline }) => headline ?? wordFor(label);
/** What an answer means, in one sentence. The other labels keep the panel's own. */
export const MEANINGS = {
  PROHIBITED: 'It may be banned in the EU. Stop until a lawyer has checked it.',
  'POSSIBLY PROHIBITED': 'It may be banned in the EU. Stop until a lawyer has checked it.',
  TRANSPARENCY: 'Allowed, if people know it is AI.',
  [NO_AI]: 'This text does not say that it uses AI, and the AI Act is only about AI.',
  [NOT_SURE]: 'This text does not look like English, so ActPath may have missed something.',
  'HIGH-RISK': 'Allowed, with strict duties.',
  MINIMAL: 'ActPath found nothing in this text that is on the AI Act’s lists, so only the general duties apply.',
  'OUT OF SCOPE': 'The AI Act does not apply to this as described.',
};
const NOTHING_FOUND = 'ActPath found nothing in this text that is on the AI Act’s lists. Say who the AI affects and what it decides, and check again.';
function meaningOf({ label, question, problem, unsure, theirs }) {
  if (question || problem) return question ?? problem;
  return unsure ? NOTHING_FOUND : THEIR_DUTY[theirs] ?? MEANINGS[label] ?? riskStyle(label).meaning;
}
/** Why: what the law says about such a use, and the words of the ticket that led there. */
const leadIn = ({ decided }) => [reasonFor(decided.provision), 'ActPath noticed '].filter(Boolean).join(' ');
const because = (answer) => `${leadIn(answer)}“${answer.decided.words}”`;
/** The answer as a screen reader hears it, once: the verdict first, then the ticket's `name` and why. */
export function spoken(answer, name, before) {
  const { decided } = answer;
  return [`${titleOf(answer)}: ${name}.`, meaningOf(answer), decided && `${because(answer)}, ${articleOf(decided)}.`, before && `Before: ${wordFor(before.label)}.`].filter(Boolean).join(' ');
}
