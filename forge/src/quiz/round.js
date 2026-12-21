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

/**
 * Deal a round of cases the player has not seen yet. When the unseen cases can no longer make a mixed round, the pool
 * starts again (only the round just played is kept out of it, so "Play again" never repeats a case at once).
 * @param {string[]} seen ids of the cases already shown on this page, oldest first
 * @param {() => number} [random]
 * @returns {any[]} five cases in random order
 */
export function dealRound(seen = [], random = Math.random) {
  const unseen = CASES.filter((item) => !seen.includes(item.id));
  const lastRound = seen.slice(-ROUND_SIZE);
  return mixed(unseen, random) ?? mixed(CASES.filter((item) => !lastRound.includes(item.id)), random);
}

function mixed(pool, random) {
  const deck = shuffled(pool, random);
  const picked = ALWAYS.map((answer) => deck.find((item) => item.answer === answer));
  if (picked.some((item) => !item) || deck.length < ROUND_SIZE) return null;
  const rest = deck.filter((item) => !picked.includes(item)).slice(0, ROUND_SIZE - picked.length);
  return shuffled([...picked, ...rest], random);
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
