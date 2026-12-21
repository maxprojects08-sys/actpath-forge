// The action cards under the verdict, one screen per state, with the replies the resolvers send for a CV-ranking work item.
import React from 'react';
import { Button, Inline } from '@forge/react';
import { CompliancePlan, DecisionLog, ReviewBox, SaveResult } from '../src/frontend/components';
import highRisk from '../test/fixtures/classified-high-risk.json';

const answers = { role: 'deployer' };
/** Answer each resolver by name; anything else is refused, so a screen shows every call it makes. */
const replies = (map) => async (key, payload) => {
  const reply = map[key];
  if (reply === undefined) return { ok: false, error: `The preview has no reply for ${key}.` };
  return typeof reply === 'function' ? reply(payload) : reply;
};

const duties = highRisk.duties.map((duty) => ({
  dutyId: duty.id, title: duty.title, summary: `AI Act: ${duty.title} (${duty.article})`, article: duty.article, url: duty.eurlex_url,
  appliesFrom: duty.applies_from, alreadyApplies: duty.in_force === true, existingKey: null,
}));
const planOf = (items, extra = {}) => ({
  issueKey: 'HR-12', items, toCreate: items.filter((i) => !i.existingKey).length, alreadyPlanned: items.filter((i) => i.existingKey).length,
  dutyCount: items.length, notListed: 0, drift: { moved: [], missing: [], obsolete: [] }, ...extra,
});
const plan = planOf(duties);
const planned = planOf(duties.map((duty, i) => ({ ...duty, existingKey: `HR-${31 + i}` })));
const moved = { ...planned, drift: { moved: [{ key: 'HR-32', dutyId: duties[1].dutyId, article: duties[1].article, oldDue: '2026-08-02', newDue: '2027-12-02' }], missing: [], obsolete: [] } };
const planReplies = (found, extra = {}) => replies({
  planPreview: (payload) => ({ ok: true, plan: payload?.onlyExisting ? found : found ?? plan }),
  planCreate: { ok: true, plan: { ...plan, created: duties.map((duty, i) => ({ key: `HR-${31 + i}`, dutyId: duty.dutyId })), failed: 0 } },
  ...extra,
});

const saveReply = { ok: true, saved: { issueKey: 'HR-12', label: 'aiact-high-risk', commentId: '10', property: { riskLabel: 'HIGH-RISK', plainLabel: 'Potential high-risk AI system' } } };
const row = (invoke) => (
  <Inline space="space.100" shouldWrap>
    <SaveResult resolverKey="saveIssue" target="issue" answers={answers} invoke={invoke} />
    <CompliancePlan answers={answers} invoke={planReplies(null)} />
    <Button appearance="subtle" iconBefore="refresh">Check again</Button>
  </Inline>
);

const gate = (extra = '') => ({ result: false, errorMessage: `EU AI Act: HR-12 is HIGH-RISK. ${extra}Articles 14 and 26 require human oversight. Someone other than its reporter must review it first: EU AI Act check > Mark reviewed.` });
const review = (reply) => <ReviewBox invoke={replies({ reviewState: { ok: true, gated: true, ...reply }, markReviewed: { ok: true } })} />;

const entries = [
  { seq: 1, at: '2026-12-14T09:12:04Z', action: 'saved', riskLabel: 'HIGH-RISK', plainLabel: 'Potential high-risk AI system', hash: '9f2c41d07ab3' },
  { seq: 2, at: '2026-12-15T15:40:31Z', action: 'edited', riskLabel: 'HIGH-RISK', plainLabel: 'Potential high-risk AI system', hash: '41be88c0f7d1' },
  { seq: 3, at: '2026-12-15T15:58:12Z', action: 'saved', riskLabel: 'HIGH-RISK', plainLabel: 'Potential high-risk AI system', hash: 'c07d5e19a2f4' },
  { seq: 4, at: '2026-12-16T08:05:47Z', action: 'reviewed', riskLabel: 'HIGH-RISK', plainLabel: 'Potential high-risk AI system', hash: '77a0b3e6c918' },
];
const log = (status, findings, list = entries) => <DecisionLog invoke={replies({ verifyDecisions: { ok: true, status, count: list.length, entries: list, findings, head: 'f'.repeat(64) } })} />;

export const actionScreens = {
  'action-row': row(replies({ saveIssue: saveReply })),
  'save-done': row(replies({ saveIssue: saveReply })),
  'save-failed': row(replies({ saveIssue: { ok: false, code: 'forbidden', retryable: true, error: 'You do not have permission to update the labels of HR-12.' } })),
  'plan-idle': <CompliancePlan variant="card" answers={answers} invoke={planReplies(null)} />,
  'plan-preview': <CompliancePlan answers={answers} invoke={planReplies(null)} />,
  'plan-created': <CompliancePlan answers={answers} variant="card" invoke={planReplies(plan)} />,
  'plan-moved': <CompliancePlan answers={answers} invoke={planReplies(moved)} />,
  'plan-in-place': <CompliancePlan answers={answers} variant="card" invoke={planReplies(planned)} />,
  'review-needed': review({ status: { state: 'unreviewed' }, problem: null, gatePreview: gate() }),
  'review-blocked': review({ status: { state: 'unreviewed' }, gatePreview: gate(), problem: { code: 'self_review', message: 'You saved this result, so someone else must review it (separation of duties). A Jira admin can allow self-review for small teams in Jira settings > Apps > ActPath settings.' } }),
  stale: review({ status: { state: 'stale', reason: 'The description changed after the review.' }, problem: null, gatePreview: gate('The description changed after the review. ') }),
  reviewed: review({ status: { state: 'reviewed' }, review: { reviewer: 'demo', reviewedAt: '2026-12-14T14:00:00Z', independent: true }, gatePreview: { result: true } }),
  'decision-log-verified': log('intact', ['All 4 entries are unchanged and in order.', 'The saved result matches the last recorded decision.']),
  'decision-log-broken': log('broken', ['Entry 3 was changed after it was written.', 'The saved result matches the last recorded decision.']),
  'decision-log-mismatch': log('mismatch', ['All 4 entries are unchanged and in order.', 'The result saved on this item (MINIMAL) is not the last recorded decision (HIGH-RISK): it was changed outside ActPath.']),
};
