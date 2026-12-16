import { createHash } from 'node:crypto';
import * as storage from '@forge/kvs';

function reviewPrefix(issueId) {
  if (!/^\d+$/.test(String(issueId ?? ''))) throw new Error('Independent review needs a Jira work item ID');
  return `independent-reviews:${issueId}:`;
}

// Distinct app-owned records retain concurrent approvals. A person updating
// their review only overwrites their own record for this work item.
export async function writeIndependentReview(issueId, record, store = storage.kvs) {
  const reviewer = createHash('sha256').update(record.reviewer).digest('hex');
  await store.set(reviewPrefix(issueId) + reviewer, {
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
