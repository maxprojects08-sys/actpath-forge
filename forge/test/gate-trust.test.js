// The review gate against people who edit the work item's ActPath properties through Jira's REST API. Anyone who can
// edit a work item can do that, so the gate may only rely on what the app itself recorded in Forge storage.
import { beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';

const KEY = 'AI-7';
const RESULT = 'actpath-classification';
const REVIEW = 'actpath-review';
const SETTINGS = 'actpath-settings';

let text;
let verdict;
let properties;
let storage;
let user;
let readOnlyUsers;
let storageDown;
let commentsAllowed;
let labels;
let plan;

const reply = (status, body) => ({ ok: status < 300, status, json: async () => body, text: async () => (body === undefined ? '' : JSON.stringify(body)) });
const adf = (value) => ({ type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: value }] }] });

/** Jira as the given account sees it; null is the app itself. */
const jiraFor = (account) => async (path, init = {}) => {
  const method = init.method ?? 'GET';
  const body = init.body ? JSON.parse(init.body) : undefined;
  const property = /\/properties\/([\w-]+)$/.exec(path)?.[1];
  if (method !== 'GET' && account && readOnlyUsers.has(account)) return reply(403, {});
  if (property && method === 'GET') return properties.has(property) ? reply(200, { value: structuredClone(properties.get(property)) }) : reply(404, {});
  if (property && method === 'PUT') { properties.set(property, body); return reply(200); }
  if (path.endsWith('/comment')) return commentsAllowed ? reply(201, { id: '1', author: { accountId: account } }) : reply(403, {});
  if (path === '/rest/api/3/search/jql') {
    // The register reads saved items; the plan gate reads the item's (finished) duties.
    if (body.jql.startsWith('parent')) {
      return reply(200, { issues: plan });
    }
    return reply(200, { issues: [{ key: KEY, id: '203', fields: { summary: 'CV ranker' }, properties: Object.fromEntries(properties) }] });
  }
  if (method === 'PUT') return reply(204);
  return reply(200, { key: KEY, id: '203', fields: { summary: 'CV ranker', description: adf(text), labels, reporter: { accountId: 'reporter' } } });
};

mock.module('@forge/api', {
  defaultExport: {
    asUser: () => ({ requestJira: jiraFor(user), requestConfluence: async () => reply(404, {}), requestGraph: async () => reply(404, {}) }),
    asApp: () => ({ requestJira: jiraFor(null) }),
  },
  namedExports: {
    route: (parts, ...values) => String.raw({ raw: parts }, ...values.map(encodeURIComponent)),
    webTrigger: { getUrl: async () => 'https://example.test/x' },
    fetch: async () => reply(200, {
      status: 'classified', system: { title: 'CV ranker', role: 'deployer', annex_iii_points: [], understood: [] },
      verdict: { label: verdict, plain_label: verdict, why: 'w', legal_basis: [] }, duties: [], duty_count: 0, duty_ids: [],
      candidate_uses: [], citations: [], provenance: { graph_version: 'g', as_of: '2026-12-14' }, disclaimer: 'd',
    }),
  },
});
mock.module('@forge/kvs', { namedExports: {
  WhereConditions: { beginsWith: (prefix) => prefix },
  kvs: {
    get: async (key) => { if (storageDown && key !== SETTINGS) throw new Error('Storage unavailable'); return structuredClone(storage.get(key)); },
    set: async (key, value) => { storage.set(key, structuredClone(value)); },
    query: () => ({ where: (_, prefix) => ({ limit: () => ({ getMany: async () => ({
      results: [...storage].filter(([key]) => key.startsWith(prefix)).map(([key, value]) => ({ key, value: structuredClone(value) })),
    }) }) }) }),
  },
} });
mock.module('@forge/resolver', { defaultExport: class {
  definitions = {};
  define(name, fn) { this.definitions[name] = fn; }
  getDefinitions() { return this.definitions; }
} });

const { resolver, validateTransition, saveClassificationToIssue } = await import('../src/index.js');
const { fingerprint } = await import('../src/integrity.js');
const { describe } = await import('../src/text.js');

const as = async (account, name, payload = {}) => {
  user = account;
  return resolver[name]({ payload, context: { accountId: account, extension: { issue: { key: KEY } } } });
};
const transition = () => validateTransition({ issue: { key: KEY } });
const currentHash = () => fingerprint(describe('CV ranker', text));
/** What a REST client writes to claim that someone else approved the current text. */
const forgedReview = (over = {}) => ({
  reviewer: 'colleague', reviewedAt: '2026-12-20T10:00:00.000Z', riskLabel: verdict, plainLabel: verdict, classifiedOn: null,
  ...currentHash(), independent: true, note: null, ...over,
});

beforeEach(async () => {
  mock.method(console, 'error', () => {});
  text = 'We use a vendor AI that ranks job applicants for our recruiters.';
  verdict = 'HIGH-RISK';
  properties = new Map();
  storage = new Map();
  readOnlyUsers = new Set();
  storageDown = false;
  commentsAllowed = true;
  labels = [];
  plan = [{ key: 'AI-8', fields: { labels: ['actpath-plan'], summary: 'Duty', duedate: null, status: { statusCategory: { key: 'done' } } } }];
  const saved = await as('saver', 'saveIssue', { role: 'deployer' });
  assert.equal(saved.ok, true, saved.error);
});

