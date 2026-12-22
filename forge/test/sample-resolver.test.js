// The register's "Start here" resolvers: what the page gets back, and that a refusal keeps its own words on the way.
import { test, mock, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url)));
const issues = new Map();
const writes = [];
const storage = new Map();
let answers = [];
let refuseCreate;
const reply = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => null }, json: async () => body ?? {}, text: async () => (body === undefined ? '' : JSON.stringify(body)) });
const route = (strings, ...values) => strings.reduce((out, s, i) => out + s + (i < values.length ? encodeURIComponent(values[i]) : ''), '');
async function requestJira(path, init = {}) {
  const method = init.method ?? 'GET';
  const body = init.body ? JSON.parse(init.body) : undefined;
  const bare = path.split('?')[0];
  if (bare === '/rest/api/3/project/search') return reply(200, { values: [{ key: 'AI', name: 'AI systems' }] });
  if (bare.endsWith('/issuetypes')) return reply(200, { issueTypes: [{ id: '1', name: 'Epic', hierarchyLevel: 1 }, { id: '3', name: 'Task', hierarchyLevel: 0 }] });
  if (bare === '/rest/api/3/search/jql') return reply(200, { issues: [] });
  if (bare === '/rest/api/3/issue/bulkfetch') return reply(200, { issues: [...issues.values()].filter(({ id }) => body.issueIdsOrKeys.includes(id)) });
  if (method === 'POST' && bare === '/rest/api/3/issue') {
    if (refuseCreate) return refuseCreate;
    const id = String(10001 + issues.size);
    const key = `AI-${issues.size + 1}`;
    issues.set(key, { id, key, fields: body.fields, opened: body.properties?.map((property) => property.key) });
    return reply(201, { id, key });
  }
  if (method !== 'GET') { writes.push({ method, path, body }); return reply(204); }
  const issue = issues.get(bare.split('/').at(-1));
  return issue ? reply(200, issue) : reply(404, {});
}
const asked = [];
mock.module('@forge/api', {
  defaultExport: { asUser: () => ({ requestJira }), asApp: () => ({ requestJira }) },
  namedExports: { route, fetch: async (url, init = {}) => { if (init.method === 'POST') asked.push(JSON.parse(init.body)); return init.method === 'POST' ? reply(200, answers.shift()) : reply(200, { ok: true }); } },
});
mock.module('@forge/kvs', { namedExports: { kvs: {
  get: async (key) => structuredClone(storage.get(key)),
  set: async (key, value, options) => { if (options?.keyPolicy === 'FAIL_IF_EXISTS' && storage.has(key)) throw new Error('Already exists'); storage.set(key, structuredClone(value)); },
  delete: async (key) => { storage.delete(key); },
} } });
class FakeResolver {
  constructor() { this.defs = {}; }
  define(name, fn) { this.defs[name] = fn; }
  getDefinitions() { return this.defs; }
}
mock.module('@forge/resolver', { defaultExport: FakeResolver });
const { resolver } = await import('../src/index.js');
const REGISTER = 'ari:cloud:ecosystem::extension/11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222/static/actpath-register';
const call = (key, payload) => resolver[key]({ context: { accountId: 'judge', localId: REGISTER }, payload });

beforeEach(() => { issues.clear(); storage.clear(); writes.length = 0; asked.length = 0; answers = []; refuseCreate = undefined; });

test('creating returns the work items at once, and checking one saves its verdict like the panel does', async () => {
  const made = await call('createSampleData', { projectKey: 'AI' });
  assert.equal(made.ok, true);
  assert.equal(made.items.length, 8);
  assert.deepEqual(asked, [], 'creating waits for no check');
  assert.ok([...issues.values()].every(({ opened }) => opened?.[0] === REGISTER.replace('actpath-register', 'actpath-issue-panel')), 'the check is open on each');
  answers = [fixture('classified-high-risk')];
  const checked = await call('createSampleData', { projectKey: 'AI', role: 'epic' });
  assert.deepEqual([checked.ok, checked.role, checked.key, checked.verdict], [true, 'epic', made.items[0].key, 'HIGH-RISK']);
  assert.match(asked[0].description, /^Hiring assistant\n\nWe build an AI/);
  const property = writes.find(({ path }) => path.includes('/properties/actpath-classification'));
  assert.equal(property.body.riskLabel, 'HIGH-RISK');
  assert.ok(property.path.includes(`/issue/${made.items[0].key}/`));
});

test('a check that needs an answer saves nothing and passes the question on', async () => {
  await call('createSampleData', { projectKey: 'AI' });
  answers = [fixture('needs-input-role')];
  const reply = await call('createSampleData', { projectKey: 'AI', role: 'spamFilter' });
  assert.deepEqual([reply.ok, reply.verdict, typeof reply.question], [true, null, 'string']);
  assert.deepEqual(writes, []);
});

test('a sample left to the user, or one that lost its label, is never checked for them', async () => {
  await call('createSampleData', { projectKey: 'AI' });
  for (const role of ['workplaceEmotion', 'task']) {
    const refused = await call('createSampleData', { projectKey: 'AI', role });
    assert.deepEqual([refused.ok, refused.retryable], [false, false]);
    assert.match(refused.error, /left for you to check/);
  }
  issues.get('AI-1').fields.labels = [];
  const other = await call('createSampleData', { projectKey: 'AI', role: 'epic' });
  assert.match(other.error, /no longer an ActPath sample/);
  assert.deepEqual([asked, writes], [[], []]);
});

test('a busy project, a missing permission and an unconfirmed creation reach the page in their own words', async () => {
  storage.set('judge-sample:v1:lock:AI', { token: 'other', at: Date.now() });
  const busy = await call('createSampleData', { projectKey: 'AI' });
  assert.deepEqual([busy.ok, busy.code, busy.retryable], [false, 'sample_busy', true]);
  assert.match(busy.error, /still working on the samples in AI\. Wait half a minute/);
  assert.match((await call('resetSampleData', { projectKey: 'AI', confirmed: true })).error, /still working on the samples in AI/);
  storage.clear();
  refuseCreate = reply(403, { errorMessages: ['no'] });
  const denied = await call('createSampleData', { projectKey: 'AI' });
  assert.deepEqual([denied.ok, denied.code], [false, 'invalid_input']);
  assert.match(denied.error, /do not have permission to create work items in this project\. Choose another project\./);
  storage.clear();
  refuseCreate = reply(502, {});
  const unsure = await call('createSampleData', { projectKey: 'AI' });
  assert.deepEqual([unsure.ok, unsure.code, unsure.retryable], [false, 'sample_unconfirmed', true]);
  assert.match(unsure.error, /looks for it first, so it is not created twice/);
});
