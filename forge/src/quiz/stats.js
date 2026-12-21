// Site-wide totals of "Beat the law" in Forge app storage: how many rounds were played, how many answers were right, how
// often each case was missed, and the first and the last day. No account id, no name, no time of day and no record of a
// single round, so nobody can read from them who played: ActPath counts rounds, never people.
import { randomUUID } from 'node:crypto';
import { kvs } from '@forge/kvs';
import { ActPathError } from '../actpath.js';
import { ROUND_SIZE, caseById } from './round.js';

const TOTALS = 'quiz:v1:totals';
const LOCK = 'quiz:v1:lock';
/** Forge stops a resolver after 25 seconds, so a lock older than this was left behind by one that was stopped. */
const DEAD_AFTER_MS = 30_000;
const LOCK_OPTIONS = { keyPolicy: 'FAIL_IF_EXISTS', ttl: { value: 1, unit: 'MINUTES' } };
const GIVE_UP_AFTER_MS = 10_000;

/** Totals are shown from this many rounds on: with fewer, a number could still be pinned on one colleague. */
export const MIN_ROUNDS = 5;
/** A case is called the hardest one only when it was played this often and most of those answers were wrong. */
const MIN_PLAYS = 3;

/** The totals after one more round (pure). `score` comes from scoreRound, never from the browser. */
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
 * What a screen may show of the totals (pure): the number of rounds, and from MIN_ROUNDS on also the share of right
 * answers, the first day and the case that most people get wrong.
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

/** One attempt to take the lock: true when this round holds it now. */
async function takeLock(store, token, at) {
  try {
    await store.set(LOCK, { token, at }, LOCK_OPTIONS);
    return true;
  } catch { /* another round holds it, or storage did not answer: look below, then try again */ }
  const held = await store.get(LOCK);
  if (!held || at - held.at < DEAD_AFTER_MS) return held?.token === token;
  // Expired keys can stay readable for a while, so a dead lock is taken over here. Only one of the waiting rounds can
  // create this key, so only one goes on.
  try { await store.set(`${LOCK}:after:${held.token}`, true, LOCK_OPTIONS); } catch { return false; }
  await store.set(LOCK, { token, at }, { ...LOCK_OPTIONS, keyPolicy: 'OVERRIDE' });
  return true;
}

/**
 * Add one finished round to the totals and return them. App storage cannot add to a number, so rounds that finish at the
 * same moment take turns; one that cannot get its turn fails, it never overwrites another.
 * @param {{ right: number, cases: { id: string, right: boolean }[] }} score
 * @param {{ store?: any, now?: () => number, wait?: (ms: number) => Promise<void> }} [options]
 */
export async function addRound(score, { store = kvs, now = Date.now, wait = (ms) => new Promise((done) => { setTimeout(done, ms); }) } = {}) {
  const token = randomUUID();
  const giveUpAt = now() + GIVE_UP_AFTER_MS;
  while (!(await takeLock(store, token, now()))) {
    if (now() >= giveUpAt) throw new ActPathError('Too many rounds finished at the same time, so this one was not counted.', 503);
    await wait(100 + Math.random() * 150);
  }
  try {
    const totals = withRound(await store.get(TOTALS), score, new Date(now()).toISOString().slice(0, 10));
    await store.set(TOTALS, totals);
    return totals;
  } finally {
    // A lock that cannot be removed now is taken over after DEAD_AFTER_MS.
    await store.delete(LOCK).catch(() => {});
  }
}

export const readTotals = (store = kvs) => store.get(TOTALS);
