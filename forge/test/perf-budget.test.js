// Mount the real panels and dispatch bridge calls to their real resolvers. Only external
// services and the clock are simulated; see docs/PERFORMANCE.md for the measurement scope.
import { mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { importBundled } from './support/bundle.js';
import { route } from './support/forge-api-mock.js';

const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url)));
const { story, epic, page, comment } = fixture('twg-demo-context');
const verdict = fixture('classified-high-risk');
const edges = (...nodes) => ({ edges: nodes.map((node) => ({ node })) });
const graph = {
  jiraWorkItemHierarchy: edges({ __typename: 'JiraWorkItem', ...epic }),
  jiraWorkItemComments: edges({ __typename: 'JiraWorkItemComment', id: 'c1', content: comment }),
  jiraWorkItemGoals: edges(),
  jiraWorkItemDevelopmentArtifacts: edges(),
  customQuery: edges({ columns: [{ value: { __typename: 'CypherQueryResultNode', data: {
    __typename: 'ConfluencePage', id: page.id, title: page.title,
  } } }] }),
};

const store = new Map();
// Entity properties written by a save, so that a later load finds a saved result.
const properties = new Map();
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const bytes = (data) => data === undefined ? 0 : Buffer.byteLength(JSON.stringify(data));
const newTrace = () => ({ resolvers: [], rest: [], graph: [], backend: [], kvs: 0, bridgeIn: 0, bridgeOut: 0, bodyBytes: 0, queryBytes: 0 });
let trace;
// What the register's two searches find, set by its own test.
let listed = { issues: [], pages: [] };
// How long the Teamwork Graph, the ActPath service and its health check take, in ms.
const USUAL = { graph: 30, backend: 50, health: 5 };
let slow = USUAL;

const user = {
  async requestJira(path, init) {
    trace.rest.push(path);
    await wait(10);
    if (path.includes('/properties/')) {
      if (init?.method === 'PUT') properties.set(path, JSON.parse(init.body));
      return properties.has(path) ? Response.json({ value: properties.get(path) }) : Response.json({}, { status: 404 });
    }
    if (path.includes('/search/jql')) return Response.json({ issues: JSON.parse(init.body).jql.startsWith('aiActRisk') ? listed.issues : [] });
    if (path.includes('/createmeta/')) return Response.json({ issueTypes: [{ id: '3', name: 'Sub-task', subtask: true }] });
    if (path.endsWith('/issue/bulk')) return Response.json({ issues: JSON.parse(init.body).issueUpdates.map((_, i) => ({ key: `PLAT-${100 + i}` })), errors: [] }, { status: 201 });
    if (path.endsWith('/comment')) return Response.json({ id: '7' }, { status: 201 });
    if (path.includes('/mypermissions')) return Response.json({ permissions: { ADMINISTER_PROJECTS: { havePermission: true } } });
    const fields = path.endsWith('fields=security') ? { security: { id: 'restricted' } } : {
      summary: story.summary, description: story.description, labels: [],
    };
    const asked = new URL(path, 'https://example.atlassian.net').searchParams.get('properties')?.split(',');
    const stored = asked && Object.fromEntries(asked.map((name) => [name, properties.get(`/rest/api/3/issue/${story.key}/properties/${name}`)]).filter(([, value]) => value));
    return Response.json({ key: story.key, id: '33511', fields, ...(stored ? { properties: stored } : {}) });
  },
  async requestConfluence(path, init) {
    trace.rest.push(path);
    await wait(10);
    if (path.includes('/rest/api/search?')) return Response.json({ results: listed.pages.map((id) => ({ content: { id, title: page.title } })) });
    if (init?.method === 'POST' && path.endsWith('/pages')) return Response.json({ id: '900' });
    if (path.includes('/pages?') || path.includes('/label')) return Response.json({ results: [] });
    if (path.includes('/properties') && init?.method === 'POST') { properties.set(path.replace(/\/properties$/, ''), JSON.parse(init.body).value); return Response.json({}); }
    const saved = properties.get(path.replace(/\/properties\?.*$/, ''));
    return Response.json(path.includes('/properties?') ? { results: saved ? [{ id: '1', version: { number: 1 }, value: saved }] : [] } : {
      id: page.id, title: page.title, spaceId: '1', body: { storage: { value: `<p>${page.body}</p>` } },
    });
  },
  async requestTeamworkGraph(query, variables) {
    const field = Object.keys(graph).find((key) => query.includes(`${key}(`));
    trace.graph.push(field);
    trace.queryBytes += bytes({ query, variables });
    await wait(slow.graph);
    return Response.json({ data: { [field]: graph[field] } });
  },
};

