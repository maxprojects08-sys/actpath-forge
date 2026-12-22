// The totals of "Beat the law" (totals.js) in Forge app storage, safe for rounds that finish at the same moment.
import { randomUUID } from 'node:crypto';
import { kvs } from '@forge/kvs';
import { ActPathError } from '../actpath.js';
import { withRound } from './totals.js';

const TOTALS = 'quiz:v1:totals';
const LOCK = 'quiz:v1:lock';
/** Forge stops a resolver after 25 seconds, so a lock older than this was left behind by one that was stopped. */
const DEAD_AFTER_MS = 30_000;
const GIVE_UP_AFTER_MS = 10_000;
const ONLY_ONCE = { keyPolicy: 'FAIL_IF_EXISTS' };

/** One attempt to take the lock: true when this round holds it now. */
async function takeLock(store, token, at) {
  try {
    await store.set(LOCK, { token, at }, ONLY_ONCE);
    return true;
  } catch { /* another round holds it, or storage did not answer: look below, then try again */ }
  const held = await store.get(LOCK);
  if (!held || at - held.at < DEAD_AFTER_MS) return held?.token === token;
  // The round that held the lock was stopped half way. Of the rounds that wait, only one can create this key, so only
  // one takes the lock over.
  try { await store.set(`${LOCK}:after:${held.token}`, true, { ...ONLY_ONCE, ttl: { value: 1, unit: 'HOURS' } }); } catch { return false; }
  await store.set(LOCK, { token, at });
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
