// The two resolvers of "Find a version you can ship": everything is read and checked again on the server, and one click
// is one comment. Jira, the store and the engine's answers are doubles; the search is the real one.
import { beforeEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const recorded = JSON.parse(readFileSync(new URL('./fixtures/ship-version-webcam.json', import.meta.url), 'utf8'));
const store = new Map();
const jira = { calls: [], reply: null };
const route = (strings, ...values) => strings.reduce((path, part, index) => path + part + (index < values.length ? encodeURIComponent(values[index]) : ''), '');
const asUser = () => ({ requestJira: async (path, init) => { jira.calls.push({ path, method: init?.method, body: JSON.parse(init.body) }); return jira.reply(); } });
mock.module('@forge/api', { defaultExport: { asUser, asApp: () => { throw new Error('the comment is written as the user'); } }, namedExports: { route, fetch: async () => { throw new Error('no network'); } } });
mock.module('@forge/kvs', { namedExports: { kvs: {
  get: async (key) => structuredClone(store.get(key)),
  set: async (key, value, options) => { if (options?.keyPolicy === 'FAIL_IF_EXISTS' && store.has(key)) throw new Error('KEY_EXISTS'); store.set(key, structuredClone(value)); },
  delete: async (key) => { store.delete(key); },
} } });

const { ActPathError, buildRequest, userInputs } = await import('../src/actpath.js');
const { defineShipVersionResolvers } = await import('../src/shipversion/resolvers.js');

const issue = { id: '10001', key: 'AI-7', summary: recorded.title, body: recorded.body, text: recorded.request.description, labels: [], textTruncated: false };
let current;
let expired;
const asked = [];
const classify = async (request) => {
  asked.push(request);
  const own = request.description.split('\n\nContext from Teamwork Graph')[0];
  if (own === recorded.request.description && request.role === 'deployer' && !request.answers) return structuredClone(recorded.result);
  const found = recorded.answers.find((one) => one.request.description === own && one.request.role === request.role);
  if (!found) throw new ActPathError('not recorded', 500, 'api_server');
  return structuredClone(found.result);
};
const handlers = {};
defineShipVersionResolvers({ define: (key, handler) => { handlers[key] = handler; } }, {
  classify, buildRequest, userInputs,
  readIssue: async (key) => { assert.equal(key, 'AI-7'); return structuredClone(current); },
  readPage: async (id) => ({ id, title: recorded.title, body: recorded.body, text: recorded.request.description }),
  panelIssueText: async (item, context, payload) => {
    if (payload?.graphSnapshot === expired) throw new ActPathError('expired', 409, 'context_expired');
    return { description: item.text, graphContext: { used: [] }, graphSnapshot: payload?.graphSnapshot ?? 'fresh-token' };
  },
  refusePlanItem: (item) => { if (item.labels.includes('actpath-plan')) throw new ActPathError('This sub-task is part of the plan.', 400, 'plan_item'); },
  panelFailure: (error, action = 'check') => { if (error?.name === 'NEEDS_AUTHENTICATION_ERR') throw error; return { ok: false, error: error.message, code: error.code ?? 'unknown', status: error.status, action }; },
});
const context = { accountId: 'user-1', cloudId: 'cloud-1', extension: { issue: { key: 'AI-7' } } };
const payload = { role: 'deployer', graphSnapshot: 'token-1' };
const look = (extra = {}) => handlers.shipVersions({ payload: { ...payload, ...extra }, context });
const save = (extra = {}, who = context) => handlers.shipVersionSave({ payload: { ...payload, ...extra }, context: who });
const created = () => ({ ok: true, status: 201, json: async () => ({ id: '555' }) });

beforeEach(() => { store.clear(); asked.length = 0; jira.calls = []; jira.reply = created; current = structuredClone(issue); expired = 'old-token'; });

test('the search reads the work item again and answers with versions that are only named by an id', async () => {
  const answer = await look({ description: 'text from the browser', verdict: 'MINIMAL' });
  assert.equal(answer.ok, true);
  assert.deepEqual([answer.status, answer.tried, answer.versions.length, answer.snapshot], ['found', 10, 5, 'token-1']);
  assert.deepEqual(answer.before, { status: 'classified', verdict: { label: 'PROHIBITED', plain_label: 'Potentially prohibited practice — Article 5' }, duty_count: 2, system: { role: 'deployer' } });
  assert.ok(answer.versions.every((one) => /^[0-9a-f]{32}$/.test(one.seen) && one.request === undefined));
  assert.ok(asked.every(({ description }) => !description.includes('text from the browser')));
  assert.ok(Buffer.byteLength(JSON.stringify(answer)) < 200_000);
});

test('an expired linked snapshot is read again instead of stopping the search', async () => {
  const answer = await look({ graphSnapshot: 'old-token' });
  assert.deepEqual([answer.ok, answer.snapshot], [true, 'fresh-token']);
});

test('a Confluence page is searched too, but nothing is ever written on it', async () => {
  const page = { accountId: 'user-1', extension: { content: { id: '42' } } };
  const answer = await handlers.shipVersions({ payload: { role: 'deployer' }, context: page });
  assert.equal(answer.versions[0].title, 'Measure the meeting, not the person');
  const refused = await save({ id: 'meeting-not-person' }, page);
  assert.deepEqual([refused.ok, refused.status, jira.calls.length], [false, 400, 0]);
});

test('no item, a plan sub-task or a silent engine: a plain error, never a version', async () => {
  assert.equal((await handlers.shipVersions({ payload, context: {} })).ok, false);
  current.labels = ['actpath-plan'];
  assert.equal((await look()).code, 'plan_item');
  current = { ...structuredClone(issue), text: 'Something nobody recorded' };
  assert.equal((await look()).code, 'api_server');
});

test('adding a version works it out again, posts one comment as the user and leaves the saved result alone', async () => {
  const { versions: [first] } = await look();
  const answer = await save({ id: first.id, seen: first.seen, text: 'text from the browser' });
  assert.deepEqual(answer, { ok: true, commentId: '555', issueKey: 'AI-7', already: false });
  assert.equal(jira.calls.length, 1);
  const [{ path, method, body }] = jira.calls;
  assert.deepEqual([path, method], ['/rest/api/3/issue/AI-7/comment', 'POST']);
  const said = JSON.stringify(body);
  assert.ok(said.includes('Meeting balance report') && said.includes('Legal information, not legal advice.') && !said.includes('text from the browser'));
  // The second click, also from another tab, gets the first comment back.
  assert.deepEqual(await save({ id: first.id, seen: first.seen }), { ok: true, commentId: '555', issueKey: 'AI-7', already: true });
  assert.equal(jira.calls.length, 1);
});

test('two clicks at the same moment are one comment', async () => {
  const { versions: [first] } = await look();
  jira.reply = async () => { await new Promise((resolve) => setTimeout(resolve, 20)); return created(); };
  const both = await Promise.all([save({ id: first.id, seen: first.seen }), save({ id: first.id, seen: first.seen })]);
  assert.equal(jira.calls.length, 1);
  assert.deepEqual(both.map(({ ok }) => ok).sort(), [false, true]);
  assert.equal(both.find(({ ok }) => !ok).code, 'ship_adding');
});

test('a version that was made for another text, or that does not exist, is not added', async () => {
  const { versions: [first] } = await look();
  for (const wrong of [{ id: first.id, seen: 'f'.repeat(32) }, { id: first.id }, { id: 'made-up', seen: first.seen }, {}]) {
    const answer = await save(wrong);
    assert.deepEqual([answer.ok, answer.code], [false, 'ship_changed']);
  }
  assert.equal(jira.calls.length, 0);
});

test('a refused comment says that nothing was added and can be tried again; an unsure one is not repeated', async () => {
  const { versions: [first] } = await look();
  jira.reply = () => ({ ok: false, status: 403 });
  const refused = await save({ id: first.id, seen: first.seen });
  assert.deepEqual([refused.ok, refused.code, refused.action], [false, 'forbidden', 'save']);
  assert.match(refused.error, /Nothing was added/);
  jira.reply = () => ({ ok: false, status: 502 });
  assert.equal((await save({ id: first.id, seen: first.seen })).code, 'ship_unsure');
  assert.equal((await save({ id: first.id, seen: first.seen })).code, 'ship_adding');
  assert.equal(jira.calls.length, 2);
});

test('without the user’s consent Atlassian asks for it, and the next click works', async () => {
  const { versions: [first] } = await look();
  jira.reply = () => { throw Object.assign(new Error('Authentication Required'), { name: 'NEEDS_AUTHENTICATION_ERR' }); };
  await assert.rejects(save({ id: first.id, seen: first.seen }), { name: 'NEEDS_AUTHENTICATION_ERR' });
  jira.reply = created;
  assert.equal((await save({ id: first.id, seen: first.seen })).ok, true);
});
