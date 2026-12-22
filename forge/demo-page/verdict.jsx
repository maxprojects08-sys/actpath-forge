import React from 'react';
import { displayLabel, riskStyle } from '../src/frontend/components/model.js';
import { levelOf, pictureOf, Sign } from './signs.jsx';

/** Answers without a verdict, in the words of the list. */
export const [ASKS_FIRST, NO_AI] = ['Asks first', 'No AI'];
const [ONE_QUESTION, NOT_ABOUT_AI] = ['One question first', 'No AI in this text'];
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
/**
 * How a verdict is set beside its sign on a large screen: on how many lines, and how wide the longer one is in its own type
 * size. It gets as large as the space there allows. Any other word stays on one line, with half its type size per letter.
 */
const SET = {
  'Possibly prohibited': [2, 4.35], Prohibited: [1, 4.4], 'High-risk': [1, 3.95], 'Not high-risk': [2, 3.85], 'Transparency duties': [2, 5.7], 'General-purpose AI': [2, 4.45],
  'Minimal risk': [1, 5.05], 'Outside the AI Act': [2, 4.15], [ONE_QUESTION]: [2, 5.55], [NOT_ABOUT_AI]: [2, 3.6], 'Checking…': [1, 4.75],
};
/** The answer at a glance: the sign, the verdict, the words of the ticket that lead to it, and whether it is live. */
export function Verdict({ sign, answer, status, before, children }) {
  const word = answer ? wordFor(answer.label) : 'Checking…';
  const [lines, wide] = SET[word] ?? [1, word.length / 2];
  return (
    <div className="verdict" data-waiting={answer ? undefined : ''}>
      <Sign key={`${sign.level} ${sign.picture}`} {...sign} className="large" />
      <div>
        <p className="word" style={{ '--lines': lines, '--wide': wide }}>{word}</p>
        {answer ? <p className="because"><Because answer={answer} /></p> : null}
        {before && answer ? <p className="moved"><Sign level={before.level} picture={before.picture} /> Before: {wordFor(before.label)}</p> : null}
        <div className="next">{children}{answer && status ? <p className="status">{status}</p> : null}</div>
      </div>
    </div>
  );
}
export const wordFor = (label) => ({ [ASKS_FIRST]: ONE_QUESTION, [NO_AI]: NOT_ABOUT_AI }[label] ?? (label ? riskStyle(label).short : 'No answer'));
function Because({ answer: { label, triggers, level } }) {
  if (label === ASKS_FIRST) return 'A fact is missing that changes the answer.';
  if (label === NO_AI) return 'The AI Act is about AI systems.';
  if (!label) return null;
  const phrases = [...new Set(triggers.filter(({ provision }) => pictureOf([provision], level) !== 'ai').map(({ phrase }) => phrase))];
  if (!phrases.length) return riskStyle(label).meaning;
  return <>{phrases.join(' ').includes(' ') ? 'The words that decide' : 'The word that decides'}: “{phrases.join('” and “')}”</>;
}
