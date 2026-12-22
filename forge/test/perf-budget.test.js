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
const newTrace = () => ({ resolvers: [], rest: [], graph: [], backend: [], bridgeIn: 0, bridgeOut: 0, bodyBytes: 0, queryBytes: 0 });
let trace;

const user = {
  async requestJira(path, init) {
    trace.rest.push(path);
    await wait(10);
    if (path.includes('/properties/')) {
      if (init?.method === 'PUT') properties.set(path, JSON.parse(init.body));
      return properties.has(path) ? Response.json({ value: properties.get(path) }) : Response.json({}, { status: 404 });
    }
    if (path.includes('/search/jql')) return Response.json({ issues: [] });
    if (path.includes('/mypermissions')) return Response.json({ permissions: { ADMINISTER_PROJECTS: { havePermission: true } } });
    const fields = path.endsWith('fields=security') ? { security: { id: 'restricted' } } : {
      summary: story.summary, description: story.description, labels: [],
    };
    return Response.json({ key: story.key, id: '33511', fields });
  },
  async requestConfluence(path) {
    trace.rest.push(path);
    await wait(10);
    return Response.json(path.includes('/properties?') ? { results: [] } : {
      id: page.id, title: page.title, body: { storage: { value: `<p>${page.body}</p>` } },
    });
  },
  async requestTeamworkGraph(query, variables) {
    const field = Object.keys(graph).find((key) => query.includes(`${key}(`));
    trace.graph.push(field);
    trace.queryBytes += bytes({ query, variables });
    await wait(30);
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
      await wait(health ? 5 : 50);
      return Response.json(health ? { ok: true } : verdict);
    },
  },
});
mock.module('@forge/kvs', { namedExports: { kvs: {
  get: async (key) => store.get(key),
  set: async (key, value) => { store.set(key, value); },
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
      assert.equal(run.rest.length, isJira ? 4 : 2);
      assert.ok(!run.rest.some((path) => path.endsWith('?fields=security')), 'graph read refetched the issue ID');
      // The independent plan resolver must re-authorize the current work item and verify the snapshot.
      assert.equal(run.rest.filter((path) => path.includes('?fields=summary')).length, isJira ? 2 : 0);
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

test('a saved result costs one more read, not the review, incident or log calls behind the closed tabs', async (t) => {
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
  // The extra read compares the saved fingerprint with the text as it is now.
  assert.equal(run.rest.length, 5);
  assert.deepEqual(run.backend, ['/api/health']);
  assert.ok(run.bridgeOut <= 18 * 1024, 'bridge reply payload grew');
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
