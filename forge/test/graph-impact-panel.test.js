// "What the Teamwork Graph changed" inside the real Jira panel, with its real resolvers: when it starts, what it asks
// for, and that the graph is read only once. Jira, Teamwork Graph, storage and the engine are doubles here; the real
// engine is in graph-impact.live.test.js.
import { mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { importBundled } from './support/bundle.js';
import { route } from './support/forge-api-mock.js';

const fixture = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url)));
const { story, epic, comment } = fixture('twg-demo-context');
const [high, minimal, question] = ['classified-high-risk', 'classified-minimal', 'needs-input-role'].map(fixture);
/** The epic brings the use. Without it only the role is missing, and with the role the story is an ordinary one. */
const engine = ({ description, role }) => (description.includes(epic.summary) ? high : role ? minimal : question);

const edges = (...nodes) => ({ edges: nodes.map((node) => ({ node })) });
let graph = {
  jiraWorkItemHierarchy: edges({ __typename: 'JiraWorkItem', ...epic }),
  jiraWorkItemComments: edges({ __typename: 'JiraWorkItemComment', id: 'ari:cloud:jira:x:issue-comment/33511/10231', content: comment }),
  jiraWorkItemGoals: edges(), jiraWorkItemDevelopmentArtifacts: edges(),
};
let calls;
const user = {
  async requestJira(path, init) {
    calls.push(path.replace(/\?.*/, ''));
    if (path.includes('/properties/')) return Response.json({}, { status: 404 });
    if (path.includes('/search/jql')) return Response.json({ issues: String(init?.body).includes(`key in (${epic.key})`) ? [{ key: epic.key, fields: { issuetype: { name: 'Epic' } } }] : [] });
    if (path.includes('/mypermissions')) return Response.json({ permissions: {} });
    if (path.includes(`/issue/${epic.key}`)) return Response.json({ key: epic.key, fields: { summary: epic.summary, description: epic.description } });
    return Response.json({ key: story.key, id: '33511', fields: { summary: story.summary, description: story.description, labels: [], parent: { key: epic.key } } });
  },
  async requestTeamworkGraph(query) {
    const field = Object.keys(graph).find((key) => query.includes(`${key}(`));
    calls.push('graph');
    return Response.json({ data: { [field]: graph[field] } });
  },
};
mock.module('@forge/api', { defaultExport: { asUser: () => user }, namedExports: { route, fetch: async (url, init) => {
  if (new URL(url).pathname === '/api/health') return Response.json({ ok: true });
  calls.push('engine');
  return Response.json(engine(JSON.parse(init.body)));
} } });
const store = new Map();
mock.module('@forge/kvs', { namedExports: { kvs: { get: async (key) => store.get(key), set: async (key, value) => { store.set(key, value); } } } });
mock.module('@forge/resolver', { defaultExport: class { defs = {}; define(name, fn) { this.defs[name] = fn; } getDefinitions() { return this.defs; } } });
const { resolver } = await import('../src/index.js');
const { IssuePanel } = await importBundled('src/frontend/issue-panel.jsx');

const text = (node) => (typeof node === 'string' ? node : (node.children ?? []).map(text).join('')).replaceAll('\u2060', '').replaceAll('\u00a0', ' ');
async function until(panel, words) {
  for (let i = 0; i < 200 && !text(panel.root).includes(words); i += 1) await act(async () => { await new Promise((resolve) => { setTimeout(resolve, 10); }); });
  assert.ok(text(panel.root).includes(words), `never on screen: ${words}`);
}

test('the panel shows its verdict first, then compares without reading the graph again', async (t) => {
  calls = [];
  const context = { accountId: 'graph-user', cloudId: '174ba076-a05a-4bf3-bb75-e06f0ad07dde', siteUrl: 'https://example.atlassian.net', extension: { issue: { key: story.key } } };
  globalThis.__invoke = (key, payload) => { calls.push(`> ${key}`); return resolver[key]({ payload, context }); };
  let panel;
  t.after(async () => { await act(async () => panel?.unmount()); delete globalThis.__invoke; });
  await act(async () => { panel = TestRenderer.create(React.createElement(IssuePanel)); });
  await until(panel, 'Checking this work item without its linked work…');
  const load = calls.splice(0);
  assert.ok(load.includes('> classifyIssue') && load.includes('graph') && !load.includes('> graphImpact'), 'the comparison is no part of the first load');
  assert.equal(load.filter((call) => call === 'engine').length, 1);

  await until(panel, 'How we know');
  const seen = text(panel.root);
  assert.match(seen, /On its own, this work item never mentions “job applicants”\. Its epic PLAT-33510 does\./);
  assert.match(seen, /this work item alone comes out as Minimal risk/);
  assert.match(seen, /No effect on the verdictComment “HR makes the final decision on every/);
  // One work item, read again to be sure it has not changed; the types of the linked ones; and four texts: alone, alone
  // with the role, only the epic, only the comment. The text with all linked work is the verdict on screen, kept for hours.
  assert.deepEqual(calls.sort(), ['/rest/api/3/issue/PLAT-33511', '/rest/api/3/search/jql', '> graphImpact', 'engine', 'engine', 'engine', 'engine'].sort());
});

test('an epic the graph does not have yet is read from Jira, and the graph gets no credit for it', async (t) => {
  graph = Object.fromEntries(Object.keys(graph).map((field) => [field, edges()]));
  store.clear();
  calls = [];
  const context = { accountId: 'graph-user', cloudId: '174ba076-a05a-4bf3-bb75-e06f0ad07dde', siteUrl: 'https://example.atlassian.net', extension: { issue: { key: story.key } } };
  globalThis.__invoke = (key, payload) => resolver[key]({ payload, context });
  let panel;
  t.after(async () => { await act(async () => panel?.unmount()); delete globalThis.__invoke; });
  await act(async () => { panel = TestRenderer.create(React.createElement(IssuePanel)); });
  await until(panel, 'How we know');
  const seen = text(panel.root);
  assert.match(seen, /What its linked work changedOn its own, this work item never mentions “job applicants”\. Its epic PLAT-33510 does\./);
  assert.doesNotMatch(seen, /What the Teamwork Graph changed|Without the Teamwork Graph/);
});
