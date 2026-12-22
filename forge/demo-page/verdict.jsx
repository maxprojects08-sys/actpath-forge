import React from 'react';
import { displayLabel, leadTrigger, riskStyle, tidyQuote } from '../src/frontend/components/model.js';
import { decidingWords } from './marks.js';
import { levelOf, pictureOf, Sign } from './signs.jsx';

/** Answers without a verdict. `NOT_SURE` is a low one for a text that is not in English: the panel does not trust it either. */
export const [ASKS_FIRST, NO_AI, NOT_SURE] = ['question', 'not-ai', 'language-unsure'];
/**
 * What the page itself needs from the panel's answer: the verdict's label (or one of the three above, or null when the
 * service gave none), its sign, the words of the ticket to mark, the words that decided, and the question.
 */
export function answerIn({ kind, result }) {
  const { verdict = null, system, question } = kind === NOT_SURE ? {} : result ?? {};
  const label = verdict ? displayLabel(verdict.label, verdict.plain_label) : [ASKS_FIRST, NO_AI, NOT_SURE].includes(kind) ? kind : null;
  const triggers = (verdict?.triggers ?? []).map(({ quote, phrase, provision }) => ({ words: decidingWords({ quote: tidyQuote({ quote, phrase }, true), phrase }), provision }));
  const lead = leadTrigger(verdict);
  const decided = lead ? triggers[verdict.triggers.indexOf(lead)] : null;
  const level = levelOf(label);
  return {
    label, level, decided, question: question?.question,
    picture: label === NO_AI ? 'page' : pictureOf(triggers.map(({ provision }) => provision), level),
    // The words that decided are marked more strongly than the others, or than what ActPath has understood before a verdict.
    words: verdict ? triggers.map(({ words }) => ({ quote: words, phrase: words === decided?.words ? words : null })) : (system?.understood ?? []).map(({ phrase }) => ({ quote: phrase })),
  };
}
const WITHOUT_VERDICT = { [ASKS_FIRST]: 'One question first', [NO_AI]: 'No AI system described', [NOT_SURE]: 'No verdict yet' };
/**
 * How a verdict is set beside its sign on a large screen: on how many lines, and how wide the longer one is in its own type
 * size. It gets as large as the space there allows. Any other word stays on one line, with half its type size per letter.
 */
const SET = {
  'Possibly prohibited': [2, 4.35], Prohibited: [1, 4.4], 'High-risk': [1, 3.95], 'Not high-risk': [2, 3.85], 'Transparency duties': [2, 5.7], 'General-purpose AI': [2, 4.45],
  'Minimal risk': [1, 5.05], 'Outside the AI Act': [2, 4.15], 'One question first': [2, 5.55], 'No AI system described': [2, 5.6], 'No verdict yet': [2, 4.9], 'Checking…': [1, 4.75],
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
        {answer ? <p className="because">{because(answer)}</p> : null}
        {before && answer ? <p className="moved"><Sign level={before.level} picture={before.picture} /> Before: {wordFor(before.label)}</p> : null}
        <div className="next">{children}{answer && status ? <p className="status">{status}</p> : null}</div>
      </div>
    </div>
  );
}
export const wordFor = (label) => WITHOUT_VERDICT[label] ?? (label ? riskStyle(label).short : 'No answer');
/** What an answer means when no words of the ticket decided it. The other labels keep the panel's own sentence. */
const MEANINGS = {
  [ASKS_FIRST]: 'Answer it in the panel to get the verdict.',
  [NO_AI]: 'The AI Act is only about AI.',
  [NOT_SURE]: 'This text does not look like English, so ActPath may have missed something.',
  'HIGH-RISK': 'Allowed, with strict duties.',
  MINIMAL: 'Only the general duties apply.',
  'OUT OF SCOPE': 'The AI Act does not apply to this as described.',
};
function because({ label, decided }) {
  if (decided) return `${decided.words.includes(' ') ? 'The words that decide' : 'The word that decides'}: “${decided.words}”`;
  return label ? MEANINGS[label] ?? riskStyle(label).meaning : 'The panel says why.';
}
/**
 * The answer as a screen reader hears it, once: the verdict first, then the ticket's `name` and why. Without an AI, or
 * without an answer, the panel's own card is read out too and says why.
 */
export function spoken(answer, name, before) {
  const { label, decided, question } = answer;
  const why = decided ? `${because(answer)}, ${decided.provision}.` : question ?? (label && label !== NO_AI ? because(answer) : null);
  return [`${wordFor(label)}: ${name}.`, why, before && `Before: ${wordFor(before.label)}.`].filter(Boolean).join(' ');
}
