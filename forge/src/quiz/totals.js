// The site-wide totals of "Beat the law" as plain data: how many rounds were played, how many answers were right, how
// often each case was missed, and the first and the last day. No account id, no name, no time of day and no record of a
// single round, so nobody can read from them who played: ActPath counts rounds, never people. store.js keeps them.
import { ROUND_SIZE, caseById } from './round.js';

/** Totals are shown from this many rounds on: with fewer, a number could still be pinned on one colleague. */
const MIN_ROUNDS = 5;
/** A case is called the hardest one only when it was played this often and most of those answers were wrong. */
const MIN_PLAYS = 3;

/**
 * The totals after one more round.
 * @param {any} totals the totals so far, or nothing before the first round
 * @param {{ right: number, cases: { id: string, right: boolean }[] }} score from scoreRound, never from the browser
 * @param {string} day YYYY-MM-DD
 */
export function withRound(totals, score, day) {
  const cases = { ...(totals?.cases ?? {}) };
  for (const { id, right } of score.cases) {
    const { played = 0, wrong = 0 } = cases[id] ?? {};
    cases[id] = { played: played + 1, wrong: wrong + (right ? 0 : 1) };
  }
  return {
    rounds: (totals?.rounds ?? 0) + 1,
    right: (totals?.right ?? 0) + score.right,
    first: totals?.first ?? day,
    last: day,
    cases,
  };
}

/**
 * What a screen may show of the totals: the number of rounds, and from MIN_ROUNDS on also the share of right answers, the
 * first day and the case that most people get wrong.
 * @returns {{ rounds: number, share?: number, since?: string, hardest?: { name: string, wrong: number, played: number } | null }}
 */
export function siteStats(totals) {
  const rounds = totals?.rounds ?? 0;
  if (rounds < MIN_ROUNDS) return { rounds };
  const [hardest] = Object.entries(totals.cases)
    .map(([id, { played, wrong }]) => ({ name: caseById(id)?.name, played, wrong }))
    .filter(({ name, played, wrong }) => name && played >= MIN_PLAYS && wrong * 2 > played)
    .sort((a, b) => b.wrong / b.played - a.wrong / a.played || b.played - a.played);
  return { rounds, share: Math.round((100 * totals.right) / (rounds * ROUND_SIZE)), since: totals.first, hardest: hardest ?? null };
}
