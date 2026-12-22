// Exercise the deployed validator entry point with Jira responses for a saved compliance plan.
import assert from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';

// The plan window is counted from today or a later evaluation date, so the dates below need a fixed clock.
mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-21T09:00:00Z') });

const parent = 'AI-7';
const ok = (body) => ({ ok: true, status: 200, json: async () => body });
const event = { issue: { key: parent } };
const issue = { id: '203', fields: { summary: 'CV ranker', description: 'We use AI to rank job applicants.' } };
const asApp = () => ({ requestJira });
let saved;
let review;
let settings;
let planPages;
let comments;
let searches;
let commentReads;
let independentReviews;
let independentStoreUnavailable;

async function requestJira(path, init) {
  if (path === `/rest/api/3/issue/${parent}/properties/actpath-classification`) return ok({ value: saved });
  if (path === `/rest/api/3/issue/${parent}/properties/actpath-review`) return ok({ value: review });
  if (path === `/rest/api/3/issue/${parent}?fields=summary,description,reporter`) return ok(issue);
  if (path === '/rest/api/3/search/jql') {
    assert.equal(init.method, 'POST');
    const body = JSON.parse(init.body);
    assert.equal(body.jql, 'parent = "AI-7" AND labels = "actpath-plan"');
    assert.ok(body.fields.includes('status'));
    searches.push(body.nextPageToken ?? 'first');
    return planPages[body.nextPageToken ?? 'first'];
  }
  const match = /^\/rest\/api\/3\/issue\/(AI-\d+)\/comment\?startAt=(\d+)&maxResults=50$/.exec(path);
  assert.ok(match, `Unexpected Jira request: ${path}`);
  commentReads.push(`${match[1]}:${match[2]}`);
  return ok(comments[match[1]]?.[match[2]] ?? { comments: [], total: 0 });
}

class Resolver {
  define() {}
  getDefinitions() { return {}; }
}

mock.module('@forge/api', {
  defaultExport: { asApp, asUser: asApp },
  namedExports: {
    route: (parts, ...values) => String.raw({ raw: parts }, ...values.map(encodeURIComponent)),
    fetch: async () => { throw new Error('Tests must stay offline'); },
  },
});
mock.module('@forge/kvs', {
  namedExports: {
    WhereConditions: { beginsWith: (prefix) => ({ prefix }) },
    kvs: {
      // `review` is a genuine review, so the app also has its own copy (test/gate-trust.test.js covers forged ones).
      get: async (key) => (key === 'actpath-settings' ? settings : key.startsWith('independent-reviews:203:') ? review : undefined),
      query: () => ({
        where: (field, condition) => {
          assert.equal(field, 'key');
          assert.equal(condition.prefix, 'independent-reviews:203:');
          return {
            limit: () => ({
              getMany: async () => {
                if (independentStoreUnavailable) throw new Error('Storage unavailable');
                return { results: independentReviews.map((value) => ({ value })) };
              },
            }),
          };
        },
      }),
    },
  },
});
mock.module('@forge/resolver', { defaultExport: Resolver });

const { validateTransition } = await import('../src/index.js');
const { fingerprint } = await import('../src/integrity.js');
const { describe } = await import('../src/text.js');
const { reviewRecord } = await import('../src/review.js');

const duty = (number, { article = 'Article 9(1)', date = '2027-04-01', due = date, done = false, waived = false } = {}) => ({
  key: `AI-${number}`,
  fields: {
    labels: waived ? ['actpath-plan', 'actpath-waived'] : ['actpath-plan'],
    summary: `AI Act: Risk management (${article})`,
    description: `Legal basis: ${article} of Regulation (EU) 2024/1689.\nApplies from: ${date}`,
    duedate: due,
    status: { name: done ? 'Accepted' : 'In progress', statusCategory: { key: done ? 'done' : 'indeterminate' } },
  },
});

function reviewed(saved, reviewerId = 'reviewer') {
  return reviewRecord({
    saved, reviewerId, reporterId: 'reporter', hash: fingerprint(describe(issue.fields.summary, issue.fields.description)),
  });
}

beforeEach(() => {
  saved = { riskLabel: 'HIGH-RISK', savedBy: 'owner', evaluatedAsOf: '2027-01-01', classifiedOn: '2027-12-01' };
  review = reviewed(saved);
  settings = undefined;
  planPages = { first: ok({ issues: [] }) };
  comments = {};
  searches = [];
  commentReads = [];
  independentReviews = [];
  independentStoreUnavailable = false;
});

test('a reviewed high-risk issue needs a plan by default, including on an older settings record', async () => {
  settings = { gateEnabled: true, requireIndependentReviewer: false };
  assert.deepEqual(await validateTransition(event), { result: false, errorMessage: 'Create the compliance plan first.' });
  assert.deepEqual(searches, ['first']);
});

test('a product that follows the law of its own sector has no duties to plan, so its review is enough', async () => {
  // Cars, machines, trains, ships and aircraft: Article 2(2) and Annex I, Section B. The panel offers no plan without duties.
  saved.plainLabel = 'High-risk product AI regulated through sector type-approval law (Article 2(2) and Annex I, Section B)';
  review = reviewed(saved);
  assert.deepEqual(await validateTransition(event), { result: true });
  assert.deepEqual(searches, []);
  review = null;
  assert.match((await validateTransition(event)).errorMessage, /is HIGH-RISK\. Your site policy requires a human review\./);
});

