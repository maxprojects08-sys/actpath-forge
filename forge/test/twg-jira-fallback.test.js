// When Teamwork Graph has nothing yet (it learns about new work items minutes after Jira) or refuses every read for a
// while, the parent, the links and the comments come from Jira, and the panel says so.
import { test, mock, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const CLOUD = '780ea2eb-1f8f-4ef9-85c7-17c399d97850';
const SITE = 'https://demo.atlassian.net';
const adf = (text) => ({ type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] });
const reply = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body, text: async () => JSON.stringify(body ?? null) });
const edges = (...nodes) => ({ edges: nodes.map((node) => ({ node })) });
const route = (strings, ...values) => strings.reduce((out, s, i) => out + s + (i < values.length ? encodeURIComponent(values[i]) : ''), '');
const daysAgo = (days) => new Date(Date.now() - days * 86_400_000).toISOString();
const OUTAGE = 'Permission checks are temporarily unavailable';

const EPIC = { key: 'PLAT-10', fields: { summary: 'Hiring assistant', description: adf('We build an AI that ranks job applicants.') } };
const STORY = { key: 'PLAT-11', id: '10011', summary: 'Train the scoring model', description: 'Train the scoring model for the ranking service.' };

let jira;
let graph;
beforeEach(() => {
  graph = {}; // root field -> connection | { refuses: message }; a field left out answers empty
  jira = { calls: [], parentKey: 'PLAT-10', issues: { 'PLAT-10': EPIC }, linked: [], comments: [], down: false };
});

async function requestJira(path, init = {}) {
  jira.calls.push(`${init.method ?? 'GET'} ${decodeURIComponent(path)}`);
  if (path.startsWith('/rest/api/3/issue/PLAT-11?fields=summary')) {
    return reply(200, { key: STORY.key, id: STORY.id, fields: { summary: STORY.summary, description: adf(STORY.description), labels: [], project: { key: 'PLAT' }, ...(jira.parentKey ? { parent: { key: jira.parentKey } } : {}) } });
  }
  if (path.startsWith('/rest/api/3/issue/PLAT-11?fields=security')) return reply(200, { key: STORY.key, id: STORY.id, fields: { security: null } });
  if (path.startsWith('/rest/api/3/issue/PLAT-11?fields=parent')) return reply(200, { key: STORY.key, id: STORY.id, fields: jira.parentKey ? { parent: { key: jira.parentKey } } : {} });
  if (jira.down) return reply(503, {});
  if (path.startsWith('/rest/api/3/issue/PLAT-11/comment')) return reply(200, { comments: jira.comments });
  if (path === '/rest/api/3/search/jql') { if (jira.searchBreaks) throw new Error('socket hang up'); return reply(200, { issues: jira.linked }); }
  const key = /^\/rest\/api\/3\/issue\/([A-Z]+-\d+)\?/.exec(path)?.[1];
  return jira.issues[key] ? reply(200, jira.issues[key]) : reply(404, {});
}