mock.module('@forge/api', {
  defaultExport: { asUser: () => user },
  namedExports: {
    route,
    fetch: async (url, init) => {
      const path = new URL(url).pathname;
      trace.backend.push(path);
      trace.bodyBytes += Buffer.byteLength(init.body ?? '');
      const health = path === '/api/health';
      await Promise.race([wait(health ? slow.health : slow.backend), new Promise((_, reject) => {
        init.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
      })]);
      return Response.json(health ? { ok: true } : verdict);
    },
    webTrigger: { getUrl: async () => 'https://example.test/x' },
  },
});
mock.module('@forge/kvs', { namedExports: { kvs: {
  get: async (key) => { if (trace) trace.kvs++; return store.get(key); },
  set: async (key, value) => { if (trace) trace.kvs++; store.set(key, value); },
} } });
mock.module('@forge/resolver', { defaultExport: class {
  definitions = {};
  define(name, fn) { this.definitions[name] = fn; }
  getDefinitions() { return this.definitions; }
} });
const { resolver } = await import('../src/index.js');
// The app builds the components of every tab at once, also the closed ones, so the budget is measured that way.
const asInForge = { '@forge/react': fileURLToPath(new URL('./support/forge-react-eager-tabs.js', import.meta.url)) };
const { IssuePanel } = await importBundled('src/frontend/issue-panel.jsx', asInForge);
const { PagePanel } = await importBundled('src/frontend/page-panel.jsx', asInForge);

const site = { accountId: 'budget-user', cloudId: '174ba076-a05a-4bf3-bb75-e06f0ad07dde', siteUrl: 'https://example.atlassian.net' };
const jiraContext = { ...site, extension: { issue: { key: story.key } } };

async function load(t, isJira) {
  const context = isJira ? jiraContext : { ...site, extension: { content: { id: page.id } } };
  trace = newTrace();
  const start = Date.now();
  let pending = 0;
  globalThis.__invoke = async (key, payload) => {
    pending++;
    trace.resolvers.push(key);
    trace.bridgeIn += bytes(payload);
    const reply = await resolver[key]({ payload, context });
    trace.bridgeOut += bytes(reply);
    if (key === 'classifyIssue') trace.used = reply.graph?.used;
    if (!reply.ok) trace.failure = key;
    pending--;
    return reply;
  };
  let panel;
  try {
    await act(async () => { panel = TestRenderer.create(React.createElement(isJira ? IssuePanel : PagePanel)); });
    for (let i = 0; pending && i < 50; i++) await act(async () => { t.mock.timers.tick(5); });
    assert.equal(pending, 0, 'resolvers did not settle within the simulated time budget');
    assert.equal(trace.failure, undefined);
    assert.ok(panel.root.findAllByType('Button').some((button) => button.children.join('').startsWith('Save to ')),
      'a failed or empty check cannot count as a faster panel load');
    return { ...trace, elapsed: Date.now() - start };
  } finally {
    await act(async () => panel?.unmount());
    delete globalThis.__invoke;
  }
}

