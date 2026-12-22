// The cards under the verdict: one call per click, outcomes that never outlive what they were about, and copy that
// says what really happened when a call fails, stops half way or succeeds in part.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { act } from 'react-test-renderer';
import { importBundled } from './support/bundle.js';
import { later, show } from './support/show-card.js';
import { firstRows, planGroups } from '../src/frontend/components/planView.js';

const { CompliancePlan, DecisionLog, ReviewBox, SaveResult } = await importBundled('src/frontend/components/index.js');

const SAVED = { ok: true, saved: { label: 'aiact-high-risk', commentId: '10', property: { riskLabel: 'HIGH-RISK' } } };
const duty = (id, appliesFrom, existingKey = null) => ({
  dutyId: id, title: `Duty ${id}`, summary: `AI Act: Duty ${id} (Article 26(1))`, article: 'Article 26(1)', url: 'https://eur-lex.europa.eu/x', appliesFrom, alreadyApplies: false, existingKey,
});
const planOf = (items, extra = {}) => ({ ok: true, plan: { items, toCreate: items.filter((i) => !i.existingKey).length, alreadyPlanned: items.filter((i) => i.existingKey).length, dutyCount: items.length, ...extra } });

test('save: a double click writes once, the button keeps its place while busy, and the result says how to find it again', async () => {
  const reply = later();
  const saved = [];
  const card = await show(SaveResult, { resolverKey: 'saveIssue', target: 'issue', answers: { role: 'deployer' }, onSaved: (r) => saved.push(r) }, { saveIssue: () => reply.promise });
  const button = card.find('Save to work item');
  await act(async () => { button.props.onClick(); button.props.onClick(); });
  assert.deepEqual(card.calls, [{ key: 'saveIssue', payload: { role: 'deployer' } }]);
  assert.equal(card.find('Save to work item').props.isLoading, true, 'the label stays, so the row does not move');
  await act(async () => { reply.resolve(SAVED); });
  assert.equal(saved.length, 1);
  assert.match(card.text(), /Saved on this work item High-risk result with the label aiact-high-risk, and a comment lists the duties and articles\./);
  assert.ok(card.links().includes('/issues/?jql=aiActRisk%20%3D%20%22HIGH-RISK%22'));
});

test('save: an outcome belongs to its answers, also when the reply arrives after they changed', async () => {
  const reply = later();
  const card = await show(SaveResult, { resolverKey: 'savePage', target: 'page', answers: { role: 'deployer' } }, { savePage: (payload) => (payload.role === 'provider' ? { ok: true, saved: {} } : reply.promise) });
  await card.press('Save to page');
  await card.update({ answers: { role: 'provider' } });
  assert.equal(card.find('Save to page').props.isLoading, false, 'the new result can be saved at once');
  await act(async () => { reply.resolve(SAVED); });
  assert.doesNotMatch(card.text(), /Saved on this page/, 'the earlier save is not shown for the new answers');
  await card.press('Save to page');
  assert.match(card.text(), /Saved on this page/);
  await card.update({ answers: { role: 'provider', human_final_decision: true } });
  assert.doesNotMatch(card.text(), /Saved on this page/);
});

test('save: a call that never came back does not claim that nothing was written', async () => {
  const card = await show(SaveResult, { resolverKey: 'saveIssue', target: 'issue', answers: {} }, { saveIssue: () => { throw new Error('Function timed out'); } });
  await card.press('Save to work item');
  assert.match(card.text(), /Not saved on this work item Forge did not confirm the save\. Reload this work item to see if the result is there, or save again/);
  assert.doesNotMatch(card.text(), /Nothing was changed/);
});