test('a review made with Mark reviewed opens the gate, and an edit closes it again', async () => {
  assert.equal((await transition()).result, false);
  assert.equal((await as('colleague', 'markReviewed')).ok, true);
  assert.deepEqual(await transition(), { result: true });
  assert.equal((await as('colleague', 'reviewState')).status.state, 'reviewed');
  text = 'We use a vendor AI that rejects job applicants on its own.';
  assert.match((await transition()).errorMessage, /description changed after the review/);
});

test('a review written to the issue property over REST does not count', async () => {
  properties.set(REVIEW, forgedReview());
  const decision = await transition();
  assert.equal(decision.result, false);
  assert.match(decision.errorMessage, /Mark reviewed/);
  assert.equal((await as('reporter', 'reviewState')).status.state, 'unreviewed');
});

test('a legal label written over REST does not free the item from its plan', async () => {
  // Products under the law of their own sector (Annex I, Section B) have no duties to plan. The app's own log says which ones.
  plan = [];
  properties.set(RESULT, { ...properties.get(RESULT), plainLabel: 'High-risk product AI (Article 2(2) and Annex I, Section B)' });
  assert.equal((await as('colleague', 'markReviewed')).ok, true);
  assert.deepEqual(await transition(), { result: false, errorMessage: 'Create the compliance plan first.' });
});

test('an old review cannot be stretched over an edited text by changing its stored fingerprint', async () => {
  await as('colleague', 'markReviewed');
  text = 'We use a vendor AI that rejects job applicants on its own.';
  properties.set(REVIEW, { ...properties.get(REVIEW), ...currentHash() });
  assert.match((await transition()).errorMessage, /description changed after the review/);
});

test('a self-review allowed by an earlier policy cannot be relabelled as independent', async () => {
  storage.set(SETTINGS, { requireIndependentReviewer: false });
  assert.equal((await as('reporter', 'markReviewed')).ok, true);
  assert.deepEqual(await transition(), { result: true });
  storage.set(SETTINGS, { requireIndependentReviewer: true });
  properties.set(REVIEW, { ...properties.get(REVIEW), independent: true });
  assert.match((await transition()).errorMessage, /not independent/);
});

test('a review recorded before the app kept its own copy counts for exactly the text in the decision log', async () => {
  await as('colleague', 'markReviewed');
  for (const key of [...storage.keys()]) if (key.startsWith('independent-reviews:')) storage.delete(key);
  assert.deepEqual(await transition(), { result: true });
  text = 'We use a vendor AI that rejects job applicants on its own.';
  properties.set(REVIEW, { ...properties.get(REVIEW), textKey: currentHash().textKey });
  assert.equal((await transition()).result, false);
  properties.set(REVIEW, forgedReview());
  assert.equal((await transition()).result, false);
});

test('a malformed review property cannot make the gate fail open', async () => {
  // PROHIBITED needs no plan by default, so an error while reading its review would let the transition through.
  verdict = 'PROHIBITED';
  text = 'We use a vendor AI that infers the emotions of our employees at work.';
  await as('saver', 'saveIssue', { role: 'deployer' });
  assert.equal(properties.get(RESULT).riskLabel, 'PROHIBITED');
  for (const reviewer of [{}, [], 7, true, null, '', 'x'.repeat(5000)]) {
    properties.set(REVIEW, forgedReview({ reviewer }));
    assert.equal((await transition()).result, false, JSON.stringify(reviewer).slice(0, 20));
  }
});

test('the register reports a review as such only when the app recorded it', async () => {
  properties.set(REVIEW, forgedReview());
  const listed = async () => (await as('auditor', 'registerList')).jira.issues[0].review;
  assert.deepEqual(await listed(), { state: 'unreviewed', reviewedAt: null, independent: null });
  await as('colleague', 'markReviewed');
  const review = await listed();
  assert.deepEqual([review.state, review.independent], ['reviewed', true]);
  assert.doesNotMatch(JSON.stringify(review), /colleague/);
});

test('someone who may not edit the work item gets an error, and their review does not count', async () => {
  storage.set(SETTINGS, { policy: { 'HIGH-RISK': { review: true, reviewers: 2, plan: false } } });
  readOnlyUsers.add('viewer');
  assert.equal((await as('viewer', 'markReviewed')).ok, false);
  assert.match((await transition()).errorMessage, /0\/2 complete/);
  assert.equal((await as('colleague', 'markReviewed')).ok, true);
  assert.match((await transition()).errorMessage, /1\/2 complete/);
  assert.equal((await as('second', 'markReviewed')).ok, true);
  assert.deepEqual(await transition(), { result: true });
});

