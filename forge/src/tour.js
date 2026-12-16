// Forge KVS is installation-scoped; only the trusted resolver account selects a preference.
import { createHash } from 'node:crypto';
import { kvs } from '@forge/kvs';

const keyFor = (accountId) => typeof accountId === 'string' && accountId.trim()
  ? 'tour:v1:' + createHash('sha256').update(accountId).digest('hex')
  : null;

export const validTourStep = (step) => Number.isInteger(step) && step >= 0 && step < 5;

export async function tourState(accountId, store = kvs) {
  const key = keyFor(accountId);
  if (!key) return { ok: false };
  try {
    const value = await store.get(key);
    if (value === undefined || value === null || value === false) {
      const step = await store.get(key + ':step');
      return { ok: true, dismissed: false, step: validTourStep(step) ? step : 0 };
    }
    return value === true ? { ok: true, dismissed: true } : { ok: false };
  } catch {
    // The tour is optional. Do not interrupt classification or open an unsolicited tour on storage failure.
    return { ok: false };
  }
}

export async function dismissTour(accountId, store = kvs) {
  const key = keyFor(accountId);
  if (!key) return { ok: false };
  try {
    await store.set(key, true);
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

// Keep progress separate from the dismissal flag: a late write from another panel cannot reopen the tour.
export async function saveTourStep(accountId, step, store = kvs) {
  const key = keyFor(accountId);
  if (!key || !validTourStep(step)) return { ok: false };
  try {
    await store.set(key + ':step', step);
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

// Only an explicit restart clears dismissal. Reset progress first: a partial
// restart failure must not un-dismiss an account with an old step.
export async function restartTour(accountId, store = kvs) {
  const key = keyFor(accountId);
  if (!key) return { ok: false };
  try {
    await store.set(key + ':step', 0);
    await store.set(key, false);
    return { ok: true };
  } catch {
    return { ok: false };
  }
}