test('save: a verdict that hedges stays hedged, and a refusal says whom to ask without protocol details', async () => {
  const hedged = await show(SaveResult, { resolverKey: 'saveIssue', target: 'issue', answers: {} }, { saveIssue: { ok: true, saved: { property: { riskLabel: 'PROHIBITED', plainLabel: 'Potentially prohibited practice' } } } });
  await hedged.press('Save to work item');
  assert.match(hedged.text(), /Possibly prohibited result/);
  const refused = await show(SaveResult, { resolverKey: 'saveIssue', target: 'issue', answers: {} }, { saveIssue: { ok: false, code: 'forbidden', retryable: false, error: 'You do not have permission to update the labels of AI-1.' } });
  await refused.press('Save to work item');
  assert.match(refused.text(), /You do not have permission to update the labels of AI-1\. Ask a Jira or Confluence admin for access/);
  assert.equal(refused.find('Try saving again', 'SectionMessageAction'), undefined);
  const technical = await show(SaveResult, { resolverKey: 'saveIssue', target: 'issue', answers: {} }, { saveIssue: { ok: false, code: 'site_error', error: 'Jira returned HTTP 502 saving AI-1.' } });
  await technical.press('Save to work item');
  assert.doesNotMatch(technical.text(), /502/);
  assert.match(technical.text(), /Try again in a moment/);
});

test('save: a result that is already saved can be saved again, but no longer asks for attention', async () => {
  const card = await show(SaveResult, { resolverKey: 'saveIssue', target: 'issue', answers: {} }, { saveIssue: SAVED });
  assert.equal(card.find('Save to work item', 'LoadingButton').props.appearance, 'primary');
  await card.update({ isSaved: true });
  assert.equal(card.find('Save to work item', 'LoadingButton').props.appearance, 'default');
  await card.press('Save to work item');
  assert.match(card.text(), /Saved on this work item/);
});

test('plan rows are grouped by the day the duty starts, and a short view keeps the real counts', () => {
  const items = [duty('a', '2025-02-02'), duty('b', '2027-12-02'), duty('c', '2027-12-02'), duty('d', '2028-08-02'), duty('e', null)];
  const groups = planGroups(items, '2026-12-21');
  assert.deepEqual(groups.map((g) => [g.title, g.note]), [
    ['1 sub-task for a duty in force since 2 Feb 2025', null],
    ['2 sub-tasks due 2 Dec 2027', 'in 346 days'],
    ['1 sub-task due 2 Aug 2028', 'in 590 days'],
    ['1 sub-task without a date', 'The Act sets no date for these duties.'],
  ]);
  assert.match(planGroups([duty('a', '2026-12-21')], '2026-12-21')[0].title, /in force since 21 Dec 2026/, 'the start day itself counts as in force');
  const short = firstRows(groups, 2);
  assert.deepEqual(short.map((g) => [g.title, g.items.length]), [['1 sub-task for a duty in force since 2 Feb 2025', 1], ['2 sub-tasks due 2 Dec 2027', 1]]);
});

test('plan: the list stays while the sub-tasks are created, then each row links to its sub-task', async () => {
  const items = [duty('a', '2027-12-02'), duty('b', '2027-12-02')];
  const reply = later();
  const card = await show(CompliancePlan, { answers: { role: 'deployer' } }, {
    planPreview: (payload) => (payload.onlyExisting ? { ok: true, plan: null } : planOf(items)),
    planCreate: () => reply.promise,
  });
  assert.deepEqual(card.calls, [{ key: 'planPreview', payload: { role: 'deployer', onlyExisting: true } }]);
  await card.press('Plan the duties as sub-tasks');
  assert.match(card.text(), /2 to create/);
  const create = card.find('Create 2 sub-tasks');
  await act(async () => { create.props.onClick(); create.props.onClick(); });
  assert.equal(card.keys().filter((key) => key === 'planCreate').length, 1);
  assert.equal(card.find('Create 2 sub-tasks').props.isLoading, true);
  assert.equal(card.find('Cancel').props.isDisabled, true);
  assert.match(card.text(), /Duty a .*Duty b/, 'the duties do not disappear while Jira works');
  assert.doesNotMatch(card.text(), /Every duty has a sub-task/);
  await act(async () => { reply.resolve(planOf(items, { created: [{ key: 'AI-51', dutyId: 'a' }, { key: 'AI-52', dutyId: 'b' }], failed: 0 })); });
  assert.match(card.text(), /2 of 2 planned/);
  assert.match(card.text(), /2 sub-tasks created/);
  assert.deepEqual(card.links().filter((href) => href.startsWith('/browse/')), ['/browse/AI-51', '/browse/AI-52']);
  assert.equal(card.find('Create 2 sub-tasks'), undefined);
});

