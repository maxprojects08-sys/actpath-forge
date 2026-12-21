// The action cards under the verdict, one screen per state, with the replies the resolvers send for a CV-ranking work item.
import React, { useState } from 'react';
import { Button, Inline, Stack } from '@forge/react';
import { CompliancePlan, DecisionLog, DossierButton, GraphContext, ReviewBox, SaveResult, StaleNotice } from '../src/frontend/components';
import { DateWhatIf } from '../src/frontend/components/DateWhatIf.jsx';
import { FriaButton } from '../src/frontend/components/FriaButton.jsx';
import { IncidentClock } from '../src/frontend/components/IncidentClock.jsx';
import { RegistrationButton } from '../src/frontend/components/RegistrationButton.jsx';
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

const source = (id, label, status) => ({ id, label, status });
const graphFull = {
  status: 'ok', summary: 'Used 2 related work items, 1 comment, 1 goal and 1 linked Confluence page from Teamwork Graph.',
  used: [
    { id: 'relatedWorkItems', label: 'related work item', count: 2, refs: ['HR-9', 'HR-10'] },
    { id: 'comments', label: 'comment', count: 1, refs: ['10021'] },
    { id: 'goals', label: 'goal', count: 1, refs: ['Shorter hiring process'] },
    { id: 'linkedConfluencePages', label: 'linked Confluence page', count: 1, refs: ['Candidate ranking model spec'] },
  ],
  sources: [
    source('relatedWorkItems', 'Related work items', 'ok'), source('comments', 'Comments', 'ok'), source('goals', 'Goals', 'ok'),
    source('pullRequests', 'Linked pull requests', 'empty'), source('linkedConfluencePages', 'Linked Confluence pages', 'ok'),
  ],
};
const graphPart = (complete) => ({
  status: 'ok', summary: complete ? 'Used 1 related work item and 1 linked Confluence page from Teamwork Graph.' : 'Used 1 related work item from Teamwork Graph.',
  used: [{ id: 'relatedWorkItems', count: 1, refs: ['HR-9'] }, ...(complete ? [{ id: 'linkedConfluencePages', count: 1, refs: ['Candidate ranking model spec'] }] : [])],
  sources: [
    source('relatedWorkItems', 'Related work items', 'ok'), source('goals', 'Goals', 'empty'),
    source('linkedConfluencePages', 'Linked Confluence pages', complete ? 'ok' : 'error'),
  ],
});
function GraphPartial() {
  const [complete, setComplete] = useState(false);
  return <GraphContext canPublish={false} inCheck initial={graphPart(complete)} onRecheck={() => setComplete(true)} />;
}
const graphEmpty = {
  status: 'ok', summary: 'No extra context was found in Teamwork Graph for this work item.', used: [],
  sources: graphFull.sources.map((item) => ({ ...item, status: 'empty' })),
};
const publishReplies = replies({ publishFinding: { status: 'ok', publication: { published: true, objectId: 'actpath-eu-ai-act-HR-12' } }, withdrawFinding: { status: 'ok', withdrawn: true } });

// The same result on the day its remaining duties start: the engine then returns every duty as in force.
const laterResult = { ...highRisk, duties: highRisk.duties.map((duty) => ({ ...duty, in_force: true })), next_deadline: null, provenance: { ...highRisk.provenance, as_of: highRisk.next_deadline.date } };
const onDate = replies({ classifyIssue: (payload) => ({ ok: true, result: payload.asOf ? laterResult : highRisk }) });

const incidents = replies({
  incidentState: { ok: true, today: '2026-12-16', appliesFrom: '2027-12-02', reports: [
    { key: 'HR-41', dueDate: '2026-12-25', practice: true, done: false },
    { key: 'HR-42', dueDate: '2026-12-15', practice: true, done: false },
    { key: 'HR-43', dueDate: '2026-12-14', practice: true, done: true },
  ] },
  incidentSubmit: { ok: true, report: { key: 'HR-44', dueDate: '2026-12-31', practice: true, done: false } },
});
const provider = { riskLabel: 'HIGH-RISK', role: 'provider' };
const staleSaved = { riskLabel: 'HIGH-RISK', plainLabel: 'Potential high-risk AI system', classifiedOn: '2026-12-14' };

const deployerSaved = { riskLabel: 'HIGH-RISK', role: 'deployer', annexIiiPoints: '5(b)', friaEligible: true };
const documents = replies({
  createDossier: { ok: true, created: true, url: '#dossier', title: 'AI Act dossier: CV ranking service', required: true, points: 23, prefilled: 1, related: 6, toComplete: 16, fingerprint: '4be1a07c93d2f6581c0e' },
  createFria: { ok: true, created: true, url: '#fria', title: 'AI Act FRIA: Credit assessment' },
  createRegistrationDraft: { ok: true, created: true, url: '#registration', title: 'EU database registration draft: CV ranking service' },
});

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
  'graph-full': <GraphContext answers={answers} inCheck initial={graphFull} onRecheck={() => {}} invoke={publishReplies} />,
  'graph-partial': <GraphPartial />,
  'graph-empty': <GraphContext answers={answers} initial={graphEmpty} onRecheck={() => {}} invoke={replies({ publishFinding: { status: 'ok', publication: { published: false, reason: 'not_connected' } } })} />,
  'graph-unavailable': <GraphContext answers={answers} inCheck initial={{ status: 'error', error: 'The linked sources could not be read.' }} onRecheck={() => {}} invoke={publishReplies} />,
  'graph-published': <GraphContext answers={answers} inCheck initial={graphFull} invoke={publishReplies} />,
  'date-what-if': <DateWhatIf answers={answers} invoke={onDate} />,
  'date-compared': <DateWhatIf answers={answers} current={highRisk} invoke={onDate} />,
  'incident-clock': <IncidentClock saved={provider} invoke={incidents} />,
  'incident-reports': <IncidentClock saved={provider} invoke={incidents} />,
  'incident-deployer': <IncidentClock saved={{ ...provider, role: 'deployer' }} invoke={incidents} />,
  'stale-result': <StaleNotice target="issue" saved={staleSaved} freshness={{ stale: true, recheck: { status: 'classified', changed: true, riskLabel: 'MINIMAL', plainLabel: 'Minimal-risk AI system' } }} />,
  documents: (
    <Stack space="space.200">
      <DossierButton answers={answers} invoke={documents} />
      <FriaButton saved={deployerSaved} invoke={documents} />
      <RegistrationButton answers={answers} invoke={documents} />
    </Stack>
  ),
  dossier: <DossierButton answers={answers} invoke={documents} />,
  fria: <FriaButton saved={deployerSaved} invoke={documents} />,
  registration: <RegistrationButton answers={answers} invoke={documents} />,
  'dossier-failed': <DossierButton answers={answers} invoke={replies({ createDossier: { ok: false, code: 'forbidden', error: 'You do not have permission to add a page in this space.' } })} />,
};