for (const scenario of ['Jira', 'Jira with linked pages', 'Confluence']) {
  test(`${scenario} panel: cold and cached call, byte and timing budgets`, async (t) => {
    t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.UTC(2026, 11, 16) });
    const isJira = scenario !== 'Confluence';
    const linked = scenario === 'Jira with linked pages';
    const previous = process.env.TWG_QUERY_KEY_LINKED_PAGES;
    t.after(() => {
      if (previous === undefined) delete process.env.TWG_QUERY_KEY_LINKED_PAGES;
      else process.env.TWG_QUERY_KEY_LINKED_PAGES = previous;
    });
    if (linked) process.env.TWG_QUERY_KEY_LINKED_PAGES = 'fixture-query-key';
    else delete process.env.TWG_QUERY_KEY_LINKED_PAGES;
    store.clear();
    for (const cached of [false, true]) {
      const run = await load(t, isJira);
      t.diagnostic(JSON.stringify({ scenario, cached, ...run }));
      assert.deepEqual(run.resolvers.sort(), isJira
        ? ['classifyIssue', 'issueState', 'planPreview', 'tourState', 'warmUp'] : ['classifyPage', 'pageState', 'warmUp']);
      assert.deepEqual(run.backend.sort(), cached ? ['/api/health'] : ['/api/forge/classify', '/api/health']);
      assert.equal(run.rest.length, isJira ? 4 : 3);
      assert.ok(!run.rest.some((path) => path.endsWith('?fields=security')), 'graph read refetched the issue ID');
      // The independent plan resolver must re-authorize the current work item and verify the snapshot. The third read
      // brings the saved result along, so that result needs no call of its own.
      assert.equal(run.rest.filter((path) => path.includes('?fields=summary')).length, isJira ? 3 : 0);
      assert.equal(run.rest.filter((path) => path.includes('/properties/')).length, 0, 'the saved result was read on its own');
      const expected = Object.keys(graph).filter((key) => linked || key !== 'customQuery');
      assert.deepEqual(run.graph.sort(), isJira ? expected.sort() : []);
      if (isJira) assert.equal(run.used, linked ? 3 : 2, 'missing parent, comment or linked page context');
      assert.ok(run.bridgeIn <= 128 && run.bridgeOut <= 16 * 1024, 'bridge request or reply payload grew');
      assert.ok(run.bodyBytes <= (cached ? 0 : 1024), 'classifier request payload grew');
      assert.ok(run.queryBytes <= (isJira ? 4 * 1024 : 0), 'graph query payload grew');
      assert.ok(run.elapsed <= (isJira ? 60 : 10) + (cached ? 0 : 50), 'mocked requests became sequential');
    }
  });
}

test('a saved result costs no extra read, and not the review, incident or log calls behind the closed tabs', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.UTC(2026, 11, 16) });
  delete process.env.TWG_QUERY_KEY_LINKED_PAGES;
  store.clear();
  t.after(() => properties.clear());
  await load(t, true);
  trace = newTrace();
  let done = false;
  const saving = resolver.saveIssue({ payload: {}, context: jiraContext }).finally(() => { done = true; });
  for (let i = 0; !done && i < 100; i++) { await Promise.resolve(); t.mock.timers.tick(5); await new Promise(setImmediate); }
  assert.equal((await saving).ok, true);

  const run = await load(t, true);
  t.diagnostic(JSON.stringify({ scenario: 'Jira with a saved result', cached: true, ...run }));
  assert.deepEqual(run.resolvers.sort(), ['classifyIssue', 'issueState', 'planPreview', 'tourState', 'warmUp']);
  // One read brings the saved result and the text it is compared with.
  assert.equal(run.rest.length, 4);
  assert.deepEqual(run.backend, ['/api/health']);
  assert.ok(run.bridgeOut <= 18 * 1024, 'bridge reply payload grew');
});

/** One click: the real resolver, with the simulated clock running until it has answered. */
async function click(t, key, payload, context, { ok = true, step = 5 } = {}) {
  trace = newTrace();
  const start = Date.now();
  let done = false;
  const call = resolver[key]({ payload, context }).finally(() => { done = true; });
  for (let i = 0; !done && i < 400; i++) { await new Promise(setImmediate); if (!done) t.mock.timers.tick(step); }
  const reply = await call;
  assert.equal(reply.ok, ok, `${key}: ${reply.error}`);
  t.diagnostic(JSON.stringify({ action: key, rest: trace.rest.length, backend: trace.backend.length, graph: trace.graph.length, kvs: trace.kvs, elapsed: Date.now() - start }));
  return { reply, elapsed: Date.now() - start, ...trace };
}

test('one check answers everything a person does with it in Jira: open, save, plan preview, plan create', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.UTC(2026, 11, 16) });
  delete process.env.TWG_QUERY_KEY_LINKED_PAGES;
  store.clear();
  t.after(() => properties.clear());
  const checked = await click(t, 'classifyIssue', {}, jiraContext);
  assert.deepEqual(checked.backend, ['/api/forge/classify']);
  const payload = { graphSnapshot: checked.reply.graph.snapshot };
  for (const [key, rest, ms] of [['saveIssue', 4, 40], ['planPreview', 2, 20], ['planCreate', 4, 40], ['issueState', 1, 10]]) {
    const run = await click(t, key, payload, jiraContext);
    assert.deepEqual(run.backend, [], `${key} asked the ActPath service again`);
    assert.deepEqual(run.graph, [], `${key} read the Teamwork Graph again`);
    assert.ok(run.rest.length <= rest, `${key} made ${run.rest.length} product calls: ${run.rest.join(', ')}`);
    assert.ok(run.elapsed <= ms, `${key} took ${run.elapsed} ms`);
  }
});

