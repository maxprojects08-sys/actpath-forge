// How the four answers and the two sides of "Beat the law" look. The answers take their colours from lines.js, like every
// other feature here. The points have their own two colours, because red and green already mean banned and harmless.
import { ANSWERS } from '../../quiz/round.js';
import { verdictLine } from './lines.js';

const HINTS = {
  banned: 'Not allowed in the EU',
  'high-risk': 'Allowed, with strict duties',
  'tell-people': 'Allowed, if people know it is AI',
  'no-special-rules': 'Only the general duties',
};

/** The four answers with their short explanation and colours, in the order of the buttons. */
export const OPTIONS = ANSWERS.map(({ id, label, verdicts }) => ({
  id, label, hint: HINTS[id], colors: verdictLine({ status: 'classified', verdict: { label: verdicts[0] } }).colors,
}));

/** @param {string} id */
export const optionFor = (id) => OPTIONS.find((option) => option.id === id);

/** The two sides of the match: a right answer is a point for you, a wrong one a point for the law. */
export const SIDES = {
  you: { label: 'You', glyph: 'check-mark', background: 'color.background.discovery.bold' },
  law: { label: 'The law', glyph: 'cross', background: 'color.background.neutral.bold' },
};