test('deleting the saved result or rewriting its risk level over REST does not lift the gate', async () => {
  const original = properties.get(RESULT);
  properties.delete(RESULT);
  assert.match((await transition()).errorMessage, /AI-7 was saved as HIGH-RISK, but .* outside ActPath\. .*save it again/);
  for (const riskLabel of ['MINIMAL', 'NOT HIGH-RISK', 'high risk', '', { label: 'MINIMAL' }]) {
    properties.set(RESULT, { ...original, riskLabel });
    assert.equal((await transition()).result, false, JSON.stringify(riskLabel));
  }
  // The panel says the same, and saving through ActPath settles it.
  assert.match((await as('colleague', 'reviewState')).gatePreview.errorMessage, /outside ActPath/);
  await as('saver', 'saveIssue', { role: 'deployer' });
  await as('colleague', 'markReviewed');
  assert.deepEqual(await transition(), { result: true });
});

test('a new verdict saved through ActPath replaces the recorded one, even when Jira refuses the comment', async () => {
  verdict = 'MINIMAL';
  text = 'We use a vendor AI that sorts our own holiday photos.';
  commentsAllowed = false;
  const reply = await as('saver', 'saveIssue', { role: 'deployer' });
  assert.deepEqual([reply.ok, reply.saved.commentId], [true, null], 'the result is saved, and the answer does not claim the comment');
  assert.equal(properties.get(RESULT).riskLabel, 'MINIMAL');
  assert.deepEqual(await transition(), { result: true });
});

test('work items ActPath never saved a result on pass, as do verdicts the policy does not hold', async () => {
  storage.clear();
  properties.clear();
  assert.deepEqual(await transition(), { result: true });
  verdict = 'TRANSPARENCY';
  await as('saver', 'saveIssue', { role: 'deployer' });
  properties.delete(RESULT);
  assert.deepEqual(await transition(), { result: true });
  storage.set(SETTINGS, { policy: { TRANSPARENCY: { review: true, plan: false } } });
  assert.equal((await transition()).result, false);
  storage.set(SETTINGS, { gateEnabled: false, policy: { TRANSPARENCY: { review: true, plan: false } } });
  assert.deepEqual(await transition(), { result: true });
});

test('a person who saved the result through the agent or an MCP client cannot review it', async () => {
  text = 'We use a vendor AI that scores loan applicants.';
  // Forge documents the account of an action in the second argument; Jira's comment names it when Forge does not.
  for (const context of [{ principal: { accountId: 'agent-user' } }, { accountId: 'agent-user' }, undefined]) {
    user = 'agent-user';
    const out = await saveClassificationToIssue({ issueKey: KEY, role: 'deployer', accountId: 'colleague', savedBy: 'colleague' }, context);
    assert.equal(out.status, 'saved', out.error);
    assert.equal(properties.get(RESULT).savedBy, 'agent-user');
    assert.equal((await as('agent-user', 'markReviewed')).code, 'self_review');
    assert.equal((await transition()).result, false);
  }
  assert.equal((await as('colleague', 'markReviewed')).ok, true);
  assert.deepEqual(await transition(), { result: true });
});

test('removing yourself as the saver over REST does not let you review your own result', async () => {
  const { savedBy, ...anonymous } = properties.get(RESULT);
  assert.equal(savedBy, 'saver');
  for (const result of [anonymous, { ...anonymous, savedBy: 'colleague' }]) {
    properties.set(RESULT, result);
    assert.equal((await as('saver', 'markReviewed')).code, 'self_review');
  }
  // The log stays free of account ids: they are never exported or shown with the entries.
  assert.doesNotMatch(JSON.stringify(await as('saver', 'verifyDecisions')), /saver/);
});

test('the agent cannot save a what-if date or a result on a compliance plan sub-task', async () => {
  const before = structuredClone(properties.get(RESULT));
  user = 'agent-user';
  const context = { principal: { accountId: 'agent-user' } };
  assert.match((await saveClassificationToIssue({ issueKey: KEY, role: 'deployer', asOf: '2020-01-01' }, context)).error, /cannot be saved/);
  labels = ['actpath-plan'];
  assert.match((await saveClassificationToIssue({ issueKey: KEY, role: 'deployer' }, context)).error, /compliance plan/);
  assert.deepEqual(properties.get(RESULT), before);
});

test('a tool call cannot replace a held result with a lower one for the same text', async () => {
  const agentSave = (input = {}) => {
    user = 'agent-user';
    return saveClassificationToIssue({ issueKey: KEY, ...input }, { principal: { accountId: 'agent-user' } });
  };
  verdict = 'MINIMAL';
  const refused = await agentSave({ annexIiiPoints: 'none' });
  assert.equal(refused.status, 'error');
  assert.match(refused.error, /An agent cannot replace that with a lower result/);
  assert.equal(properties.get(RESULT).riskLabel, 'HIGH-RISK');
  assert.equal((await transition()).result, false);
  // Another text gets its own result.
  text = 'We use a vendor AI that sorts invoices by date.';
  assert.equal((await agentSave()).status, 'saved');
  assert.deepEqual(await transition(), { result: true });
});