test('one check answers everything a person does with it in Confluence: open, save, dossier', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.UTC(2026, 11, 16) });
  store.clear();
  t.after(() => properties.clear());
  const context = { ...site, extension: { content: { id: page.id } } };
  assert.deepEqual((await click(t, 'classifyPage', {}, context)).backend, ['/api/forge/classify']);
  for (const [key, rest, ms] of [['createDossier', 3, 30], ['savePage', 5, 40], ['pageState', 2, 10]]) {
    const run = await click(t, key, {}, context);
    assert.deepEqual(run.backend, [], `${key} asked the ActPath service again`);
    assert.ok(run.rest.length <= rest, `${key} made ${run.rest.length} product calls: ${run.rest.join(', ')}`);
    assert.ok(run.elapsed <= ms, `${key} took ${run.elapsed} ms`);
  }
});

test('the register reads both products at once, one read per page and none per work item', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.UTC(2026, 11, 16) });
  store.clear();
  const issues = Array.from({ length: 12 }, (_, i) => ({ id: String(500 + i), key: `PLAT-${i + 1}`, fields: { summary: 'One' }, properties: { 'actpath-classification': { riskLabel: 'HIGH-RISK' } } }));
  listed = { issues, pages: ['901', '902', '903'] };
  t.after(() => { listed = { issues: [], pages: [] }; properties.clear(); });
  for (const id of listed.pages) properties.set(`/wiki/api/v2/pages/${id}`, { riskLabel: 'MINIMAL' });
  const run = await click(t, 'registerList', {}, { ...site, extension: { type: 'jira:globalPage' } });
  assert.equal(run.reply.jira.issues.length + run.reply.confluence.pages.length, 15);
  assert.equal(run.rest.length, 2 + 3);
  assert.ok(run.elapsed <= 20, `took ${run.elapsed} ms`);
  const exported = await click(t, 'exportEvidence', {}, { ...site, extension: { type: 'jira:globalPage' } });
  assert.equal(exported.reply.rows, 15);
  assert.ok(exported.elapsed <= 20, `took ${exported.elapsed} ms`);
});

test('opening the register wakes the ActPath service without waiting for it, a filter does not wake it again', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.UTC(2026, 11, 16) });
  store.clear();
  slow = { ...USUAL, health: 60_000 };
  t.after(() => { slow = USUAL; });
  const context = { ...site, extension: { type: 'jira:globalPage' } };
  const opened = await click(t, 'registerList', {}, context);
  assert.deepEqual(opened.backend, ['/api/health']);
  assert.ok(opened.elapsed <= 10, `took ${opened.elapsed} ms`);
  assert.deepEqual((await click(t, 'registerList', { riskLabel: 'HIGH-RISK' }, context)).backend, []);
});

test('the slowest check ends before Forge stops it after 25 seconds, with a message of its own', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.UTC(2026, 11, 16) });
  delete process.env.TWG_QUERY_KEY_LINKED_PAGES;
  store.clear();
  // Neither the Teamwork Graph nor a service that is still starting up answers at all.
  slow = { ...USUAL, graph: 60_000, backend: 60_000 };
  t.after(() => { slow = USUAL; });
  const run = await click(t, 'classifyIssue', {}, jiraContext, { ok: false, step: 100 });
  assert.deepEqual([run.reply.code, run.reply.retryable], ['api_timeout', true]);
  assert.ok(run.elapsed <= 24_000, `answered after ${run.elapsed} ms`);
  assert.equal(run.backend.length, 2, 'the time that is left is still used for a second try');
});

test('publication still checks the issue security level even with an ID from the Jira read', async () => {
  const { publishFindingToGraph } = await import('../src/twg/index.js');
  store.clear();
  trace = newTrace();
  const answer = await publishFindingToGraph({
    issueKey: story.key, cloudId: '174ba076-a05a-4bf3-bb75-e06f0ad07dde', siteUrl: 'https://example.atlassian.net',
  });
  assert.ok(trace.rest.some((path) => path.endsWith('?fields=security')));
  assert.equal(answer.status, 'error');
  assert.match(answer.error, /issue security level/);
});