test('plan: sub-tasks that Jira refused are never reported as created', async () => {
  const items = [duty('a', '2027-12-02'), duty('b', '2027-12-02'), duty('c', '2027-12-02')];
  let read = 0;
  const card = await show(CompliancePlan, { answers: {} }, {
    planPreview: (payload) => (payload.onlyExisting ? { ok: true, plan: null } : planOf(read++ ? [duty('a', '2027-12-02', 'AI-51'), items[1], duty('c', '2027-12-02', 'AI-52')] : items)),
    planCreate: planOf(items, { created: [{ key: 'AI-51', dutyId: 'a' }, { key: 'AI-52', dutyId: 'c' }], failed: 1 }),
  });
  await card.press('Plan the duties as sub-tasks');
  await card.press('Create 3 sub-tasks');
  assert.match(card.text(), /2 sub-tasks created, 1 refused by Jira/);
  assert.match(card.text(), /2 of 3 planned/);
  assert.match(card.text(), /Duty a.*AI-51.*Duty b.*Duty c.*AI-52/, 'each key is in the row of its own duty, and the refused one has none');
  assert.doesNotMatch(card.text(), /Duty b[^A]*AI-5[12]/);
  await card.press('Check the plan again');
  assert.match(card.text(), /2 of 3 planned/);
  assert.match(card.text(), /Add 1 sub-task to this work item\?/);
});

test('plan: a project that takes no due dates is told so, and no due date is promised', async () => {
  const items = [duty('a', '2027-12-02')];
  const card = await show(CompliancePlan, { answers: {} }, {
    planPreview: (payload) => (payload.onlyExisting ? { ok: true, plan: null } : planOf(items)),
    planCreate: planOf(items, { created: [{ key: 'AI-51', dutyId: 'a' }], failed: 0, withoutDueDates: true }),
  });
  await card.press('Plan the duties as sub-tasks');
  await card.press('Create 1 sub-task');
  assert.match(card.text(), /This project takes no due date on a new work item, so the day the duty starts is in its description/);
  assert.doesNotMatch(card.text(), /it is due on the day/);
});

test('plan: a failed creation keeps the list and offers to read the plan again, not to create twice', async () => {
  const items = [duty('a', '2027-12-02')];
  const card = await show(CompliancePlan, { answers: {} }, {
    planPreview: (payload) => (payload.onlyExisting ? { ok: true, plan: null } : planOf(items)),
    planCreate: () => { throw new Error('Function timed out'); },
  });
  await card.press('Plan the duties as sub-tasks');
  await card.press('Create 1 sub-task');
  assert.match(card.text(), /Sub-tasks not created Forge did not confirm the sub-tasks\. Some may exist already/);
  assert.match(card.text(), /Duty a/);
  await card.press('Check the plan again', 'SectionMessageAction');
  assert.deepEqual(card.keys(), ['planPreview', 'planPreview', 'planCreate', 'planPreview']);
  assert.doesNotMatch(card.text(), /Sub-tasks not created/);
});

