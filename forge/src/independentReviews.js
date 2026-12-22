import { createHash } from 'node:crypto';
import * as storage from '@forge/kvs';
import { readDecisions } from './decisions.js';

function reviewPrefix(issueId) {
  if (!/^\d+$/.test(String(issueId ?? ''))) throw new Error('Independent review needs a Jira work item ID');
  return `independent-reviews:${issueId}:`;
}

const reviewKey = (issueId, reviewer) => reviewPrefix(issueId) + createHash('sha256').update(reviewer).digest('hex');

// Distinct app-owned records retain concurrent approvals. A person updating
// their review only overwrites their own record for this work item.
export async function writeIndependentReview(issueId, record, store = storage.kvs) {
  await store.set(reviewKey(issueId, record.reviewer), {
    reviewer: record.reviewer, riskLabel: record.riskLabel, reviewedAt: record.reviewedAt,
    textHash: record.textHash, textKey: record.textKey, independent: record.independent,
  });
}

export async function readIndependentReviews(issueId, store = storage.kvs) {
  const prefix = storage.WhereConditions.beginsWith(reviewPrefix(issueId));
  const records = [];
  let cursor;
  do {
    const query = store.query().where('key', prefix).limit(100);
    const page = await (cursor ? query.cursor(cursor) : query).getMany();
    records.push(...page.results.map(({ value }) => value));
    cursor = page.nextCursor;
  } while (cursor);
  return records;
}

/**
 * The review that counts, or null. Anyone who can edit the work item can rewrite its review property over REST, so
 * the property only says whose review to look for: the verdict, the text and the independence come from the app's
 * own copy. A review made before that copy was kept counts when the decision log, which only the app writes, has a
 * review of the same verdict for exactly the same text.
 */
export async function confirmedReview(issueId, claimed, store = storage.kvs) {
  if (!issueId || typeof claimed?.reviewer !== 'string' || !claimed.reviewer) return null;
  const own = await store.get(reviewKey(issueId, claimed.reviewer));
  if (own) return { ...claimed, ...own };
  const log = await readDecisions('issue', issueId);
  const logged = log?.entries?.some(({ action, riskLabel, textHash }) =>
    action === 'reviewed' && riskLabel === claimed.riskLabel && textHash === claimed.textHash);
  return logged ? { ...claimed, textKey: null } : null;
}
