// How the four answers and the two sides of "Beat the law" look. The answers take their colours from lines.js, like every
// other feature here. The points have their own two colours, because red and green already mean banned and harmless.
import { ANSWERS } from '../../quiz/round.js';
import { verdictLine } from './lines.js';

/** `hint` explains the answer on its button, `says` states it once the player has chosen. */
const WORDS = {
  banned: { hint: 'Not allowed in the EU', says: 'This is banned.' },
  'high-risk': { hint: 'Allowed, with strict duties', says: 'This is high-risk.' },
  'tell-people': { hint: 'Allowed, if people know it is AI', says: 'People must be able to tell it is AI.' },
  'no-special-rules': { hint: 'Only the general duties', says: 'No special rules apply.' },
};

/** The four answers with their words and colours, in the order of the buttons. */
export const OPTIONS = ANSWERS.map(({ id, label, verdicts }) => ({
  id, label, ...WORDS[id], colors: verdictLine({ status: 'classified', verdict: { label: verdicts[0] } }).colors,
}));

/** @param {string} id */
export const optionFor = (id) => OPTIONS.find((option) => option.id === id);

/** The two sides of the match: a right answer is a point for you, a wrong one a point for the law. */
export const SIDES = {
  you: { label: 'You', point: 'Point for you', glyph: 'check-mark', background: 'color.background.discovery.bold' },
  law: { label: 'The law', point: 'Point for the law', glyph: 'cross', background: 'color.background.neutral.bold' },
};
