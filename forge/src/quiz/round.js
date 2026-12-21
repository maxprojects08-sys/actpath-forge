// One round of "Beat the law": which five cases are shown and how they are scored. No React and no Forge import, because
// the browser deals the cases with it and the resolver scores the same round again with it.
import { CASES } from './cases.js';

export const ROUND_SIZE = 5;

/** The four answers, in the order of the buttons. `tone` is a token group of features/lines.js. */
export const ANSWERS = [
  { id: 'banned', label: 'Banned', verdicts: ['PROHIBITED'] },
  { id: 'high-risk', label: 'High-risk', verdicts: ['HIGH-RISK'] },
  { id: 'tell-people', label: 'Tell people', verdicts: ['TRANSPARENCY'] },
  { id: 'no-special-rules', label: 'No special rules', verdicts: ['MINIMAL', 'NOT HIGH-RISK'] },
];

/** Every round holds at least one of each of these, so no answer can be ruled out by habit. */
const ALWAYS = ['banned', 'high-risk', 'no-special-rules'];

const byId = new Map(CASES.map((item) => [item.id, item]));

/** @param {string} id */
export const caseById = (id) => byId.get(id) ?? null;

/** @param {string} id */
export const answerLabel = (id) => ANSWERS.find((answer) => answer.id === id)?.label ?? id;

/** Fisher-Yates on a copy. @template T @param {T[]} list @param {() => number} random @returns {T[]} */
function shuffled(list, random) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** The first round ever played on a site: the pairs that look most alike, so the first minute is the best one. */
const OPENING = ['staff-emotions', 'caller-emotions', 'smile-counter', 'fictitious-faces', 'live-shoplifter'];

/**
 * Deal a round: at least one banned, one high-risk and one harmless case, in random order. No case comes back before the
 * pool is used up; then it starts again without the cases of the round before.
 * @param {string[]} [seen] ids of the cases already dealt, as returned by the round before
 * @param {{ opening?: boolean, random?: () => number }} [options] `opening`: nobody has played on this site yet
 * @returns {{ cases: any[], seen: string[] }}
 */
export function dealRound(seen = [], { opening = false, random = Math.random } = {}) {
  if (opening && !seen.length) return { cases: OPENING.map(caseById), seen: [...OPENING] };
  const unseen = shuffled(CASES.filter((item) => !seen.includes(item.id)), random);
  const enough = unseen.length >= ROUND_SIZE;
  const lastRound = seen.slice(-ROUND_SIZE);
  const again = CASES.filter((item) => seen.includes(item.id) && !lastRound.includes(item.id));
  const deck = enough ? unseen : [...unseen, ...shuffled(again, random)];

  // Leave one of each for every round that the unseen cases still have to fill.
  const roundsLeft = enough ? Math.floor(unseen.length / ROUND_SIZE) - 1 : 0;
  const count = (list, answer) => list.filter((item) => item.answer === answer).length;
  const picked = ALWAYS.map((answer) => deck.find((item) => item.answer === answer));
  for (const item of deck) {
    const spare = ALWAYS.includes(item.answer) ? count(deck, item.answer) - roundsLeft - count(picked, item.answer) : 1;
    if (picked.length < ROUND_SIZE && spare > 0 && !picked.includes(item)) picked.push(item);
  }
  const cases = shuffled(picked, random);
  const ids = cases.map((item) => item.id);
  return { cases, seen: enough ? [...seen, ...ids] : ids };
}

/**
 * Score a finished round from the case ids and the answers alone. Null when it is not a round this app dealt: a wrong
 * number of cases, an unknown or repeated case, an answer that is not one of the four.
 * @param {any} answers [{ id, answer }]
 * @returns {{ right: number, total: number, cases: { id: string, answer: string, correct: string, right: boolean }[] } | null}
 */
export function scoreRound(answers) {
  if (!Array.isArray(answers) || answers.length !== ROUND_SIZE) return null;
  const cases = answers.map((given) => {
    const item = typeof given?.id === 'string' ? caseById(given.id) : null;
    if (!item || !ANSWERS.some((answer) => answer.id === given.answer)) return null;
    return { id: item.id, answer: given.answer, correct: item.answer, right: given.answer === item.answer };
  });
  if (cases.some((item) => !item) || new Set(cases.map((item) => item.id)).size !== ROUND_SIZE) return null;
  return { right: cases.filter((item) => item.right).length, total: ROUND_SIZE, cases };
}