test('the 90th day is included and the captured legal date works without a Jira due date', async () => {
  planPages.first = ok({ issues: [duty(8, { due: null }), duty(9, { date: '2027-04-02' })] });
  const decision = await validateTransition(event);
  assert.equal(decision.result, false);
  assert.match(decision.errorMessage, /AI-8 \(Article 9\(1\), 2027-04-01\)/);
  assert.doesNotMatch(decision.errorMessage, /AI-9/);
});

test('Done status categories and duties after the as-of window allow the transition', async () => {
  planPages.first = ok({ issues: [duty(8, { done: true }), duty(9, { date: '2027-04-02' })] });
  assert.deepEqual(await validateTransition(event), { result: true });
  assert.deepEqual(commentReads, []);
});

test('a waiver needs both the label and a reason, including a reason on a later comment page', async () => {
  planPages.first = ok({ issues: [duty(8, { waived: true })] });
  comments['AI-8'] = {
    0: { total: 2, comments: [{ body: 'Waiver reason:' }] },
    1: { total: 2, comments: [{ body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Waiver reason: Covered by the approved plan for the shared service.' }] }] } }] },
  };
  assert.deepEqual(await validateTransition(event), { result: true });
  assert.deepEqual(commentReads, ['AI-8:0', 'AI-8:1']);

  comments['AI-8'][1].comments[0].body = 'Discussed at the team meeting.';
  assert.equal((await validateTransition(event)).result, false);

  comments['AI-8'][1].comments[0].body = 'Waiver reason: Covered by another plan.';
  planPages.first = ok({ issues: [duty(8)] });
  assert.equal((await validateTransition(event)).result, false);
});

test('the block lists at most three duties and counts the rest across search pages', async () => {
  planPages.first = ok({ issues: [duty(11), duty(10)], nextPageToken: 'next' });
  planPages.next = ok({ issues: [duty(9), duty(8)] });
  const decision = await validateTransition(event);
  assert.equal(decision.result, false);
  assert.match(decision.errorMessage, /AI-8 .*AI-9 .*AI-10 .* and 1 more/);
  assert.doesNotMatch(decision.errorMessage, /AI-11/);
  assert.deepEqual(searches, ['first', 'next']);
});

test('switching off the plan still requires the existing high-risk human review', async () => {
  settings = { requireCompliancePlan: false };
  assert.deepEqual(await validateTransition(event), { result: true });
  review = null;
  const decision = await validateTransition(event);
  assert.equal(decision.result, false);
  assert.match(decision.errorMessage, /Mark reviewed/);
  assert.deepEqual(searches, []);
});

test('a prohibited issue keeps the human-review gate without requiring a plan', async () => {
  saved = { ...saved, riskLabel: 'PROHIBITED' };
  review = reviewed(saved);
  assert.deepEqual(await validateTransition(event), { result: true });
  assert.deepEqual(searches, []);
});

test('the per-level policy can require a plan without requiring a review', async () => {
  saved = { ...saved, riskLabel: 'TRANSPARENCY' };
  settings = { policy: { TRANSPARENCY: { review: false, plan: true } } };
  review = null;
  assert.deepEqual(await validateTransition(event), { result: false, errorMessage: 'Create the compliance plan first.' });
  planPages.first = ok({ issues: [duty(8, { done: true })] });
  assert.deepEqual(await validateTransition(event), { result: true });
});

test('the deployed validator checks the two app-owned approvals before the plan', async () => {
  settings = { policy: { 'HIGH-RISK': { review: true, reviewers: 2, plan: true } } };
  independentReviews = [reviewed(saved, 'first')];
  assert.match((await validateTransition(event)).errorMessage, /1\/2 complete/);
  assert.deepEqual(searches, []);
  independentReviews.push(reviewed(saved, 'second'));
  planPages.first = ok({ issues: [duty(8, { done: true })] });
  assert.deepEqual(await validateTransition(event), { result: true });
  assert.deepEqual(searches, ['first']);
  independentStoreUnavailable = true;
  assert.deepEqual(await validateTransition(event), {
    result: false, errorMessage: 'ActPath could not check the required reviews. Try the transition again.',
  });
});

test('the validator cannot confirm the plan when Jira refuses the search', async () => {
  planPages.first = { ok: false, status: 403 };
  assert.deepEqual(await validateTransition(event), {
    result: false, errorMessage: 'ActPath could not check the compliance plan. Try the transition again.',
  });
});

test('an early evaluation date on the work item cannot hide a duty that is due now', async () => {
  const open = { result: false, errorMessage: 'Complete or waive the open AI Act duties: AI-8 (Article 4(1), 2025-02-02).' };
  planPages.first = ok({ issues: [duty(8, { article: 'Article 4(1)', date: '2025-02-02' })] });
  assert.deepEqual(await validateTransition(event), open);
  for (const evaluatedAsOf of ['2020-01-01', '1900-01-01']) {
    saved = { ...saved, evaluatedAsOf };
    assert.deepEqual(await validateTransition(event), open, evaluatedAsOf);
  }
});