async function requestTeamworkGraph(query) {
  const field = /(\w+)\(/.exec(query.replace(/^[^{]*\{/, ''))[1];
  graph.calls = { ...graph.calls, [field]: (graph.calls?.[field] ?? 0) + 1 };
  if (graph[field]?.refuses) return reply(200, { data: null, errors: [{ message: graph[field].refuses }] });
  return reply(200, { data: { [field]: graph[field] ?? edges() } });
}

const screened = [];
mock.module('@forge/api', {
  defaultExport: { asUser: () => ({ requestJira, requestTeamworkGraph }), asApp: () => ({ requestJira }) },
  namedExports: {
    route,
    fetch: async (url, init) => {
      const { description } = JSON.parse(init.body);
      screened.push(description);
      return reply(200, { status: 'classified', verdict: { label: /ranks job applicants/.test(description) ? 'HIGH-RISK' : 'MINIMAL' }, duties: [], citations: [], provenance: {} });
    },
  },
});
mock.module('@forge/kvs', { namedExports: { kvs: { get: async () => undefined, set: async () => {} } } });
mock.module('@forge/teamwork-graph', { namedExports: { graph: {} } });

const { classifyIssueWithGraph, panelGraphContext } = await import('../src/twg/index.js');
const check = () => classifyIssueWithGraph(STORY.key, CLOUD, {}, SITE);
const source = (out, id) => out.graphContext.sources.find((s) => s.id === id);

test('a story the graph has not learned about yet is screened with its epic, read from Jira', async () => {
  const out = await check();
  assert.equal(out.result.verdict.label, 'HIGH-RISK');
  assert.match(screened.at(-1), /Related work items: Hiring assistant — We build an AI that ranks job applicants\./);
  assert.equal(source(out, 'relatedWorkItems').via, 'jira');
  assert.equal(out.graphContext.summary, 'Used 1 related work item from Jira. Teamwork Graph can take a while to show new work.');
});

test('during a Teamwork Graph outage the epic and the comments come from Jira, and the outage is still said', async () => {
  for (const field of ['jiraWorkItemHierarchy', 'jiraWorkItemComments', 'jiraWorkItemGoals', 'jiraWorkItemDevelopmentArtifacts']) graph[field] = { refuses: OUTAGE };
  jira.comments = [{ id: '7', created: daysAgo(1), body: adf('HR makes the final decision on every candidate.') }];
  const out = await check();
  assert.equal(out.result.verdict.label, 'HIGH-RISK');
  assert.match(screened.at(-1), /Comments: HR makes the final decision/);
  assert.equal(out.graphContext.summary, 'Used 1 related work item and 1 comment from Jira, because Teamwork Graph could not be read. Could not be read: goals, linked pull requests.');
});

test('a read refused as "temporarily unavailable" is tried once more before anything else', async () => {
  graph.jiraWorkItemComments = { refuses: OUTAGE };
  await check();
  assert.equal(graph.calls.jiraWorkItemComments, 2);
  assert.equal(graph.calls.jiraWorkItemGoals, 1);
});

test('when the graph has the epic and a comment, Jira is not asked for them again', async () => {
  graph.jiraWorkItemHierarchy = edges({ __typename: 'JiraWorkItem', key: 'PLAT-10', summary: 'Hiring assistant', description: 'We build an AI that ranks job applicants.' });
  graph.jiraWorkItemComments = edges({ __typename: 'JiraWorkItemComment', id: '7', content: 'HR decides.' });
  const out = await check();
  assert.equal(out.graphContext.summary, 'Used 1 related work item and 1 comment from Teamwork Graph.');
  assert.deepEqual(jira.calls.filter((c) => /PLAT-10|search|comment/.test(c)), []);
});

test('an epic the graph does not know about yet is added to the linked work it does know', async () => {
  graph.jiraWorkItemHierarchy = edges({ __typename: 'JiraWorkItem', key: 'PLAT-40', summary: 'Rotate the API keys' });
  graph.jiraWorkItemComments = edges({ __typename: 'JiraWorkItemComment', id: '7', content: 'HR decides.' });
  const out = await check();
  assert.equal(out.result.verdict.label, 'HIGH-RISK');
  assert.deepEqual(out.graphContext.used[0].refs, ['PLAT-10', 'PLAT-40'], 'the epic goes first');
  assert.equal(out.graphContext.summary, 'Used 1 related work item and 1 comment from Teamwork Graph, and 1 related work item from Jira. Teamwork Graph can take a while to show new work.');
});

test('the epic still counts when the search for other linked work breaks', async () => {
  jira.searchBreaks = true;
  assert.equal((await check()).result.verdict.label, 'HIGH-RISK');
});

test('children and linked work items are read from Jira too', async () => {
  jira.parentKey = null;
  jira.linked = [{ key: 'PLAT-12', fields: { summary: 'Score CVs', description: adf('It ranks job applicants for recruiters.') } }];
  const out = await check();
  assert.equal(out.result.verdict.label, 'HIGH-RISK');
  assert.deepEqual(out.graphContext.used[0].refs, ['PLAT-12']);
});

test('what ActPath wrote itself and old comments are not evidence, from Jira either', async () => {
  jira.parentKey = null;
  jira.linked = [{ key: 'PLAT-13', fields: { summary: 'AI Act: Risk management system (Article 9)', description: adf('Article 9 of Regulation (EU) 2024/1689. It ranks job applicants.') } }];
  jira.comments = [
    { id: '8', created: daysAgo(1), body: adf('EU AI Act check (ActPath): HIGH-RISK. It ranks job applicants.') },
    { id: '9', created: daysAgo(120), body: adf('It ranks job applicants.') },
  ];
  const out = await check();
  assert.equal(out.result.verdict.label, 'MINIMAL');
  assert.deepEqual(out.graphContext.used, []);
  assert.equal(out.graphContext.summary, 'No extra context was found in Teamwork Graph for this work item.');
});

test('a comment only some people can see stays out', async () => {
  jira.parentKey = null;
  jira.comments = [
    { id: '10', created: daysAgo(1), visibility: { type: 'role', value: 'Administrators' }, body: adf('It ranks job applicants.') },
    { id: '11', created: daysAgo(1), jsdPublic: false, body: adf('It ranks job applicants.') },
  ];
  const out = await check();
  assert.deepEqual(out.graphContext.used, []);
  assert.doesNotMatch(screened.at(-1), /ranks job applicants/);
});

test('when Jira cannot answer either, the work item is still screened and the first answer stands', async () => {
  for (const field of ['jiraWorkItemHierarchy', 'jiraWorkItemComments', 'jiraWorkItemGoals', 'jiraWorkItemDevelopmentArtifacts']) graph[field] = { refuses: OUTAGE };
  jira.down = true;
  const out = await check();
  assert.equal(out.result.verdict.label, 'MINIMAL');
  assert.equal(out.graphContext.summary, 'Teamwork Graph could not be read, so only the work item itself was screened.');
});

test('the graph strip on its own says the same as the check', async () => {
  const strip = await panelGraphContext({ context: { cloudId: CLOUD, siteUrl: SITE, extension: { issue: { key: STORY.key } } } });
  assert.equal(strip.summary, 'Used 1 related work item from Jira. Teamwork Graph can take a while to show new work.');
  assert.equal(strip.sources.find((s) => s.id === 'relatedWorkItems').via, 'jira');
});
