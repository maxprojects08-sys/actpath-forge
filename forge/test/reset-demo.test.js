import test from 'node:test';
import assert from 'node:assert/strict';
import { DEMO, isActPathComment, issueResetPlan, pageResetPlan, isEmptyPlan, isTakeItem, keepProblems, siteHost } from '../scripts/reset-demo.mjs';

const adf = (text) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] });

test('only comments written by Save to work item are ActPath comments', () => {
  assert.equal(isActPathComment({ body: adf('EU AI Act check (ActPath): HIGH-RISK') }), true);
  assert.equal(isActPathComment({ body: 'EU AI Act check (ActPath): MINIMAL' }), true);
  assert.equal(isActPathComment({ body: adf('HR makes the final decision on every candidate.') }), false);
  assert.equal(isActPathComment({ body: adf('Quote: EU AI Act check (ActPath) said high-risk') }), false);
});

test('a work item plan removes only aiact-* labels, ActPath comments and the property', () => {
  const plan = issueResetPlan({
    labels: ['actpath-demo', 'aiact-high-risk'],
    comments: [{ id: '1', body: adf('EU AI Act check (ActPath): HIGH-RISK') }, { id: '2', body: adf('HR makes the final decision.') }],
    hasProperty: true,
  });
  assert.deepEqual(plan, { review: false, labels: ['aiact-high-risk'], comments: ['1'], property: true });
  assert.equal(isEmptyPlan(issueResetPlan({ labels: ['actpath-demo'], comments: [] })), true);
});

test('a page plan removes the property and aiact-* labels', () => {
  assert.deepEqual(pageResetPlan({ labels: ['design', 'aiact-prohibited'], property: { id: '77' } }), { labels: ['aiact-prohibited'], propertyId: '77' });
  assert.equal(isEmptyPlan(pageResetPlan({ labels: ['design'] })), true);
});

test('only items made during a take are take items', () => {
  const item = (key, summary, labels = []) => ({ key, fields: { summary, labels } });
  assert.equal(isTakeItem(item('PLAT-33530', 'Customer support chatbot')), true);
  assert.equal(isTakeItem(item('PLAT-33516', 'Customer support chatbot', ['actpath-demo'])), false, 'seeded item');
  assert.equal(isTakeItem(item('PLAT-33530', 'Customer support chatbot', ['actpath-demo'])), false, 'labelled as demo');
  assert.equal(isTakeItem(item('PLAT-33530', 'Something else')), false);
  assert.equal(isTakeItem(item('OPS-99999', 'Customer support chatbot')), false, 'other project');
});

test('the items the video shows as already saved are never reset', () => {
  for (const key of Object.keys(DEMO.keepIssues)) assert.ok(!DEMO.cleanIssues.includes(key));
  for (const id of Object.keys(DEMO.keepPages)) assert.ok(!DEMO.cleanPages.includes(id));
  assert.deepEqual(keepProblems({ 'PLAT-33515': 'HIGH-RISK' }, { 'PLAT-33515': 'HIGH-RISK' }), []);
  assert.match(keepProblems({}, { 'PLAT-33515': 'HIGH-RISK' })[0], /PLAT-33515 should be saved as HIGH-RISK but is not saved/);
});

test('the site must be an Atlassian Cloud host', () => {
  assert.equal(siteHost('https://one-atlas-swun.atlassian.net/jira'), 'one-atlas-swun.atlassian.net');
  assert.throws(() => siteHost('evil.example.com'));
});

test('a human review on a demo item is part of the reset plan', () => {
  const plan = issueResetPlan({ labels: [], comments: [], hasReview: true });
  assert.equal(plan.review, true);
  assert.equal(isEmptyPlan(plan), false);
  assert.equal(isEmptyPlan(issueResetPlan({ labels: [], comments: [] })), true);
});

test('QA cleanup matches only the named markers in non-seeded PLAT issues', async () => {
  const { isQaItem } = await import('../scripts/reset-demo.mjs');
  const item = (key, summary, labels = []) => ({ key, fields: { summary, labels } });
  assert.ok(isQaItem(item('PLAT-33539', 'QA fil B')));
  assert.ok(isQaItem(item('PLAT-33540', 'Something', ['actpath-qa'])));
  assert.ok(!isQaItem(item('PLAT-33540', 'QA filter')));
  assert.ok(!isQaItem(item('OTHER-33539', 'QA fil B')));
  assert.ok(!isQaItem(item('PLAT-33512', 'QA fil B', ['actpath-qa'])));
  assert.ok(!isQaItem(item('PLAT-33539', 'QA fil B', ['actpath-demo'])));
});

test('QA cleanup pages through search; dry-run makes no writes; send rechecks markers', async () => {
  const { resetQaItems } = await import('../scripts/reset-demo.mjs');
  const calls = [];
  const item = (key, summary) => ({ key, fields: { summary, labels: [] } });
  const call = async (path, init = {}) => {
    calls.push({ path, method: init.method ?? 'GET' });
    if (path.includes('/search/jql?')) {
      const params = new URLSearchParams(path.split('?')[1]);
      assert.match(params.get('jql'), /^project = PLAT AND key > PLAT-33521/);
      return params.has('nextPageToken') ? { issues: [item('PLAT-33540', 'QA fil C')], isLast: true } :
        { issues: [item('PLAT-33539', 'QA fil B'), item('PLAT-33538', 'QA filter')], nextPageToken: 'next', isLast: false };
    }
    if (path.endsWith('33539?fields=summary,labels')) return item('PLAT-33539', 'QA fil B');
    if (path.endsWith('33540?fields=summary,labels')) return item('PLAT-33540', 'real work now');
    if (init.method === 'DELETE' && path.endsWith('33539')) return {};
    throw new Error(`Unexpected ${path}`);
  };
  const lines = [];
  assert.equal(await resetQaItems(call, { log: (line) => lines.push(line) }), 2);
  assert.ok(calls.every((c) => c.method === 'GET'));
  assert.match(lines.join('\n'), /would delete PLAT-33539/);
  calls.length = 0;
  assert.equal(await resetQaItems(call, { send: true, log: () => {} }), 1);
  assert.deepEqual(calls.filter((c) => c.method === 'DELETE').map((c) => c.path), ['/rest/api/3/issue/PLAT-33539']);
});

test('draft report is read-only and flags the Jira editor and accessible Confluence draft', async () => {
  const { reportDrafts } = await import('../scripts/reset-demo.mjs');
  const lines = [];
  await reportDrafts(async (path, init) => {
    assert.match(path, /get-draft=true&status=draft/);
    assert.equal(init.method, undefined);
    return path.includes('/3899393?') ? { status: 'draft', title: 'Candidate ranking model spec' } : null;
  }, { log: (line) => lines.push(line) });
  assert.match(lines.join('\n'), /PLAT-33512.*manually/);
  assert.match(lines.join('\n'), /page 3899393: unpublished draft/);
  assert.match(lines.join('\n'), /no accessible draft returned/);
});