test('plan: a plan already in place says so without a click, and a card shows its sub-tasks', async () => {
  const items = [duty('a', '2027-12-02', 'AI-51'), duty('b', '2027-12-02', 'AI-52')];
  const button = await show(CompliancePlan, { answers: {} }, { planPreview: planOf(items) });
  assert.ok(button.find('Open the plan (2 sub-tasks)'));
  assert.equal(button.keys().length, 1);
  const card = await show(CompliancePlan, { answers: {}, variant: 'card' }, { planPreview: planOf(items) });
  assert.match(card.text(), /Compliance plan 2 of 2 planned/);
  assert.match(card.text(), /Every duty has a sub-task/);
  assert.equal(card.keys().length, 1, 'no extra call');
});

test('plan: due dates that differ from the law are updated in place, and what Jira refused is named', async () => {
  const items = [duty('a', '2027-12-02', 'AI-51'), duty('b', '2027-12-02', 'AI-52')];
  const drift = { missing: [], obsolete: [], moved: [{ key: 'AI-51', article: 'Article 26(1)', oldDue: '2026-08-02', newDue: '2027-12-02' }, { key: 'AI-52', article: 'Article 26(2)', oldDue: '2026-08-02', newDue: '2027-12-02' }] };
  const card = await show(CompliancePlan, { answers: {} }, {
    planPreview: (payload) => planOf(items, payload.onlyExisting ? { drift } : {}),
    planUpdateDates: { ok: true, update: { updated: ['AI-51'], failed: ['AI-52'] } },
  });
  assert.match(card.text(), /2 due dates no longer match the law\./);
  assert.match(card.text(), /AI-51 is due 2 Aug 2026\. Article 26\(1\) applies from 2 Dec 2027\./);
  assert.match(card.text(), /Duty a Article 26\(1\) due 2 Aug 2026 planned in AI-51/, 'the row under the date in the law says that Jira has another one');
  await card.press('Update due dates');
  assert.doesNotMatch(card.text(), /due 2 Aug 2026/);
  assert.match(card.text(), /1 due date updated/);
  assert.match(card.text(), /Jira could not update AI-52\. Check that you can edit it/);
});

test('review: who must do what next, and a read that failed never hides a review that is needed', async () => {
  const mine = await show(ReviewBox, {}, { reviewState: { ok: true, gated: true, status: { state: 'unreviewed' }, problem: null } });
  assert.match(mine.text(), /Next: compare the verdict with the cited articles, then mark it reviewed\./);
  assert.equal(mine.find('Mark reviewed').props.appearance, 'primary');
  let fail = true;
  const lost = await show(ReviewBox, {}, { reviewState: () => { if (fail) throw new Error('x'); return { ok: true, gated: true, status: { state: 'unreviewed' }, problem: null }; } });
  assert.match(lost.text(), /The review state could not be read/);
  fail = false;
  await lost.press('Try again', 'SectionMessageAction');
  assert.match(lost.text(), /Needs review/);
});

test('review: only the newest state counts, and an earlier error goes away with the save it was for', async () => {
  const first = later();
  let reads = 0;
  const card = await show(ReviewBox, { refreshKey: 'a' }, {
    reviewState: () => (reads++ ? { ok: true, gated: true, status: { state: 'unreviewed' }, problem: null } : first.promise),
    markReviewed: { ok: false, error: 'The review could not be stored.' },
  });
  await card.update({ refreshKey: 'b' });
  await act(async () => { first.resolve({ ok: true, gated: true, status: { state: 'reviewed' }, review: { reviewer: 'x', reviewedAt: '2026-12-14', independent: true } }); });
  assert.match(card.text(), /Needs review/, 'a slow answer about the earlier save does not replace the new one');
  await card.press('Mark reviewed');
  assert.match(card.text(), /Review not saved The review could not be stored\./);
  await card.update({ refreshKey: 'c' });
  assert.doesNotMatch(card.text(), /Review not saved/);
});

const entry = (seq, action, riskLabel = 'HIGH-RISK') => ({ seq, at: `2026-12-1${seq}T23:4${seq}:00Z`, action, riskLabel, hash: `abc${seq}` });

