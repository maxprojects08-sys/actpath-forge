import React from 'react';
import { displayLabel, riskStyle } from '../src/frontend/components/model.js';
import { levelOf, pictureOf, Sign } from './signs.jsx';

/** Answers without a verdict, in the words of the list. */
export const [ASKS_FIRST, NO_AI] = ['Asks first', 'No AI'];
/**
 * What the page itself needs from the panel's answer: the verdict's label (or `ASKS_FIRST` or `NO_AI`, or null when the
 * service gave none), its sign, the words of the ticket to mark, and the words that decided.
 */
export function answerIn({ kind, result }) {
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
/** The answer at a glance: the sign, the verdict, the words of the ticket that lead to it, and whether it is live. */
export function Verdict({ sign, answer, status, before, children }) {
  const word = answer ? wordFor(answer.label) : 'Checking…';
  return (
    <div className="verdict" data-waiting={answer ? undefined : ''}>
      <Sign key={`${sign.level} ${sign.picture}`} {...sign} className="large" />
      <div>
        <p className="word" style={{ '--chars': before && answer ? word.length : longestLine(word) }}>{word}</p>
        {answer ? <p className="because"><Because answer={answer} /></p> : null}
        {before && answer ? <p className="moved"><Sign level={before.level} picture={before.picture} /> Before: {wordFor(before.label)}</p> : null}
        <div className="next">{children}{answer && status ? <p className="status">{status}</p> : null}</div>
      </div>
    </div>
  );
}
export const wordFor = (label) => ({ [ASKS_FIRST]: 'One question first', [NO_AI]: 'No AI in this text' }[label] ?? (label ? riskStyle(label).short : 'No answer'));
/** The characters in the longer line of a verdict on two lines. On a large screen the word is as large as this line allows. */
function longestLine(word) {
  const words = word.replace('…', '...').split(' ');
  return Math.min(...words.map((_, i) => Math.max(words.slice(0, i).join(' ').length, words.slice(i).join(' ').length)));
}
function Because({ answer: { label, triggers, level } }) {
  if (label === ASKS_FIRST) return 'A fact is missing that changes the answer.';
  if (label === NO_AI) return 'The AI Act is about AI systems.';
  if (!label) return null;
  const phrases = [...new Set(triggers.filter(({ provision }) => pictureOf([provision], level) !== 'ai').map(({ phrase }) => phrase))];
  if (!phrases.length) return riskStyle(label).meaning;
  return <>{phrases.join(' ').includes(' ') ? 'The words that decide' : 'The word that decides'}: “{phrases.join('” and “')}”</>;
}
