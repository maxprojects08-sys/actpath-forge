import React, { useState } from 'react';
import { displayLabel, eurlexUrlFor, leadTrigger, riskStyle, tidyQuote } from '../src/frontend/components/model.js';
import { decidingWords } from './marks.js';
import { levelOf, pictureOf, Sign } from './signs.jsx';

/** Answers without a verdict. `NOT_SURE` is a low one for a text that is not in English: the panel does not trust it either. */
export const [ASKS_FIRST, NO_AI, NOT_SURE] = ['question', 'not-ai', 'language-unsure'];
/**
 * What the page itself needs from the panel's answer: the verdict's label (or one of the three above, or null when the
 * service gave none), its sign, the words of the ticket to mark, the words that decided, and the question.
 */
export function answerIn({ kind, result, message, retryable }) {
  const { verdict = null, system, question } = kind === NOT_SURE ? {} : result ?? {};
  const label = verdict ? displayLabel(verdict.label, verdict.plain_label) : [ASKS_FIRST, NO_AI, NOT_SURE].includes(kind) ? kind : null;
  const triggers = (verdict?.triggers ?? []).map(({ quote, phrase, provision }) => ({ words: decidingWords({ quote: tidyQuote({ quote, phrase }, true), phrase }), provision }));
  const lead = leadTrigger(verdict);
  const decided = lead ? triggers[verdict.triggers.indexOf(lead)] : null;
  const level = levelOf(label);
  return {
    label, level, decided, question: question?.question, offers: question?.options?.map(({ label: name }) => name) ?? ONLY_BUTTON[kind]?.filter(() => retryable !== false),
    // Why there is no verdict, in the words of the panel
    problem: label ? null : message ?? 'ActPath found no AI system in it that it can classify.',
    picture: label === NO_AI ? 'page' : pictureOf(triggers.map(({ provision }) => provision), level),
    // The words that decided are marked more strongly than the others, or than what ActPath has understood before a verdict.
    words: verdict ? triggers.map(({ words }) => ({ quote: words, phrase: words === decided?.words ? words : null })) : (system?.understood ?? []).map(({ phrase }) => ({ quote: phrase })),
  };
}
/** The one button that the panel has in these states. The stand has it too, so nobody has to open the panel for it. */
const ONLY_BUTTON = { [NO_AI]: ['Check anyway'], error: ['Try again'], 'no-verdict': ['Check again'] };
const WITHOUT_VERDICT = { [ASKS_FIRST]: 'One question first', [NO_AI]: 'No AI system described', [NOT_SURE]: 'No verdict yet' };
/** Whether the app has a verdict, with its duties. Without one there is nothing to explain yet. */
export const isVerdict = (answer) => Boolean(answer?.label) && !Object.hasOwn(WITHOUT_VERDICT, answer.label);

/** The place in the law, without the engine's own word for the topic behind it: "Annex III point 4(a)". */
const articleOf = ({ provision = '' }) => provision.replace(/\s+\([a-z][^)]*\)$/, '');
/** It opens on EUR-Lex, like every article in the app's panel. */
function Article({ name }) {
  const url = eurlexUrlFor(name);
  return url ? <a className="article" href={url} target="_blank" rel="noopener noreferrer">{name}<span className="hidden"> (opens EUR-Lex in a new tab)</span></a> : <span className="article">{name}</span>;
}
/** The answer at a glance: the sign, the verdict, the words of the ticket that lead to it, and whether it is live. */
export function Verdict({ sign, answer, status, before, onReply, children }) {
  return (
    <section className="verdict" data-waiting={answer ? undefined : ''}>
      <div className="wide">
        {children}
        <Sign key={`${sign.level} ${sign.picture}`} {...sign} className="large" />
        <div className="words">
          <h1 className="word">{answer ? wordFor(answer.label) : 'Checking…'}</h1>
          {answer ? <p className="because">{because(answer)}{answer.decided ? <>, <Article name={articleOf(answer.decided)} /></> : null}</p> : null}
          {before && answer ? <p className="moved"><Sign level={before.level} picture={before.picture} /> Before: {wordFor(before.label)}</p> : null}
          {answer?.offers ? <p className="next">{answer.offers.map((name, i) => <button key={name} type="button" className="button" onClick={() => onReply(i)}>{name}</button>)}</p> : null}
          {answer && status ? <p className="status">{status}</p> : null}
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
  return (
    <section className="question" aria-busy={asking || undefined}>
      <div className="wide">
        {children}
        <h1>{answer.question}</h1>
        <p className="lead">The law treats these cases differently, so ActPath asks before it answers.</p>
        <ul className="next">{answer.offers.map((name, i) => <li key={name}><button type="button" {...press(i)}>{name}</button></li>)}</ul>
        {given.length ? <p className="given">You said: {given.join(', ')}. <button type="button" className="quiet" onClick={onTakeBack}>Change answers</button></p> : null}
        {status ? <p className="status">{status}</p> : null}
      </div>
    </section>
  );
}
/** The app has no verdict: it says why, and what can be done now. */
export function NoVerdict({ answer, status, asking, onReply, onEdit, children }) {
  const press = useOnePress(asking, onReply);
  const offers = answer.offers ?? [];
  return (
    <section className="question" aria-busy={asking || undefined}>
      <div className="wide">
        {children}
        <h1 className="word">{wordFor(answer.label)}</h1>
        <p className="lead because">{because(answer)}</p>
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
/** What an answer means when no words of the ticket decided it. The other labels keep the panel's own sentence. */
const MEANINGS = {
  [NO_AI]: 'This text does not seem to describe an AI, and the AI Act is only about AI.',
  [NOT_SURE]: 'This text does not look like English, so ActPath may have missed something.',
  'HIGH-RISK': 'Allowed, with strict duties.',
  MINIMAL: 'Only the general duties apply.',
  'OUT OF SCOPE': 'The AI Act does not apply to this as described.',
};
function because({ label, decided, question, problem }) {
  if (question) return question;
  if (decided) return `${decided.words.includes(' ') ? 'The words that decide' : 'The word that decides'}: “${decided.words}”`;
  return label ? MEANINGS[label] ?? riskStyle(label).meaning : problem;
}
/** The answer as a screen reader hears it, once: the verdict first, then the ticket's `name` and why. */
export function spoken(answer, name, before) {
  const { label, decided } = answer;
  const why = decided ? `${because(answer)}, ${articleOf(decided)}.` : because(answer);
  return [`${wordFor(label)}: ${name}.`, why, before && `Before: ${wordFor(before.label)}.`].filter(Boolean).join(' ');
}