test('decision log: loads only when asked, says how many entries were checked and shows them newest first', async () => {
  const entries = [entry(1, 'saved'), entry(2, 'edited'), entry(3, 'reviewed')];
  const reply = { ok: true, status: 'intact', entries, findings: ['All 3 entries are unchanged and in order.', 'The saved result matches the last recorded decision.'] };
  const closed = await show(DecisionLog, {}, { verifyDecisions: reply });
  assert.deepEqual(closed.calls, [], 'no call when the panel opens');
  await closed.press('Verify decision log');
  assert.match(closed.text(), /Decision log verified Every hash was recomputed just now\. All 3 entries are unchanged and in order\. The saved result matches/);
  assert.equal(closed.text().match(/unchanged and in order/g).length, 1, 'said once');
  assert.match(closed.text(), /Reviewed .*Text edited after the save .*Result saved/);
  assert.match(closed.text(), /Entry 3 · 13 Dec 2026, 23:43 UTC/);
  const open = await show(DecisionLog, { autoLoad: true }, { verifyDecisions: reply });
  assert.deepEqual(open.keys(), ['verifyDecisions']);
  assert.match(open.text(), /Decision log verified/);
});

test('decision log: an altered entry is marked where it is', async () => {
  const card = await show(DecisionLog, { autoLoad: true }, { verifyDecisions: { ok: true, status: 'broken', entries: [entry(1, 'saved'), entry(2, 'edited')], findings: ['Entry 2 was changed after it was written.'] } });
  assert.match(card.text(), /The decision log has been altered Entry 2 was changed after it was written\./);
  assert.match(card.text(), /Text edited after the save High-risk Altered Entry 2/);
  assert.doesNotMatch(card.text(), /Result saved High-risk Altered/);
});

test('decision log: a save or a review elsewhere in the panel reads an open log again, a closed one stays closed', async () => {
  const closed = await show(DecisionLog, {}, { verifyDecisions: { ok: true, status: 'intact', entries: [entry(1, 'saved')], findings: [] } });
  let entries = [entry(1, 'saved')];
  const open = await show(DecisionLog, { autoLoad: true }, { verifyDecisions: () => ({ ok: true, status: 'intact', entries, findings: [] }) });
  assert.match(open.text(), /The one entry is unchanged/);
  entries = [entry(1, 'saved'), entry(2, 'reviewed')];
  const box = await show(ReviewBox, {}, { reviewState: { ok: true, gated: true, status: { state: 'unreviewed' }, problem: null }, markReviewed: { ok: true } });
  await box.press('Mark reviewed');
  assert.match(open.text(), /All 2 entries are unchanged/);
  assert.deepEqual(open.keys(), ['verifyDecisions', 'verifyDecisions']);
  assert.deepEqual(closed.calls, []);
  await act(async () => open.renderer.unmount());
  const saver = await show(SaveResult, { resolverKey: 'saveIssue', target: 'issue', answers: {} }, { saveIssue: SAVED });
  await saver.press('Save to work item');
  assert.equal(open.keys().length, 2, 'an unmounted log no longer listens');
});

test('a line that appears in a card leaves the parts below it as they were', async () => {
  const items = Array.from({ length: 8 }, (_, i) => duty(`d${i}`, '2027-12-02', `AI-${i + 1}`));
  const moved = planOf(items, { drift: { moved: [{ key: 'AI-1', article: 'Article 26(1)', oldDue: '2026-08-02', newDue: '2027-12-02' }], missing: [], obsolete: [] } });
  const reply = later();
  const card = await show(CompliancePlan, { answers: {} }, { planPreview: moved, planUpdateDates: () => reply.promise });
  await card.press('Show all 8');
  await card.press('Update due dates');
  await act(async () => { reply.resolve({ ok: false, error: 'Jira did not answer. Try again.' }); });
  assert.match(card.text(), /Due dates not updated Jira did not answer/);
  assert.ok(card.find('Show fewer'), 'the open list stays open');
});
