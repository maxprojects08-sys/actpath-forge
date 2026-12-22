// The guided tour lives on the sample work items ("Start here" in the register). Whether a person closed it is kept
// per account in Forge app storage, which belongs to one installation. Only the trusted resolver account selects it.
import { createHash } from 'node:crypto';
import { kvs } from '@forge/kvs';
import { sampleFor } from './sample.js';

const keyFor = (accountId) => typeof accountId === 'string' && accountId.trim()
  ? 'tour:v1:' + createHash('sha256').update(accountId).digest('hex')
  : null;

/**
 * What the panel needs to decide about the tour: which sample this work item is (null for any other work item), where
 * the other samples are, and whether this person closed the tour. An ordinary work item costs one storage read.
 */
export async function tourState(accountId, issueId, registerUrl = null, store = kvs) {
  const key = keyFor(accountId);
  if (!key) return { ok: false };
  try {
    const sample = await sampleFor(issueId, store);
    if (!sample) return { ok: true, sample: null };
    return { ok: true, sample, registerUrl, dismissed: await store.get(key) === true };
  } catch {
    // The tour is optional. Do not interrupt the check, or open a tour nobody asked for, when storage fails.
    return { ok: false };
  }
}

async function setDismissed(accountId, dismissed, store) {
  const key = keyFor(accountId);
  if (!key) return { ok: false };
  try {
    await store.set(key, dismissed);
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

export const dismissTour = (accountId, store = kvs) => setDismissed(accountId, true, store);

/** Only the user's own click brings a closed tour back. */
export const restartTour = (accountId, store = kvs) => setDismissed(accountId, false, store);
